#!/usr/bin/env node

import { build } from "esbuild-wasm";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  createState, escapeHtml,
  model, parseBundle, parseCollects, psalmOfficeIcon, readerHeader, upcomingFeastDays, usesNumberedVerseLayout,
} from "../bookmark-engine.js";
import { officeSections, prayerHeading } from "../reader-sections.js";
import { printSections } from "./print-sections.mjs";
import { preferences, timedOffices } from "../reader-rules.js";
import { composeDailyOffice } from "../daily-office.js";
import { officeDocumentToViewSections } from "../office-document.js";
import { calendarEventIconAssetPath } from "../pixel-art.js";
import { decorateScriptureVerses, scripturePageShowsCitation } from "../scripture-reading.js";
import { resolveCitation, unavailableNote } from "../scripture-resolve.js";
import { BUILD_ID, appVersionLabel } from "../version.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = path => readFile(join(root, path), "utf8");
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

// One classic script, including only the common rules used by this reader.
export async function kindleScript(entry = "today") {
  const result = await build({
    entryPoints: [join(root, "kindle", entry + ".js")],
    define: { READER_BUILD: JSON.stringify(BUILD_ID) },
    bundle: true, format: "iife", target: "es5", minify: true, write: false,
  });
  return result.outputFiles[0].text;
}

function page(title, body, { dated = false } = {}) {
  // Drop indentation between tags to leave room for the inline Psalm icons.
  return `<!doctype html>
<html lang="en" data-build="${BUILD_ID}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(title)} · Simple Liturgy</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="reader.min.css?v=${BUILD_ID}">${dated ? `<script defer src="today.min.js?v=${BUILD_ID}"></script>` : ""}
</head>
<body>
${body}
</body>
</html>
`.replace(/>\n\s*</g, "><");
}

function masthead(href, label) {
  return `<div class="masthead" id="top"><a href="${href}">${label}</a><strong>Simple Liturgy</strong></div>`;
}

function calendar(year, dates) {
  const months = new Map();
  for (const date of dates) {
    const month = monthFormat.format(new Date(date));
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(`<a href="${date}.html">${Number(date.slice(-2))}</a>`);
  }
  return page(year, `${masthead("./?calendar", "All years")}
<h1>${year}</h1>
<div class="calendar">
<div class="months">${[...months.keys()].map(name => `<a href="#${name}">${name.slice(0, 3)}</a>`).join(" ")}</div>
${[...months].map(([name, days]) => `<h2 id="${name}">${name}</h2>${days.join(" ")}`).join("\n")}
</div>`);
}

// A dated bookmark can open the next dozen observances without fetching
// the calendar or running JavaScript. Dates between feasts share one list.
function feastFile(feast) {
  return feast ? `feasts-${feast.date}.html` : "feasts-end.html";
}

// Only enhance the paper and font. The list and navigation are plain HTML.
const pageAppearance = `<script>
try {
  var theme = localStorage.getItem("${preferences.theme.key}");
  var font = localStorage.getItem("${preferences["reading-font"].key}");
  if (theme === "dark" || theme === "light") document.documentElement.className = theme;
  if (font === "sans-serif" || font === "monospace") document.body.className = font;
} catch (ignored) {}
</script>`;

function feastPage(feasts, start) {
  const rows = feasts.slice(start, start + 12).map(({ date, title }) => {
    const day = new Date(date);
    return `<a href="${date}.html">${weekday.format(day)} · ${shortDate.format(day)}<strong>${escapeHtml(title)}</strong></a>`;
  });
  const next = feasts[start + rows.length];
  return page("Upcoming feast days", `${pageAppearance}${masthead("./", "Today")}
<h1>Upcoming feast days</h1>
<div class="links feasts">${rows.join("") || "No more feast days in this calendar."}</div>
${next ? `<a class="back" href="${feastFile(next)}">More feast days</a>` : ""}
<a class="back" href="./?calendar">Calendar</a>`);
}

function passage(citation, pack) {
  const result = resolveCitation(citation, pack);
  if (!result.ok) return null;
  const { verses, chapterHeadings } = decorateScriptureVerses(result.verses);
  // In HTML a new <p> closes the preceding one. Keep explicit end tags at
  // chapter boundaries and the end of the passage.
  const html = verses.map(verse => verse.kind === "heading"
    ? `<h3>${escapeHtml(verse.text)}</h3>`
    : `<p><b>${verse.verse}</b> ${escapeHtml(verse.text)}</p>`).join("").replaceAll("</p><p>", "<p>");
  return { html, chapterHeadings };
}

async function timeZonePage() {
  const zones = [[0, "Device time"], [5, "Eastern"], [6, "Central"], [7, "Mountain"], [8, "Pacific"], [9, "Alaska"]];
  return page("Time zone", `<link rel="stylesheet" href="settings.min.css?v=${BUILD_ID}">
${pageAppearance}
${masthead("./", "Back")}
<h1>Time zone</h1>
<p id="notice" role="status">Choose the row that matches your local date and time. US zones adjust for daylight saving.</p>
<div class="zones">${zones.map(([value, name]) =>
    `<button value="${value}"><span></span>${name}</button>`).join("")}</div>
<script>${await kindleScript("time-zone")}</script>`);
}

// Use the app's actual controls, including their defaults and stored values.
function readerSettings(index) {
  function card(key, title, note, extra = "") {
    const start = index.indexOf(`<fieldset class="settings-options ${key}-options">`);
    const end = index.indexOf("</fieldset>", start);
    if (start < 0 || end < 0) throw new Error(`Missing ${key} settings`);
    return `<div class="card ${key}-card"><h2>${title}</h2>
${index.slice(start, end + "</fieldset>".length)}
<p>${note}</p>${extra}</div>`;
  }
  const previews = ["Simple", "Traditional"].map(format =>
    `<div class="previews"><span>${format}</span>` + ["Morning", "Evening"].map(time =>
      `<button id="preview-${format.toLowerCase()}-${time.toLowerCase()}" aria-label="Preview ${format} ${time}">${time}</button>`).join("") + "</div>"
  ).join("");
  function timedCard(service, hours) {
    const title = timedOffices[service].title;
    return `<div class="card hours">
<button id="preview-${service}" aria-label="Preview ${title}">Preview</button>
<label><input id="${service}-enabled" name="${service}" type="checkbox"> Use ${title}</label>
<p>${hours} local time</p></div>`;
  }
  const controls = `<div id="settings-page">
<button id="open-reader-button">Open reader</button>
<p class="eyebrow">BCP 1979 · Daily Office</p><h1>Simple Liturgy</h1>
${card("theme", "Appearance", "System follows your device.")}
${card("font", "Reading font", "Uses fonts on this device.")}
<a href="time-zone.html">Time zone</a>
${card("prayer-format", "Morning and Evening Prayer", "Traditional includes the full Rite II office.", "<h3>Preview a service</h3>" + previews)}
${timedCard("noonday", "10 am – 2 pm")}
${timedCard("compline", "9 pm – 4 am")}
${card("scripture", "Scripture text", "Off shows lesson citations. WEB and KJV include the text.")}
${card("psalm", "Simple Liturgy Psalms", "Psalm text follows the time of day.")}`;
  return feastLink => `${controls}
${feastLink}
<a href="./?calendar">Calendar</a>
<p class="version">${appVersionLabel()}</p>
</div>`;
}

function officeProse(key, section) {
  const { heading, subtitle, citation, footnote, closingPage, numberedVerses } = section;
  const numbered = usesNumberedVerseLayout(section, key);
  const lines = section.text.split(/\n{2,}/).map(line => {
    if (numbered && /^Psalm \d/.test(line)) return `<h3>${escapeHtml(line)}</h3>`;
    const verse = numbered && line.match(/^(\d[\d:–,a-z-]*)\s+/);
    if ((numberedVerses && !verse && !line.includes("*")) || /^\[.*\]$/.test(line)) {
      return `<p class="rubric">${escapeHtml(line)}</p>`;
    }
    const number = verse ? `<b>${verse[1]}</b> ` : "";
    const body = escapeHtml(verse ? line.slice(verse[0].length) : line);
    return `<p>${number}${body.replace(/\s*\*\s*(.+)/s, "<strong>$1</strong>")}</p>`;
  });
  if (section.response) lines.push(`<p><strong>${escapeHtml(section.response)}</strong></p>`);
  if (closingPage) lines.push(`<h3>Gloria</h3><p class="gloria">${escapeHtml(closingPage.replace(/\s*\*\s*/g, " "))}</p>`);
  if (footnote) lines.push(`<p class="source">${escapeHtml(footnote)}</p>`);
  const title = heading ? `<h4>${escapeHtml(heading)}</h4>` : "";
  const source = [subtitle, !key.endsWith("_PSALMS") && citation].filter(Boolean).join(" · ");
  const note = source ? `<p class="source">${escapeHtml(source)}</p>` : "";
  const style = numberedVerses ? "canticle" : numbered ? "psalter" : "prose";
  return `<div class="text rite ${style}">${title}${note}${lines.join("")}</div>`;
}

function traditionalParts(document, scripture) {
  return officeSections(officeDocumentToViewSections(document)).map(({ key, section, label, citation }) => {
    const id = section.documentSectionId.split(".")[1];
    if (citation) return scripture(id, label, citation);
    return [id, section.label, timedOffices[document.service] && section.summary || "", officeProse(key, section)];
  });
}

function traditionalLinks(parts) {
  const middle = Math.ceil(parts.length / 2);
  return [parts.slice(0, middle), parts.slice(middle)].map((group, column) => {
    const links = group.map(([key, name, citation], index) => {
      const position = String(column * middle + index + 1).padStart(2, "0");
      const ref = citation ? `<small>${escapeHtml(citation)}</small>` : "";
      return `<a href="#${key}"><i>${position}</i>${escapeHtml(name)}${ref}</a>`;
    });
    return `<div>${links.join("")}</div>`;
  }).join("");
}

function officeTabs(date, service) {
  return '<div class="offices">' + ["morning", "evening"].map(key => {
    const name = key === "morning" ? "Morning Prayer" : "Evening Prayer";
    return key === service ? `<strong aria-current="true">${name}</strong>`
      : `<a href="${date}.${key}.html" id="other-office">${name}</a>`;
  }).join("") + "</div>";
}

function dailyPrayer(view, simple, readPassage, icon, settings, kjv, document) {
  const service = document?.service;
  const timed = timedOffices[service];
  const { date, prayer, psalms } = view;
  const { banner, office, meta, description } = readerHeader(view, service);
  const title = dateFormat.format(new Date(date));
  const prayerText = value => `<div class="text prayer"><p>${escapeHtml(value).replaceAll("\n", "<br>")}</p></div>`;
  const isPsalm = key => key === "morning" || key === "evening";
  function scripture(key, name, text, citation = text) {
    const verses = readPassage(citation);
    function formatted(passage) {
      const focus = isPsalm(key) ? "PS" : key;
      const show = scripturePageShowsCitation({ focus, chapterHeadings: passage?.chapterHeadings });
      const heading = show ? `<h3 class="cite">${escapeHtml(citation)}</h3>` : "";
      return heading + (passage?.html || escapeHtml(unavailableNote()));
    }
    // A Traditional lesson often has the same reading as Simple. Keep just one
    // copy in the day's translation file, including any separate evening lesson.
    const slot = service ? simple.find(row => row.citation === citation)?.id || service + "-" + key : key;
    kjv[slot] = formatted(verses.kjv);
    const edition = verses.web ? "World English Bible" : verses.kjv ? "King James Version" : "";
    const content = formatted(verses.web || verses.kjv);
    const source = verses.web ? "web" : "kjv";
    const ref = service ? ` data-reading="${slot}"` : "";
    return [key, name, text, `<p class="edition">${edition}</p><div class="text" data-source="${source}"${ref}>${content}</div>`];
  }
  const parts = document ? traditionalParts(document, scripture) : simple.map(({ id, label, citation, reference, text }) =>
    citation ? scripture(id, label, citation, reference)
      : [id, label, "", prayerText(text), id === "opening" ? prayerHeading(prayer) : label]);
  const links = document && !timed ? traditionalLinks(parts) : parts.map(([key, name, text]) => {
    const symbol = isPsalm(key) ? psalmOfficeIcon(key) : "";
    const label = !symbol ? escapeHtml(name) : `<span class="single">${name}</span>` +
      (key === "morning" || !psalms.morning ? '<span class="both">Psalms</span>' : "");
    const value = text ? `<strong>${symbol}${escapeHtml(text)}</strong>` : "";
    // Only grouped Psalms need a label beyond the visible link text.
    const description = symbol ? ` aria-label="${escapeHtml(name)} ${escapeHtml(text)}"` : "";
    return `<a href="#${key}"${description}>${label}${value}</a>`;
  }).join("\n");
  const psalmPair = service ? "" : simple.filter(part => isPsalm(part.id))
    .map(({ id, citation }) => `<span>${psalmOfficeIcon(id)}${escapeHtml(citation)}</span>`).join("");
  const sections = parts.map(([key, name, text, content, title = name]) => {
    const office = value => `<span class="one">${escapeHtml(value)}</span>`;
    const label = isPsalm(key) ? '<span class="pair">Psalms</span>' + office(name) : escapeHtml(title);
    const citation = isPsalm(key) ? `<span class="pair">${psalmPair}</span>` + office(text) : escapeHtml(text);
    return `<div class="passage" id="${key}">
<h2><span>${label}</span></h2>
${text && !timed ? `<h3 class="reference">${citation}</h3>` : ""}
${content}
<a class="back" href="#readings">Back to readings</a>
</div>`;
  });

  const day = new Date(date);
  const feastLink = `<a href="${view.feastFile}">Upcoming feast days</a>`;
  return page(title, `<div id="today" role="status"></div>
<div id="overview" data-prev="${view.prev}" data-next="${view.next}"${service && !timed ? ' class="traditional"' : ""}>
<a id="menu" class="menu" href="./?calendar" aria-label="Calendar" title="Calendar">Calendar</a>
<h1 id="top"><a href="./" aria-label="Return to today. ${title}. ${escapeHtml(description)}" aria-describedby="office"><span class="weekday">${weekday.format(day)}</span>${banner ? `<span class="feast">${escapeHtml(banner)}</span>` : ""}
<span class="date-line"><time datetime="${date}">${shortDate.format(day)}</time><span id="office">${office ? " · " + office : ""}</span><span class="occasion"> · ${escapeHtml(meta)}</span></span></a></h1>
${icon ? `<img class="icon" src="${icon}" alt="">` : ""}
${service && !timed ? officeTabs(date, service) : ""}
<div class="back"><a href="${date}.noonday.html">Noonday Prayer</a> · <a href="${date}.compline.html">Compline</a> · ${feastLink}</div>
<div id="readings" class="links"${service ? ` data-service="${service}"` : ""}>
${links}
</div>
</div>
${sections.join("\n")}
<div class="end"><a href="#top">Back to top</a> · <a href="./">Today</a><br>
<a href="${date}.html#readings">Simple</a> · <a href="${date}.morning.html">Morning Prayer</a> · <a href="${date}.evening.html">Evening Prayer</a></div>
${settings(feastLink)}`, { dated: true });
}

// Run on the publishing host. No corpus, module loader or offline cache is
// needed on the device. All links are relative for repository Pages URLs.
export async function buildKindle(output = join(root, "kindle")) {
  const bundle = parseBundle(await read("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await read("data/collects/collects.json"));
  const riteTwo = JSON.parse(await read("data/daily-office/rite-two.json"));
  const psalter = JSON.parse(await read("data/daily-office/psalter.json"));
  const appointments = JSON.parse(await read("dor-engine/office-appointments.json"));
  const settings = readerSettings(await read("index.html"));
  const web = JSON.parse(await read("data/scripture/engwebp.json"));
  const kjv = JSON.parse(await read("data/scripture/eng-kjv.json"));
  const dates = [...bundle.dates.keys()].sort();
  const years = new Map();
  const passages = new Map();
  const icons = new Map();
  function readPassage(citation) {
    if (!passages.has(citation)) passages.set(citation, { web: passage(citation, web), kjv: passage(citation, kjv) });
    return passages.get(citation);
  }
  await mkdir(output, { recursive: true });
  await writeFile(join(output, "time-zone.html"), await timeZonePage());
  await writeFile(join(output, "today.min.js"), await kindleScript());
  for (const name of ["reader", "settings"]) {
    const style = (await read(`kindle/${name}.css`)).replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\s*([{};,])\s*/g, "$1").replace(/: /g, ":").replace(/;}/g, "}");
    await writeFile(join(output, `${name}.min.css`), style);
  }
  const feasts = upcomingFeastDays(bundle, dates[0]);
  for (let i = 0; i <= feasts.length; i++) {
    await writeFile(join(output, feastFile(feasts[i])), feastPage(feasts, i));
  }
  let nextFeast = 0;
  for (const [index, date] of dates.entries()) {
    const view = model(bundle, createState(), date, collects);
    if (view.error || !view.prayer?.text) throw new Error(`Incomplete Simple Prayer for ${date}`);
    // Reuse one small PNG per occasion. Early browsers need no SVG or canvas.
    const asset = calendarEventIconAssetPath(view);
    if (asset && !icons.has(asset)) {
      const png = (await read(asset)).match(/href="data:image\/png;base64,([^"]+)"/);
      if (!png) throw new Error(`Missing embedded PNG in ${asset}`);
      const filename = basename(asset, ".svg") + ".png";
      await writeFile(join(output, filename), Buffer.from(png[1], "base64"));
      icons.set(asset, filename);
    }
    const translations = {};
    async function writeDay(suffix, content) {
      if (Buffer.byteLength(content) > 32 * 1024) {
        throw new Error(`Kindle file ${date}${suffix} exceeds 32 KiB (${Buffer.byteLength(content)} bytes)`);
      }
      await writeFile(join(output, date + suffix), content);
    }
    while (feasts[nextFeast]?.date < date) nextFeast++;
    const dated = { ...view, feastFile: feastFile(feasts[nextFeast]), prev: dates[index - 1] || "", next: dates[index + 1] || "" };
    const simple = printSections(dated);
    const render = document => dailyPrayer(dated, simple, readPassage, icons.get(asset), settings, translations, document);
    await writeDay(".html", render());
    const day = bundle.dates.get(date);
    for (const service of ["morning", "evening"]) {
      const document = composeDailyOffice({
        service, date, day, collect: view.prayer, riteTwo, psalter, appointments,
      });
      await writeDay(`.${service}.html`, render(document));
    }
    for (const service of Object.keys(timedOffices)) {
      const { officeDocument } = model(bundle, createState(), date, collects, { service });
      await writeDay(`.${service}.html`, render(officeDocument));
    }
    await writeDay(".kjv.json", JSON.stringify({ date, build: BUILD_ID, readings: translations }));
    const year = date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(date);
  }

  const links = [];
  for (const [year, days] of years) {
    await writeFile(join(output, `${year}.html`), calendar(year, days));
    links.push(`<a href="${year}.html">${year}</a>`);
  }
  const index = page("Daily Prayer", `<div id="reader" data-first="${dates[0]}" data-last="${dates.at(-1)}">
${masthead("./", "Today")}
<p id="today"></p>
<h1>Choose a year</h1>
<div class="calendar">${links.join(" ")}</div>
<p class="version">${appVersionLabel()}</p>
</div>
<script src="today.min.js?v=${BUILD_ID}"></script>`);
  await writeFile(join(output, "index.html"), index);
  await verifyRelease(output);
}

// Run after channel preparation so the full staging identifier counts too.
async function verifyRelease(output) {
  const files = ["index.html", "2026-12-16.html",
    ...["morning", "evening", ...Object.keys(timedOffices)].map(service => `2026-12-16.${service}.html`)];
  const pages = await Promise.all(files.map(file => readFile(join(output, file), "utf8")));
  const [index, day] = pages;
  for (const page of pages) {
    if (!page.includes(appVersionLabel()) || !page.includes(`data-build="${BUILD_ID}"`)
      || !page.includes(`today.min.js?v=${BUILD_ID}`) || !page.includes(`reader.min.css?v=${BUILD_ID}`)) {
      throw new Error("Kindle pages must match the web release");
    }
  }
  const daily = JSON.parse(await readFile(join(output, "2026-12-16.kjv.json"), "utf8"));
  if (daily.build !== BUILD_ID) throw new Error("Kindle translation build mismatch");
  const icon = day.match(/<img class="icon" src="([^"]+)"/)[1];
  const assets = await Promise.all(["today.min.js", "reader.min.css", icon].map(file => readFile(join(output, file))));
  const size = assets.reduce((sum, asset) => sum + asset.length, Buffer.byteLength(index + day));
  if (size >= 48 * 1024) throw new Error(`Kindle sample exceeds its budget (${size} bytes)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildKindle();
}
