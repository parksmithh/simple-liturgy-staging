#!/usr/bin/env node

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  createState, escapeHtml, GLORIA_TEXT, LORDS_PRAYER_HEADING, LORDS_PRAYER_TEXT,
  model, parseBundle, parseCollects,
} from "../bookmark-engine.js";
import { calendarEventIconAssetPath } from "../pixel-art.js";
import { decorateScriptureVerses, psalmTokensToCitation, scripturePageShowsCitation } from "../scripture-reading.js";
import { resolveCitation, unavailableNote } from "../scripture-resolve.js";
import { appVersionLabel } from "../version.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = path => readFile(join(root, path), "utf8");
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

function page(title, body, { dated = false } = {}) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(title)} · Simple Liturgy</title>
  <link rel="icon" href="data:,">
  <link rel="stylesheet" href="reader.css">${dated ? '\n  <script defer src="today.js"></script>' : ""}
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

function passage(citation, pack) {
  const result = resolveCitation(citation, pack);
  if (!result.ok) return null;
  const { verses, chapterHeadings } = decorateScriptureVerses(result.verses);
  const html = verses.map(verse => verse.kind === "heading"
    ? `<h3>${escapeHtml(verse.text)}</h3>`
    : `<p><b>${verse.verse}</b> ${escapeHtml(verse.text)}</p>`).join("\n");
  return { html, chapterHeadings };
}

// Use the app's actual controls, including their defaults and stored values.
function readerSettings(index) {
  function card(key, eyebrow, title, note) {
    const start = index.indexOf(`<fieldset class="settings-options ${key}-options">`);
    const end = index.indexOf("</fieldset>", start);
    if (start < 0 || end < 0) throw new Error(`Missing ${key} settings`);
    return `<div class="card"><p class="eyebrow">${eyebrow}</p><h2>${title}</h2>
${index.slice(start, end + "</fieldset>".length)}
<p>${note}</p></div>`;
  }
  return `<div id="settings-page">
<button id="open-reader-button">Open reader</button>
<p class="eyebrow">BCP 1979 · Daily Office</p><h1>Simple Liturgy</h1>
${card("theme", "Preferences", "Appearance", "System follows your device appearance automatically.")}
${card("scripture", "Reader", "Scripture text", "Off keeps the citation only. WEB and KJV show the full text.")}
${card("psalm", "Reader", "Simple Liturgy Psalms", "Psalm text always follows the time of day.")}
<a href="./?calendar">Calendar</a>
</div>`;
}

function dailyPrayer(view, readPassage, icon, settings) {
  const { date, feast, label, year, prayer, psalms, values } = view;
  const title = dateFormat.format(new Date(date));
  const readings = [
    ["morning", "Morning Psalms", psalms.morning, psalmTokensToCitation(psalms.morning)],
    ["evening", "Evening Psalms", psalms.evening, psalmTokensToCitation(psalms.evening)],
    ["first", "Old Testament", values.OT],
    ["second", "New Testament", values.NT],
    ["gospel", "Gospel", values.GS],
  ].filter(([, , text]) => text && text !== "-");
  const prayerText = value => `<div class="text prayer"><p>${escapeHtml(value).replaceAll("\n", "<br>")}</p></div>`;
  const heading = prayer.saintName ? `Prayer of ${prayer.saintName}` : `Prayer for ${prayer.title}`;
  const kjv = {};
  const isPsalm = key => key === "morning" || key === "evening";
  const parts = [
    ["opening", "Opening Prayer", "", prayerText(prayer.text), heading],
    ...readings.map(([key, name, text, citation = text]) => {
      const verses = readPassage(citation);
      function formatted(passage) {
        const focus = isPsalm(key) ? "PS" : key;
        const show = scripturePageShowsCitation({ focus, chapterHeadings: passage?.chapterHeadings });
        const heading = show ? `<h3 class="cite">${isPsalm(key) ? "Psalm " : ""}${escapeHtml(text)}</h3>` : "";
        return heading + (passage?.html || escapeHtml(unavailableNote()));
      }
      kjv[key] = formatted(verses.kjv);
      // The continuous, script-free page still includes the best available text.
      const edition = verses.web ? "World English Bible" : verses.kjv ? "King James Version" : "";
      const content = formatted(verses.web || verses.kjv);
      const source = verses.web ? "web" : "kjv";
      return [key, name, text, `<p class="edition">${edition}</p><div class="text" data-source="${source}">${content}</div>`];
    }),
    ["closing", LORDS_PRAYER_HEADING, "", prayerText(LORDS_PRAYER_TEXT)],
    ["gloria", "Gloria", "", prayerText(GLORIA_TEXT)],
  ];
  const links = parts.map(([key, name, text]) => {
    const symbol = key === "morning" ? "☀" : key === "evening" ? "☾" : "";
    const label = !symbol ? name : `<span class="single">${name}</span>` +
      (key === "morning" || !psalms.morning ? '<span class="both">Psalms</span>' : "");
    const value = text ? `<strong>${symbol ? `<i>${symbol}</i>` : ""}${escapeHtml(text)}</strong>` : "";
    return `<a href="#${key}" aria-label="${escapeHtml([name, text].join(" ").trim())}">${label}${value}</a>`;
  });
  const psalmPair = [["☀", psalms.morning], ["☾", psalms.evening]]
    .filter(([, text]) => text && text !== "-")
    .map(([symbol, text]) => `<span><i>${symbol}</i>${escapeHtml(text)}</span>`).join("");
  const sections = parts.map(([key, name, text, content, title = name]) => {
    const office = value => `<span class="one">${escapeHtml(value)}</span>`;
    const label = isPsalm(key) ? '<span class="pair">Psalms</span>' + office(name) : escapeHtml(title);
    const citation = isPsalm(key) ? `<span class="pair">${psalmPair}</span>` + office(text) : escapeHtml(text);
    return `<div class="passage" id="${key}">
<h2><span>${label}</span></h2>
${text ? `<h3 class="reference">${citation}</h3>` : ""}
${content}
<a class="back" href="#readings">Back to readings</a>
</div>`;
  });

  const day = new Date(date);
  const html = page(title, `<div id="overview">
<a id="menu" class="menu" href="./?calendar" aria-label="Calendar" title="Calendar">Calendar</a>
<h1 id="top"><a href="./" aria-label="Today"><span class="weekday">${weekday.format(day)}</span>${feast ? `<span class="feast">${escapeHtml(feast)}</span>` : ""}
<br><time datetime="${date}">${shortDate.format(day)}</time><span id="office"></span></a></h1>
<p class="occasion">${escapeHtml(label)} · ${year === "Year One" ? "Y1" : "Y2"}</p>
${icon ? `<img class="icon" src="${icon}" alt="">` : ""}
<div id="readings" class="links">
${links.join("\n")}
</div>
</div>
${sections.join("\n")}
<div class="end"><a href="#top">Back to top</a> · <a href="./">Today</a></div>
${settings}`, { dated: true });
  return { html, kjv: JSON.stringify({ date, readings: kjv }) };
}

// Run on the publishing host. No corpus, module loader or offline cache is
// needed on the device. All links are relative for repository Pages URLs.
export async function buildKindle(output = join(root, "kindle")) {
  const bundle = parseBundle(await read("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await read("data/collects/collects.json"));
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
  for (const date of dates) {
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
    const { html, kjv: extra } = dailyPrayer(view, readPassage, icons.get(asset), settings);
    if (Math.max(Buffer.byteLength(html), Buffer.byteLength(extra)) > 32 * 1024) {
      throw new Error(`Kindle page exceeds 32 KiB for ${date}`);
    }
    await writeFile(join(output, `${date}.html`), html);
    await writeFile(join(output, `${date}.kjv.json`), extra);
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
