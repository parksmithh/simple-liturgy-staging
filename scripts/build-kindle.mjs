#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  createState, escapeHtml, GLORIA_TEXT, LORDS_PRAYER_HEADING, LORDS_PRAYER_TEXT,
  model, parseBundle, parseCollects,
} from "../bookmark-engine.js";
import { decorateScriptureVerses, psalmTokensToCitation } from "../scripture-reading.js";
import { resolveCitation } from "../scripture-resolve.js";
import { appVersionLabel } from "../version.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = path => readFile(join(root, path), "utf8");
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

function page(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(title)} · Simple Liturgy</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="reader.css">
</head>
<body>
${body}
</body>
</html>
`;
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

function passage(citation, editions) {
  for (const [edition, pack] of editions) {
    const result = resolveCitation(citation, pack);
    if (!result.ok) continue;
    const { verses } = decorateScriptureVerses(result.verses);
    const html = verses.map(verse => verse.kind === "heading"
      ? `<h3>${escapeHtml(verse.text)}</h3>`
      : `<p><b>${verse.verse}</b> ${escapeHtml(verse.text)}</p>`).join("\n");
    return `<p class="edition">${edition}</p>${html}`;
  }
  return "<p>Only the citation is available for this reading.</p>";
}

function dailyPrayer(view, readPassage) {
  const { date, feast, label, year, prayer, psalms, values } = view;
  const title = dateFormat.format(new Date(date));
  const readings = [
    ["morning", "Morning Psalms", psalms.morning, psalmTokensToCitation(psalms.morning)],
    ["evening", "Evening Psalms", psalms.evening, psalmTokensToCitation(psalms.evening)],
    ["first", "Old Testament", values.OT],
    ["second", "New Testament", values.NT],
    ["gospel", "Gospel", values.GS],
  ].filter(([, , text]) => text && text !== "-");
  const links = readings.map(([key, name, text]) =>
    `<a href="#${key}"><span>${name}</span> <strong>${escapeHtml(text)}</strong></a>`);
  const sections = readings.map(([key, name, text, citation = text]) =>
    `<div class="passage" id="${key}">
<h2>${name}</h2>
<h3>${escapeHtml(text)}</h3>
${readPassage(citation)}
<a class="back" href="#readings">Back to readings</a>
</div>`);

  return page(title, `${masthead("./?calendar", "Calendar")}
<h1><time datetime="${date}">${title}</time></h1>
<p class="occasion">${escapeHtml(feast || label)} · ${escapeHtml(year)}</p>
<h2>Opening Prayer</h2>
<p>${escapeHtml(prayer.text)}</p>
<h2 id="readings">Readings</h2>
<div class="links">
${links.join("\n")}
<a href="#closing">${LORDS_PRAYER_HEADING} &amp; Gloria</a>
</div>
${sections.join("\n")}
<h2 id="closing">${LORDS_PRAYER_HEADING}</h2>
<p>${escapeHtml(LORDS_PRAYER_TEXT).replaceAll("\n", "<br>")}</p>
<h2>Gloria</h2>
<p>${GLORIA_TEXT}</p>
<div class="end"><a href="#top">Back to top</a> · <a href="./">Today</a></div>`);
}

// Run on the publishing host. No corpus, module loader or offline cache is
// needed on the device. All links are relative for repository Pages URLs.
export async function buildKindle(output = join(root, "kindle")) {
  const bundle = parseBundle(await read("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await read("data/collects/collects.json"));
  const editions = [
    ["World English Bible", JSON.parse(await read("data/scripture/engwebp.json"))],
    ["King James Version", JSON.parse(await read("data/scripture/eng-kjv.json"))],
  ];
  const dates = [...bundle.dates.keys()].sort();
  const years = new Map();
  const passages = new Map();
  function readPassage(citation) {
    if (!passages.has(citation)) passages.set(citation, passage(citation, editions));
    return passages.get(citation);
  }
  await mkdir(output, { recursive: true });
  for (const date of dates) {
    const view = model(bundle, createState(), date, collects);
    if (view.error || !view.prayer?.text) throw new Error(`Incomplete Simple Prayer for ${date}`);
    const html = dailyPrayer(view, readPassage);
    if (Buffer.byteLength(html) > 32 * 1024) throw new Error(`Kindle page exceeds 32 KiB for ${date}`);
    await writeFile(join(output, `${date}.html`), html);
    const year = date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(date);
  }

  const links = [];
  for (const [year, days] of years) {
    await writeFile(join(output, `${year}.html`), calendar(year, days));
    links.push(`<a href="${year}.html">${year}</a>`);
  }
  const index = page("Simple Prayer", `<div id="reader" data-first="${dates[0]}" data-last="${dates.at(-1)}">
${masthead("./", "Today")}
<p id="today"></p>
<h1>Choose a year</h1>
<div class="calendar">${links.join(" ")}</div>
</div>
<p class="version">${appVersionLabel()}</p>
<script src="today.js"></script>`);
  await writeFile(join(output, "index.html"), index);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildKindle();
}
