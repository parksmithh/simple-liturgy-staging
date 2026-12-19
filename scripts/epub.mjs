import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import {
  createState, dateWithOffset, escapeHtml as esc, model, parseBundle, parseCollects, readerBanner, upcomingFeastDays,
} from "../bookmark-engine.js";
import { prayerHeading } from "../reader-sections.js";
import { decorateScriptureVerses } from "../scripture-reading.js";
import { resolveCitation } from "../scripture-resolve.js";
import { editionForMode } from "../scripture-preference.js";
import { printSections } from "./print-sections.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const dateFormat = options => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
const fullDate = dateFormat({ dateStyle: "full" });
const month = dateFormat({ month: "long" });
const shortDate = dateFormat({ month: "long", day: "numeric" });
export const editions = {
  web: "World English Bible",
  kjv: "King James Version",
};

export function readPack(mode) {
  const pack = editionForMode(mode);
  const data = JSON.parse(read(`../data/scripture/${pack}.json`));
  if (data.edition !== pack || data.label !== mode.toUpperCase()) throw Error(`${mode}: wrong Scripture pack`);
  return data;
}

export function calendar(start = "2027-01-01", count = 365) {
  const cursor = new Date(start);
  if (isNaN(cursor) || cursor.toISOString().slice(0, 10) !== start) throw Error(`Invalid date: ${start}`);
  if (!start.startsWith("2027-") || !dateWithOffset(start, count - 1).startsWith("2027-")) {
    throw Error("All dates must be in 2027");
  }
  const bundle = parseBundle(read("../firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(read("../data/collects/collects.json"));
  const feasts = new Map(upcomingFeastDays(bundle, start).map(day => [day.date, day.title]));
  return Array.from({ length: count }, (_, index) => {
    const date = dateWithOffset(start, index);
    const view = model(bundle, createState(), date, collects);
    if (view.date !== date || view.error || !view.prayer?.text?.trim()) throw Error(`${date}: incomplete Simple Prayer`);
    const parts = printSections(view).map(part => ({
      id: part.id,
      label: part.label,
      heading: part.id === "opening" ? prayerHeading(view.prayer) : part.label,
      reference: part.reference || part.citation,
      text: part.text,
    }));
    return { date, occasion: readerBanner(view) || feasts.get(date) || view.label, parts };
  });
}

// Resolve the same citation against a fixed map of verse numbers. A newly
// ingested pack can lose a verse and still agree with its own verse_count.
function verseIndex(pack) {
  const books = {};
  for (const [id, chapters] of Object.entries(JSON.parse(read("./epub-chapters.json")))) {
    books[id] = {};
    for (const [chapter, spec] of Object.entries(chapters)) {
      const range = spec[pack.label] ?? spec;
      const verses = books[id][chapter] = {};
      for (let n = 1; n <= (range.last ?? range); n++) {
        if (!range.missing?.includes(n)) verses[n] = true;
      }
    }
  }
  return { edition: pack.edition, books };
}

export function compose(days, pack) {
  const index = verseIndex(pack);
  const mode = pack.label.toLowerCase();
  const preview = days.length !== 365;
  const suffix = preview ? `-sample-${days[0].date}-${days.length}d` : "";
  const slug = `simple-liturgy-2027-${mode}${suffix}`;
  const chapters = days.map(day => ({
    ...day,
    parts: day.parts.map(part => {
      if (part.text?.trim()) return part;
      const { reference } = part;
      const result = resolveCitation(reference, pack);
      const expected = resolveCitation(reference, index);
      if (!expected.ok) throw Error(`${pack.label} ${day.date}: check verse index for ${reference}`);
      if (!result.ok || result.verses.length !== expected.verses.length ||
          expected.verses.some(({ bookId, chapter, verse }, i) => {
            const actual = result.verses[i];
            return actual.bookId !== bookId || actual.chapter !== chapter || actual.verse !== verse || !actual.text.trim();
          })) {
        throw Error(`${pack.label} ${day.date}: missing ${reference || part.label}`);
      }
      return { ...part, verses: decorateScriptureVerses(result.verses).verses };
    }),
  }));
  // Check the pack total last so an appointed omission gets a dated error.
  let count = 0;
  for (const book of Object.values(pack.books)) {
    for (const chapter of Object.values(book)) count += Object.values(chapter).filter(v => v.trim()).length;
  }
  if (count !== pack.verse_count) throw Error(`${pack.label}: verse count ${count}, expected ${pack.verse_count}`);
  return {
    chapters, filename: slug + ".epub", id: "https://simpleliturgy.com/epub/" + slug,
    title: `Simple Liturgy 2027 — Simple Prayer (${pack.label})${preview ? " · Sample" : ""}`,
    translation: editions[mode], source: pack.source,
  };
}

function xhtml(title, content) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><title>${esc(title)}</title><link rel="stylesheet" href="prayer.css" type="text/css"/></head>
<body>${content}</body></html>`;
}

function section({ id, heading, reference, text, verses }) {
  const body = text ? `<p class="prayer">${esc(text).replaceAll("\n", "<br/>")}</p>`
    : `<p class="citation">${esc(reference)}</p>` + verses.map(v => v.kind === "heading"
      ? `<h3>${esc(v.text)}</h3>`
      : `<p><sup>${v.verse}</sup> ${esc(v.text)}</p>`).join("\n");
  return `<section id="${id}"><h2>${esc(heading)}</h2>${body}</section>`;
}

function chapter({ date, occasion, parts }) {
  const title = fullDate.format(new Date(date));
  const outline = parts.map(p =>
    `<li>${esc(p.label)}${p.reference ? ` <span>· ${esc(p.reference)}</span>` : ""}</li>`).join("\n");
  return xhtml(title, `<header><h1>${title}</h1><p class="occasion">${esc(occasion)}</p>
<ol>${outline}</ol></header>\n${parts.map(section).join("\n")}`);
}

function contents(chapters) {
  const months = Map.groupBy(chapters.map(day => day.date), date => month.format(new Date(date)));
  const links = Array.from(months, ([name, dates]) =>
    `<li><a href="${dates[0]}.xhtml">${name}</a><ol>` + dates.map(date =>
      `<li><a href="${date}.xhtml">${shortDate.format(new Date(date))}</a></li>`).join("\n") + "</ol></li>");
  return xhtml("Contents", `<nav epub:type="toc"><h1>Contents</h1><ol>${links.join("\n")}</ol></nav>`);
}

function opf({ id, title, chapters }) {
  const modified = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="book-id">${id}</dc:identifier><dc:title>${esc(title)}</dc:title>
<dc:language>en</dc:language><dc:creator>Simple Liturgy</dc:creator>
<meta property="dcterms:modified">${modified}</meta>
</metadata>
<manifest>
<item id="style" href="prayer.css" media-type="text/css"/>
<item id="toc" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>
<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>
${chapters.map(({ date }) => `<item id="d${date}" href="${date}.xhtml" media-type="application/xhtml+xml"/>`).join("\n")}
</manifest>
<spine><itemref idref="title"/>
${chapters.map(({ date }) => `<itemref idref="d${date}"/>`).join("\n")}
</spine></package>`;
}

export function packageBook(book) {
  const files = {
    mimetype: [strToU8("application/epub+zip"), { level: 0 }],
    "META-INF/container.xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="book/package.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`),
    "book/package.opf": strToU8(opf(book)),
    "book/prayer.css": strToU8(read("./epub.css")),
    "book/nav.xhtml": strToU8(contents(book.chapters)),
    "book/title.xhtml": strToU8(xhtml(book.title, `<div class="title">
<p class="year">2027</p><h1>Simple Liturgy</h1>
<p class="occasion">Simple Prayer</p><p>${esc(book.translation)}</p>
<p class="credit">Scripture from ${esc(book.source)}<br/>Simple Liturgy · Mount Worth Creative LLC</p></div>`)),
  };
  for (const day of book.chapters) files[`book/${day.date}.xhtml`] = strToU8(chapter(day));
  return zipSync(files);
}
