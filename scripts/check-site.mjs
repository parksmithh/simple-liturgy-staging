#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { cp, mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { prepareStagingTree, stagingBuildId } from "./prepare-staging-tree.mjs";
import { stageSite, redactStagingAuth, stagingAuthorizationHeader, stagingGitEnv } from "./publish-staging-repo.mjs";
import { syncStagingTree } from "./sync-staging-tree.mjs";

register(new URL("./version-query-loader.mjs", import.meta.url));

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SEMVER_QUERY = /\?v=(\d+\.\d+\.\d+)/g;
const LOCAL_REF = /(?:href|src)="(\.\/[^"#?]+)/g;
const IMPORT_REF = /from\s+"(\.\/[^"]+)"/g;
const QUERY_SELECTOR_ID = /querySelector(?:All)?\(["'`]#([A-Za-z][\w-]*)/g;
const REQUIRED_HTML_IDS = [
  "screen",
  "install-button",
  "install-dialog",
  "settings-page",
  "device-screen",
  "prayer-format-status",
  "preview-simple-morning",
  "preview-simple-evening",
  "preview-traditional-morning",
  "preview-traditional-evening",
  "retry-full-office",
  "create-prayer-reminders",
  "prayer-reminder-status",
  "prayer-import-help",
  "noonday-enabled",
  "preview-noonday",
  "compline-enabled",
  "preview-compline",
  "feast-links-enabled",
  "feast-browser",
  "feast-list",
  "browse-feast-days",
  "close-feast-browser",
  "reader-menu",
  "open-reader-button",
  "share-button",
  "install-tooltip",
  "app-version",
  "previous-control",
  "center-control",
  "next-control",
  "timed-office-onboarding",
  "first-open",
  "setup-progress",
  "scripture-settings",
  "scripture-settings-title",
];

const SHARE_IMAGE = "/assets/og-daily-prayer.jpg";
const SMOKE_PATHS = [
  "/",
  "/index.html",
  "/privacy.html",
  "/terms.html",
  "/llms.txt",
  "/NOTICE",
  "/manifest.webmanifest",
  "/service-worker.js",
  "/version.js",
  "/app.js",
  "/first-open.js",
  "/app.css",
  "/design-tokens.css",
  "/icon.svg",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
  SHARE_IMAGE,
  "/firmware/circuitpython/readings.active.jsonl",
  "/firmware/circuitpython/readings.active.idx",
  "/data/collects/collects.json",
  "/data/daily-office/rite-two.json",
  "/data/daily-office/psalter.json",
  "/data/scripture/engwebp.json",
  "/data/scripture/eng-kjv.json",
  "/scripture-pack-loader.js",
  "/scripture-preference.js",
  "/scripture-reading.js",
  "/scripture-resolve.js",
  "/dor-engine/daily-office-content.index.json",
  "/dor-engine/daily-office-content.active.jsonl",
  "/dor-engine/office-appointments.json",
];

const MIME = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".idx": "application/octet-stream",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".json": "application/json; charset=utf-8",
  ".jsonl": "application/jsonl; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const failures = [];
let passed = 0;

function ok(name) {
  passed += 1;
  console.log(`ok  ${name}`);
}

function fail(name, error) {
  failures.push({ name, error });
  console.error(`not ok  ${name}`);
  console.error(`  ${error instanceof Error ? error.message : error}`);
}

function check(name, fn) {
  try {
    fn();
    ok(name);
  } catch (error) {
    fail(name, error);
  }
}

async function checkAsync(name, fn) {
  try {
    await fn();
    ok(name);
  } catch (error) {
    fail(name, error);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function overviewSectionButtons(html) {
  return [...html.matchAll(/<button class="reading\b[^>]*>/g)].map(match => match[0]);
}

function assertReaderControls(view, label) {
  const controls = controlModel(view);
  assert(screenHtml(view).includes('class="weekday"'), `${label} has an even outline today`);
  assert(controls.map(item => item.event).join() === "PREV_DAY,FOCUS,NEXT_DAY", `${label} day controls`);
  assert(controls[1].label.startsWith("Begin "), `${label} play icon has a spoken action`);
  const first = { ...view, focus: view.focusOrder[0], focusPage: 0 };
  const focused = screenHtml(first);
  const pager = controlModel(first);
  assert(pager.map(item => item.event).join() === "PREV_READING,OVERVIEW,NEXT_READING", `${label} page controls`);
  assert(!focused.includes("focus-toolbar") && !focused.includes("focus-continue-hint"), `${label} has only one pager`);
  assert(!focused.includes('<button class="reading focus') && !focused.includes('<button class="prayer-content'), `${label} prose allows selection`);
  assert(handle({ offset: 3, focus: first.focus }, pager[0].event, view).focus === null, `${label} back from first page`);
  for (const [offset, todayRelation] of [[-1, "past"], [3, "future"]]) {
    const outline = { ...view, todayRelation };
    const center = controlModel(outline)[1];
    assert(center.event === "TODAY" && center.label === "Today", `${label} offers Today on ${todayRelation} dates`);
    const html = screenHtml(outline);
    const edge = offset < 0 ? "right" : "left";
    assert(html.includes(`class="weekday weekday-${edge}"`), `${label} marks the edge toward today`);
    const button = overviewSectionButtons(html)[0];
    const action = button.match(/data-event="([^"]+)"/)[1];
    const focused = handle({ offset, focus: null }, action, { focusOrder: view.focusOrder, section: first.focus });
    assert(focused.offset === offset && focused.focus === first.focus, `${label} enters focus on the chosen date`);
    const back = controlModel({ ...outline, ...focused })[1];
    assert(back.event === "OVERVIEW", `${label} offers the outline while focused`);
    const contents = handle({ ...focused, focusPage: 1 }, back.event, view);
    assert(contents.offset === offset && !contents.focus && !contents.focusPage, `${label} returns to the chosen date`);
    const today = handle(contents, controlModel({ ...outline, ...contents })[1].event);
    assert(today.offset === 0 && !today.focus && !today.focusPage, `${label} Today returns to today's outline`);
  }
}

function assertOverviewStartsFocusAtBeginning(html, label) {
  const buttons = overviewSectionButtons(html);
  assert(buttons.length > 0, `${label} overview must render section buttons`);
  for (const button of buttons) {
    assert(
      button.includes('data-event="FOCUS"'),
      `${label} overview section must start focus at the beginning: ${button}`,
    );
    const event = button.match(/data-event="([^"]+)"/)?.[1];
    assert(event === "FOCUS", `${label} overview section event is ${event}, expected FOCUS`);
  }
}

function repoPath(...parts) {
  return join(ROOT, ...parts);
}

async function readText(...parts) {
  return readFile(repoPath(...parts), "utf8");
}

async function exists(...parts) {
  try {
    await stat(repoPath(...parts));
    return true;
  } catch {
    return false;
  }
}

function stripQuery(specifier) {
  return specifier.split("?")[0];
}

function localIsoDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(isoDate, offset) {
  const date = new Date(`${isoDate}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return localIsoDate(date);
}

function recordAt(bytes, offset) {
  const start = offset;
  const newline = bytes.indexOf(10, start);
  const end = newline === -1 ? bytes.length : newline;
  return JSON.parse(Buffer.from(bytes.subarray(start, end)).toString("utf8"));
}

async function listAppJsFiles() {
  const entries = await readdir(ROOT, { withFileTypes: true });
  return entries.filter(entry => entry.isFile() && entry.name.endsWith(".js")).map(entry => entry.name);
}

function extractIds(source) {
  return [...source.matchAll(QUERY_SELECTOR_ID)].map(match => match[1]);
}

function extractShellPaths(workerSource) {
  const paths = new Set();
  for (const match of workerSource.matchAll(/"(\.\/[^"]+)"/g)) {
    paths.add(stripQuery(match[1]));
  }
  for (const match of workerSource.matchAll(/CONTENT_ROOT\}(firmware\/[^"?]+|data\/[^"?]+)/g)) {
    paths.add(`./${match[1]}`);
  }
  paths.add("./firmware/circuitpython/readings.active.jsonl");
  paths.add("./firmware/circuitpython/readings.active.idx");
  paths.add("./data/collects/collects.json");
  paths.add("./data/scripture/engwebp.json");
  paths.add("./data/scripture/eng-kjv.json");
  paths.add("./dor-engine/daily-office-content.index.json");
  paths.add("./dor-engine/daily-office-content.active.jsonl");
  return [...paths];
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = createServer(async (request, response) => {
      try {
        const url = new URL(request.url, "http://127.0.0.1");
        let relative = decodeURIComponent(url.pathname);
        if (relative === "/") relative = "/index.html";
        const file = repoPath(relative.replace(/^\/+/, ""));
        if (!file.startsWith(ROOT)) {
          response.writeHead(403).end();
          return;
        }
        await stat(file);
        response.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
        createReadStream(file).pipe(response);
      } catch {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("not found");
      }
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
    server.on("error", reject);
  });
}

function collectAppointedDeuterocanonCitations(jsonl) {
  const dcName = /^(?:wisdom|ecclus|ecclesiasticus|sirach|baruch|tobit|judith|(?:[1234]\s+)?maccabees|[12]\s+esdras|susanna|bel and the dragon|song of the three(?: young men)?|prayer of manasseh(?:es)?)$/i;
  const cites = new Set();
  for (const line of String(jsonl || "").split("\n")) {
    if (!line.trim()) continue;
    const row = JSON.parse(line);
    const walk = node => {
      if (!node || typeof node !== "object") return;
      if (typeof node.citation === "string") {
        const book = node.citation.replace(/^or\s+/i, "").split(/\s+\d/)[0].replace(/\./g, "").trim();
        if (dcName.test(book)) cites.add(node.citation);
      }
      if (Array.isArray(node)) node.forEach(walk);
      else Object.values(node).forEach(walk);
    };
    walk(row);
  }
  return [...cites].sort();
}

async function fetchStatus(origin, path) {
  const response = await fetch(new URL(path, origin));
  return { path, status: response.status, ok: response.ok, bytes: Number(response.headers.get("content-length") || 0) };
}

const {
  APP_CHANNEL,
  APP_VERSION,
  appVersionLabel,
} = await import("../version.js");
const {
  controlModel,
  DAILY_FOCUS_ORDER,
  dateWithOffset,
  handle,
  keyboardEvent,
  largestWholePrayerFont,
  LORDS_PRAYER_HEADING,
  LORDS_PRAYER_TEXT,
  model,
  numberedLiturgicalTextHtml,
  parseBundle,
  parseCollects,
  prayerLineationHtml,
  remapFocusPageAfterLayout,
  resolvePrayer,
  screenHtml,
  stateForDate,
  swipeEvent,
  upcomingFeastDays,
} = await import("../bookmark-engine.js");
const { composeDailyOffice } = await import("../daily-office.js");
const { createDailyOfficeDayLoader, mergeDailyOfficeContent } = await import("../daily-office-content.js");
const { lessonCitation } = await import("../lectionary.js");
const { parseReadingIndex } = await import("../reading-pack-loader.js");
const { ALL_ICON_ASSET_PATHS, liturgicalColor, liturgicalPixelIsRed } = await import("../pixel-art.js");
const { scheduledServiceAt, officePeriodAt } = await import("../office-schedule.js");
const { buildPrayerCalendar } = await import("../prayer-calendar.js");
const { resolveCitation, unavailableNote } = await import("../scripture-resolve.js");
const { createScripturePackLoader } = await import("../scripture-pack-loader.js");
const {
  applyScriptureToSimpleView,
  applyScriptureToTimedOffice,
  decorateScriptureVerses,
  paginateScriptureVersesByFit,
  psalmTokensToCitation,
  scriptureLessonPages,
  scripturePageBodyText,
  scripturePageShowsCitation,
  VERSE_CONTINUATION,
  versesToPageText,
  withChapterHeadings,
  withPsalmChapterHeadings,
} = await import("../scripture-reading.js");
const { initializeScripturePreference, setScriptureMode } = await import("../scripture-preference.js");
const { initializePrayerFormatPreference, setPrayerFormat } = await import("../prayer-format-preference.js");
const { initializePsalmPreference, setPsalmDisplayMode } = await import("../psalm-preference.js");

const indexHtml = await readText("index.html");
const privacyHtml = await readText("privacy.html");
const termsHtml = await readText("terms.html");
const manifestText = await readText("manifest.webmanifest");
const workerSource = await readText("service-worker.js");
const appJs = await readText("app.js");
const jsFiles = await listAppJsFiles();
const versionedTextFiles = [
  "index.html",
  "privacy.html",
  "terms.html",
  "manifest.webmanifest",
  ...jsFiles,
];

await checkAsync("first open and worker handoff", () => import("./check-first-open.mjs"));

check("link previews match the reader title, description and artwork", () => {
  const meta = Object.fromEntries(Array.from(
    indexHtml.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]+)"/g),
    match => [match[1], match[2]],
  ));
  const title = indexHtml.match(/<title>([^<]+)<\/title>/)?.[1];
  for (const prefix of ["og", "twitter"]) {
    assert(title && meta[`${prefix}:title`] === title, `${prefix} title differs from page title`);
    assert(meta.description && meta[`${prefix}:description`] === meta.description, `${prefix} description differs from page description`);
  }
  assert(meta["og:image:alt"] && meta["og:image:alt"] === meta["twitter:image:alt"], "image alt text must match");
  assert(meta["og:image"] === `https://simpleliturgy.com${SHARE_IMAGE}`, "use the published preview image");
  assert(meta["og:image"] === meta["twitter:image"], "use the same absolute image URL");
  assert(MIME[extname(SHARE_IMAGE)] === meta["og:image:type"], "preview image type must match the file");
});

check("production channel is locked", () => {
  assert(APP_CHANNEL === "production", `APP_CHANNEL must be production, got ${APP_CHANNEL}`);
  assert(/^\d+\.\d+\.\d+$/.test(APP_VERSION), `APP_VERSION must be semver, got ${APP_VERSION}`);
  assert(appVersionLabel().includes(APP_VERSION), "version label must include APP_VERSION");
  assert(!appVersionLabel().toLowerCase().includes("staging"), "production label must not mention staging");
});

check("promote tag matches APP_VERSION", () => {
  if (process.env.GITHUB_REF_TYPE !== "tag") return;
  const tag = process.env.GITHUB_REF_NAME || "";
  assert(tag === `v${APP_VERSION}`, `tag ${tag || "(empty)"} must be v${APP_VERSION}`);
});

await checkAsync("Pages publish stays off ordinary main merges", async () => {
  const verifyWorkflow = await readText(".github/workflows/pages.yml");
  const publishWorkflow = await readText(".github/workflows/publish-pages.yml");
  const workflowNames = (await readdir(repoPath(".github/workflows"))).filter(name => name.endsWith(".yml") || name.endsWith(".yaml"));
  assert(workflowNames.includes("publish-pages.yml"), "publish-pages.yml must exist");
  assert(workflowNames.includes("staging.yml"), "staging publish workflow must exist");
  for (const name of workflowNames) {
    if (name === "publish-pages.yml") continue;
    const text = await readText(".github/workflows", name);
    assert(!text.includes("actions/deploy-pages"), `${name} must not reference actions/deploy-pages`);
    assert(!text.includes("actions/upload-pages-artifact"), `${name} must not upload a Pages artifact`);
  }
  assert(!verifyWorkflow.includes("deploy-pages"), "tag verify workflow must not deploy Pages");
  assert(!verifyWorkflow.includes("environment:"), "tag verify workflow must not enter github-pages");
  assert(verifyWorkflow.includes("v*.*.*"), "tag verify workflow must still run on version tags");
  assert(publishWorkflow.includes("workflow_run"), "Pages publish must follow the tagged verify workflow");
  assert(publishWorkflow.includes("Deploy Simple Liturgy"), "Pages publish must wait on Deploy Simple Liturgy");
  assert(publishWorkflow.includes("actions/deploy-pages"), "Pages publish must deploy the tagged commit");
  assert(
    publishWorkflow.includes("startsWith(github.event.workflow_run.head_branch, 'v')"),
    "Pages publish must check out the tagged commit only after a v* verify"
  );
  assert(
    publishWorkflow.includes("github.event.workflow_run.head_sha"),
    "Pages publish must check out the tagged commit, not the latest main tip"
  );
  const stagingWorkflow = await readText(".github/workflows/staging.yml");
  assert(stagingWorkflow.includes("branches:\n      - main"), "staging publish runs on main");
  assert(stagingWorkflow.includes("group: staging"), "staging publish uses its own concurrency group");
  assert(stagingWorkflow.includes("cancel-in-progress: true"), "staging publish may cancel an older staging run");
  assert(!stagingWorkflow.includes("group: pages"), "staging publish must not take the production deploy lock");
  assert(publishWorkflow.includes("group: pages"), "production publish keeps the pages concurrency group");
  assert(!stagingWorkflow.includes("environment:"), "staging publish must not enter github-pages");
  assert(stagingWorkflow.includes("secrets.STAGING_REPO_TOKEN"), "staging publish uses the staging repository token");
  assert(stagingWorkflow.includes("fetch-depth: 0"), "staging publish keeps main history for already-installed workers");
  assert(!(await exists("CNAME")), "a CNAME file would retarget the production Pages domain");
  assert(!(await exists("robots.txt")), "robots.txt must stay off the production tree");
  assert(!indexHtml.includes("noindex"), "noindex must stay off the committed site");
});

await checkAsync("staging copy is rewritten only at deploy time", async () => {
  const temp = await mkdtemp(join(tmpdir(), "staging-rewrite-"));
  try {
    const sha = "a".repeat(40);
    const id = stagingBuildId(sha);
    assert(id === `staging-${sha}`, "staging id includes the commit");
    assert(!/^v\d+\.\d+\.\d+/.test(id), "staging id must not look like a production tag");
    for (const name of ["version.js", "service-worker.js", "analytics.js", "app.js", "index.html", "privacy.html", "terms.html", "manifest.webmanifest"]) {
      await cp(repoPath(name), join(temp, name));
    }
    const prior = "b".repeat(40);
    await prepareStagingTree(temp, { commit: sha, priorCommits: [prior, sha] });
    const version = await readFile(join(temp, "version.js"), "utf8");
    assert(version.includes('export const APP_CHANNEL = "staging"'), "rewritten channel");
    const stagedVersion = await import(join(temp, "version.js"));
    assert(stagedVersion.BUILD_ID === id && stagedVersion.appVersionLabel() === `Version ${id} · Staging`,
      "the web and generator share the full staging id");
    assert(!version.includes('APP_CHANNEL = "production"'), "rewritten copy drops the production channel");
    const worker = await readFile(join(temp, "service-worker.js"), "utf8");
    assert(worker.includes(`const CACHE = "daily-office-reader-${id}";`), "cache uses the staging id");
    assert(!worker.includes("daily-office-reader-v0.3.148"), "production cache name is not reused");
    assert(worker.includes(`?v=${id}`), "versioned worker urls use the staging id");
    const installListener = worker.match(/self\.addEventListener\("install", event => \{[\s\S]*?\n\}\);/);
    assert(installListener, "staging install listener");
    assert(installListener[0].includes("event.waitUntil(self.skipWaiting())"), "staging install activates before caching");
    assert(!/caches\.|cache\.(?:put|addAll)|cache:\s*"reload"/.test(installListener[0]), "staging install does not touch Cache Storage");
    assert(worker.includes("async function stagingNavigation"), "staging navigations revalidate on open");
    const scope = "https://example.org/site/";
    const stored = new Map();
    const listeners = {};
    const context = {
      URL, Request,
      self: { registration: { scope }, location: new URL(scope), addEventListener(type, fn) { listeners[type] = fn; } },
      caches: { open: async () => ({ put: (key, response) => stored.set(key, response) }) },
      fetch(input, options) {
        // A cold start can reuse an old document for the original navigation URL.
        const url = new URL(input.url || input);
        return new Response(options.cache === "no-store" && url.searchParams.get("staging-build") === id
          ? id : "old shell");
      },
    };
    runInNewContext(worker, context);
    const navigated = [];
    context.caches.keys = async () => [];
    context.self.clients = {
      claim: async () => {},
      matchAll: async () => ["", "kindle", "kindle/?calendar", "kindle/2026-12-17.html", "kindle-extra"].map(path => ({
        url: scope + path, navigate: async () => navigated.push(path),
      })),
    };
    let activation;
    listeners.activate({ waitUntil(promise) { activation = promise; } });
    await activation;
    assert(navigated.join() === ",kindle-extra", "activation reloads web only, leaving scoped Kindle readers in place");
    const navigation = await context.stagingNavigation({ url: scope });
    assert(await navigation.text() === id, "reopening staging must bypass the previous build's homepage");
    assert(await stored.get(scope)?.text() === id, "save the new shell at the original offline URL");
    assert(worker.includes('self.registration.waiting?.postMessage({ type: "SKIP_WAITING" })'), "an open navigation activates a waiting worker");
    assert(worker.includes('type === "SKIP_WAITING"'), "a waiting worker can be asked to take control");
    assert(worker.includes("client.navigate(next.href).catch"), "staging worker navigates the open app onto the new shell");
    assert(!worker.includes("await client.navigate"), "activation does not wait for the navigation it starts");
    assert(worker.includes("clients.claim"), "staging worker still takes control of the open app");
    assert(worker.includes("keys.filter(() => false)"), "staging does not keep the previous shell cache");
    assert(!worker.includes("cache.addAll(SHELL)"), "staging install does not wait on the scripture packs");
    assert(!/event\.respondWith\(currentVersionCacheFirst\(event\.request/.test(worker), "staging navigations are not cache-first");
    const syntax = spawnSync(process.execPath, ["--check", join(temp, "service-worker.js")], { encoding: "utf8" });
    assert(syntax.status === 0, syntax.stderr || "rewritten staging worker failed to parse");
    const appSyntax = spawnSync(process.execPath, ["--check", join(temp, "app.js")], { encoding: "utf8" });
    assert(appSyntax.status === 0, appSyntax.stderr || "rewritten staging app failed to parse");
    const stagingApp = await readFile(join(temp, "app.js"), "utf8");
    assert(stagingApp.includes('register("./service-worker.js", { updateViaCache: "none" })'), "staging keeps the installed service worker URL");
    assert(!stagingApp.includes("service-worker.js?v="), "staging does not register a different worker URL");
    assert(stagingApp.includes('fetch("./service-worker.js", { cache: "no-store" })'), "staging refreshes the cached worker script");
    assert(stagingApp.includes("registration.waiting?.postMessage({ type: \"SKIP_WAITING\" })"), "opening the app activates a worker iOS left waiting");
    assert(stagingApp.includes('window.addEventListener("pageshow", checkForUpdate)'), "opening the installed app checks for a staging publish");
    assert(stagingApp.includes("staging-shell"), "a new staging worker reloads onto a fresh document");
    assert(stagingApp.includes('window.location.replace(next.href)'), "the reload is a new document, not a snapshot restore");
    const committedWorker = await readText("service-worker.js");
    assert(committedWorker.includes("cache.addAll(SHELL)"), "production install still precaches its shell");
    assert(!committedWorker.includes("stagingNavigation"), "production worker stays on its own update path");
    const committedApp = await readText("app.js");
    assert(committedApp.includes('register("./service-worker.js", { updateViaCache: "none" })'), "production registration stays unversioned");
    assert(!committedApp.includes("staging-shell"), "production app does not reload as a staging shell");
    const analytics = await readFile(join(temp, "analytics.js"), "utf8");
    assert(!analytics.includes("cloud.umami.is"), "staging omits the Umami script");
    assert(!analytics.includes("dab0bd9b-34dc-4e61-8292-fdecfe97b3cc"), "staging omits the Umami website id");
    const robots = await readFile(join(temp, "robots.txt"), "utf8");
    assert(robots.includes("Disallow: /"), "staging robots.txt");
    for (const name of ["index.html", "privacy.html", "terms.html"]) {
      const html = await readFile(join(temp, name), "utf8");
      assert(html.includes('name="robots" content="noindex, nofollow"'), `${name} noindex`);
      assert(html.includes(`?v=${id}`), `${name} cache-busts with the staging id`);
    }
    const stagedIndex = await readFile(join(temp, "index.html"), "utf8");
    for (const tag of ["og:image", "twitter:image"]) {
      assert(stagedIndex.includes(`"${tag}" content="https://parksmithh.github.io/simple-liturgy-staging${SHARE_IMAGE}"`), `${tag} uses staged artwork`);
    }
    assert(stagedIndex.includes(`?v=staging-${prior}`), "an already-installed worker recognizes this document");
    assert(!stagedIndex.includes("service-worker.js?v="), "the page does not point at a new worker URL");
    const manifest = await readFile(join(temp, "manifest.webmanifest"), "utf8");
    assert(manifest.includes('"name": "Simple Liturgy Staging"'), "manifest name marks staging");
    const committed = await readText("version.js");
    assert(committed.includes('export const APP_CHANNEL = "production"'), "committed channel stays production");
    assert(!committed.includes("staging-"), "committed version.js has no staging id");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

const annualBooks = ["web", "kjv"].map(mode => `epub/simple-liturgy-2027-${mode}.epub`);
await checkAsync("staging sync preserves workflows and drops CNAME", async () => {
  const root = await mkdtemp(join(tmpdir(), "staging-sync-"));
  const source = join(root, "source");
  const dest = join(root, "dest");
  try {
    await mkdir(join(source, ".github/workflows"), { recursive: true });
    await mkdir(join(dest, ".github/workflows"), { recursive: true });
    await writeFile(join(source, ".github/workflows/staging.yml"), "source-workflow\n");
    await writeFile(join(dest, ".github/workflows/pages.yml"), "dest-workflow\n");
    await writeFile(join(source, "index.html"), "fresh\n");
    const { build, writeBooks } = await import("./build-epub.mjs");
    writeBooks(join(source, "epub"), build());
    await cp(repoPath(".gitignore"), join(source, ".gitignore"));
    await writeFile(join(source, "CNAME"), "simpleliturgy.com\n");
    await writeFile(join(dest, "CNAME"), "staging.simpleliturgy.com\n");
    await writeFile(join(dest, "old.txt"), "gone\n");
    const gitInDest = (args) => spawnSync("git", args, { cwd: dest, encoding: "utf8" });
    const init = gitInDest(["init", "-b", "main"]);
    assert(init.status === 0, init.stderr || "git init failed");
    gitInDest(["config", "user.email", "staging-sync@example.com"]);
    gitInDest(["config", "user.name", "staging sync"]);
    const firstAdd = gitInDest(["add", "CNAME", "old.txt", ".github/workflows/pages.yml"]);
    assert(firstAdd.status === 0, firstAdd.stderr || "git add failed");
    const firstCommit = gitInDest(["commit", "-m", "seed staging workflow"]);
    assert(firstCommit.status === 0, firstCommit.stderr || "git commit failed");
    await syncStagingTree(source, dest);
    assert(await readFile(join(dest, ".github/workflows/pages.yml"), "utf8") === "dest-workflow\n", "dest workflow preserved");
    assert(!(await stat(join(dest, ".github/workflows/staging.yml")).then(() => true).catch(() => false)), "source workflow was not copied");
    assert(!(await stat(join(dest, "CNAME")).then(() => true).catch(() => false)), "CNAME was removed");
    assert(!(await stat(join(dest, "old.txt")).then(() => true).catch(() => false)), "stale file was removed");
    assert(await readFile(join(dest, "index.html"), "utf8") === "fresh\n", "site file was copied");
    stageSite("", dest);
    for (const path of annualBooks) {
      assert(gitInDest(["ls-files", "--error-unmatch", path]).status === 0, `missing staged ${path}`);
      assert(indexHtml.includes(`href="./${path}" download`), `missing download ${path}`);
    }
    const stagedWorkflows = spawnSync("git", ["diff", "--cached", "--name-only", "--", ".github/workflows"], { cwd: dest, encoding: "utf8" });
    assert(stagedWorkflows.status === 0 && !stagedWorkflows.stdout.trim(), stagedWorkflows.stdout || "workflow path was staged");
    const porcelain = spawnSync("git", ["status", "--porcelain", "--", ".github/workflows"], { cwd: dest, encoding: "utf8" });
    assert(porcelain.status === 0 && !porcelain.stdout.trim(), porcelain.stdout || "workflow worktree changed");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

await checkAsync("staging publish sends basic auth without putting the token in the url", async () => {
  const token = "test-token-not-real";
  const encoded = Buffer.from(`x-access-token:${token}`, "utf8").toString("base64");
  const header = stagingAuthorizationHeader(token);
  assert(header === `AUTHORIZATION: basic ${encoded}`, "basic x-access-token header");
  assert(!/bearer/i.test(header), "git smart http auth is not bearer");
  const env = stagingGitEnv(token, {});
  assert(env.GIT_CONFIG_COUNT === "1", "git config count");
  assert(env.GIT_CONFIG_KEY_0 === "http.https://github.com/.extraheader", "host-scoped extraheader");
  assert(env.GIT_CONFIG_VALUE_0 === header, "header is the config value");
  assert(env.GIT_TERMINAL_PROMPT === "0", "prompts stay disabled");
  assert(redactStagingAuth(`url ${token} header ${encoded}`, token) === "url *** header ***", "token and base64 are redacted");
  const carried = stagingGitEnv(token, { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "safe.directory", GIT_CONFIG_VALUE_0: "*" });
  assert(carried.GIT_CONFIG_COUNT === "2", "existing git config entries stay");
  assert(carried.GIT_CONFIG_KEY_0 === "safe.directory", "existing key is kept");
  assert(carried.GIT_CONFIG_KEY_1 === "http.https://github.com/.extraheader", "auth header is appended");
  const source = await readText("scripts/publish-staging-repo.mjs");
  assert(source.includes("https://github.com/${repository}.git"), "remote stays a token-free https url");
  assert(!source.includes("@github.com"), "token is not embedded in the remote url");
  assert(!source.includes("http.extraheader="), "header is not passed with git -c");
  assert(source.includes(":!.github/workflows"), "workflow paths stay unstaged");
  assert(source.includes("Refusing to push workflow changes"), "staged workflows are still refused");

  const seen = [];
  const server = createServer((request, response) => {
    seen.push(request.headers.authorization || "");
    response.writeHead(401, { "Content-Type": "text/plain" });
    response.end("nope");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address();
    const local = stagingGitEnv(token, process.env);
    const index = Number(local.GIT_CONFIG_COUNT) - 1;
    local[`GIT_CONFIG_KEY_${index}`] = `http.http://127.0.0.1:${port}/.extraheader`;
    const url = `http://127.0.0.1:${port}/repo.git`;
    const result = await new Promise((resolve, reject) => {
      const child = spawn("git", ["ls-remote", url], { env: local, stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      const timer = setTimeout(() => child.kill("SIGTERM"), 15000);
      child.stdout.on("data", (buf) => { stdout += buf; });
      child.stderr.on("data", (buf) => { stderr += buf; });
      child.on("error", reject);
      child.on("close", (status) => {
        clearTimeout(timer);
        resolve({ status, stdout, stderr });
      });
    });
    assert(result.status !== 0, "unauthorized probe should fail");
    const output = `${result.stdout}${result.stderr}`;
    assert(!output.includes(token), "git output must not include the token");
    assert(!output.includes(encoded), "git output must not include the encoded token");
    assert(seen.some((value) => value === `basic ${encoded}`), `wire header ${seen.join("|") || "(none)"}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

await checkAsync("promote ritual requires a live simpleliturgy.com check", async () => {
  const contributing = await readText("CONTRIBUTING.md");
  assert(contributing.includes("simpleliturgy.com"), "CONTRIBUTING must name the public hostname");
  assert(
    contributing.includes("Do not say the promote is live until the public hostname passes"),
    "push to prod must require a live-site check of simpleliturgy.com, not only Actions or localhost"
  );
});

await checkAsync("versioned assets use APP_VERSION", async () => {
  const unexpected = [];
  for (const file of versionedTextFiles) {
    const text = await readText(file);
    for (const match of text.matchAll(SEMVER_QUERY)) {
      if (match[1] !== APP_VERSION) unexpected.push(`${file} has ?v=${match[1]}`);
    }
  }
  assert(unexpected.length === 0, unexpected.join("; ") || "mixed versions");
  assert(workerSource.includes(`daily-office-reader-v${APP_VERSION}`), "service worker cache name must include APP_VERSION");
  assert(workerSource.includes(`?v=${APP_VERSION}`), "service worker must version the current release");
  assert(workerSource.includes("skipWaiting"), "a newly installed worker must activate without waiting for every client to close");
  assert(appJs.includes("controllerchange"), "the reader must reload when a new service worker takes control");
});

await checkAsync("single bottom pager fits the visible reader on mobile and desktop", async () => {
  const css = await readText("app.css");
  const settingsEnd = indexHtml.indexOf("</main>");
  const readerAt = indexHtml.indexOf('<section class="reader"');
  const footerAt = indexHtml.indexOf('<footer class="app-footer">');
  assert(settingsEnd > 0 && readerAt > settingsEnd, "reader follows the settings page");
  assert(footerAt > 0 && footerAt < settingsEnd, "install, FAQ, and credit footer stays inside settings");
  const readerRule = css.match(/\.reader \{[^}]*\}/);
  assert(readerRule && /position:\s*fixed/.test(readerRule[0]), "reader stays fixed to one screen");
  const lockedReader = css.match(/html:not\(\.settings-open\)[^{]*\{[^}]*\}/g) || [];
  assert(lockedReader.length > 0, "reader surface locks the page");
  assert(
    lockedReader.every(block => /overflow:\s*hidden/.test(block) && /height:\s*100%/.test(block)),
    "reader page does not scroll to reach a footer",
  );
  const pager = indexHtml.indexOf('<nav class="navigation-controls"');
  assert(pager > indexHtml.indexOf('id="screen"') && pager < indexHtml.indexOf("</section>", readerAt), "one navigation row below the reading");
  assert(/\.navigation-controls \{[^}]*flex:\s*none/.test(css), "pager keeps its own space");
  assert(!/\.navigation-controls \{[^}]*display:\s*none/.test(css), "pager stays available on mobile");
  assert(/\.screen-copy \{[^}]*touch-action:\s*pan-y pinch-zoom/.test(css), "horizontal swipes reach the reader on its scrollable surface");
  assert(/\.reading\.focus \{[^}]*user-select:\s*text/.test(css), "can select words in reader");
  assert(
    !/\.installed-pwa \.reader \{[^}]*height:\s*100vh/.test(css),
    "installed reader must not use 100vh, which clips the footer past the standalone webview",
  );
  assert(
    /:root\[data-standalone\] \.reader,\s*\.installed-pwa \.reader \{[^}]*height:\s*var\(--standalone-viewport-height,\s*100dvh\)/.test(css),
    "standalone reader is pinned to the measured visible height",
  );
  assert(indexHtml.includes("--standalone-viewport-height"), "standalone shell measures the visible height before paint");
  assert(indexHtml.includes("window.innerHeight"), "visible height comes from innerHeight");
  const tokens = await readText("design-tokens.css");
  assert(
    /:root\[data-theme="dark"\][\s\S]*--screen-ink:\s*var\(--color-bwr-paper\)/.test(tokens),
    "dark theme ink stays the light paper color",
  );
});

await checkAsync("iOS PWA avoids black-translucent status bar blur", async () => {
  const indexHtml = await readText("index.html");
  const appCss = await readText("app.css");
  const appJs = await readText("app.js");
  const themeJs = await readText("theme.js");
  assert(
    !indexHtml.includes("black-translucent"),
    "black-translucent locks iOS 27 scroll-edge blur on; use opaque black/default instead"
  );
  assert(
    /apple-mobile-web-app-status-bar-style" content="black"/.test(indexHtml),
    "index must ship an opaque Apple status bar style for installed PWAs"
  );
  assert(indexHtml.includes("ios-pwa-status-strip"), "index must include the iOS PWA status strip");
  assert(indexHtml.includes("dataset.standalone"), "index must mark standalone before first paint");
  assert(appCss.includes("ios-pwa-status-strip"), "app.css must style the iOS PWA status strip");
  assert(appCss.includes("background-clip: text"), "status strip must use background-clip:text so it samples without painting");
  assert(appCss.includes("ios-pwa-blur-panel"), "app.css must style the iOS PWA blur kick panel");
  assert(appCss.includes("--reader-top"), "reader must share a --reader-top inset for header and menu");
  assert(
    /--reader-top:\s*max\(16px,\s*calc\(env\(safe-area-inset-top\) \+ 8px\)\)/.test(appCss),
    "portrait reader must trust safe-area with a 16px floor (no 56px double-pad)"
  );
  assert(themeJs.includes("statusBarMeta"), "theme.js must sync the Apple status bar style with light/dark theme");
  assert(themeJs.includes('"black"'), "dark theme must set status bar style to black");
  assert(themeJs.includes('"default"'), "light theme must set status bar style to default");
  assert(appJs.includes("statusBarMeta"), "app.js must pass statusBarMeta into theme");
  assert(appJs.includes("kickIosPwaTopBlur"), "app.js must kick iOS PWA top blur on install");
});

check("JavaScript modules parse", () => {
  const errors = [];
  for (const file of jsFiles) {
    const result = spawnSync(process.execPath, ["--check", repoPath(file)], { encoding: "utf8" });
    if (result.status !== 0) errors.push(`${file}: ${result.stderr.trim() || result.stdout.trim()}`);
  }
  assert(errors.length === 0, errors.join("\n") || "syntax errors");
});

await checkAsync("module imports resolve to files", async () => {
  const missing = [];
  for (const file of jsFiles) {
    const text = await readText(file);
    for (const match of text.matchAll(IMPORT_REF)) {
      const target = stripQuery(match[1]);
      if (!await exists(target.slice(2))) missing.push(`${file} -> ${target}`);
    }
  }
  assert(missing.length === 0, `missing imports: ${missing.join(", ")}`);
});

await checkAsync("HTML, manifest, and worker assets exist", async () => {
  const missing = [];
  const manifest = JSON.parse(manifestText);
  assert(manifest.name === "Simple Liturgy", "manifest name");
  assert(manifest.start_url === "./", "manifest start_url");
  assert(manifest.display === "standalone", "manifest display");
  for (const icon of manifest.icons || []) {
    const path = stripQuery(icon.src);
    if (!await exists(path.slice(2))) missing.push(path);
  }
  for (const html of [indexHtml, privacyHtml, termsHtml]) {
    for (const match of html.matchAll(LOCAL_REF)) {
      const path = match[1];
      if (annualBooks.includes(path.slice(2))) continue; // Generated and staged in the publish test.
      if (!await exists(path.slice(2))) missing.push(path);
    }
  }
  for (const path of extractShellPaths(workerSource)) {
    if (!await exists(path.slice(2))) missing.push(path);
  }
  assert(await exists(".nojekyll"), "GitHub Pages needs .nojekyll");
  assert(missing.length === 0, `missing assets: ${[...new Set(missing)].join(", ")}`);
});

check("index.html has the reader shell and settings controls", () => {
  for (const id of REQUIRED_HTML_IDS) {
    assert(indexHtml.includes(`id="${id}"`), `missing #${id}`);
  }
  assert(indexHtml.includes('class="reader"'), "missing reader root");
  assert(indexHtml.includes(`import("./app.js?v=${APP_VERSION}")`), "missing app module");
  const referenced = new Set(extractIds(appJs));
  const absent = [...referenced].filter(id => !indexHtml.includes(`id="${id}"`));
  assert(absent.length === 0, `app.js selectors missing from index.html: ${absent.join(", ")}`);
});

check("Kindle opens the light reader before the app starts", () => {
  const firstScript = indexHtml.match(/<script>([\s\S]*?)<\/script>/);
  function redirect(userAgent, script = { noModule: false }) {
    let target;
    runInNewContext(firstScript[1], {
      navigator: { userAgent },
      document: { createElement: () => script },
      location: { replace: url => { target = url; } },
    });
    return target;
  }
  assert(redirect("Mozilla/5.0 (Linux) AppleWebKit/531.2+ Kindle/3.0+") === "./kindle/", "Kindle redirect");
  assert(redirect("Legacy WebKit", {}) === "./kindle/", "browser without modules");
  assert(!redirect("Mozilla/5.0 (Kindle Fire) Silk/130.0"), "Fire tablet should keep the app");
  assert(!redirect("Mozilla/5.0 (iPhone) Mobile Safari"), "phones should keep the app");
  assert(/<noscript>[\s\S]*?\.\/kindle\//.test(indexHtml), "script-free Kindle entry");
});

await checkAsync("a production upgrade fetches fresh entry pages before taking control", async () => {
  const scope = "https://example.org/site/";
  const pages = new Set(["", "index.html", "privacy.html", "terms.html"].map(path => new URL(path, scope).href));
  const listeners = {};
  let activated = false;
  runInNewContext(workerSource, {
    URL, Request,
    self: {
      registration: { scope }, location: new URL(scope),
      addEventListener(type, listener) { listeners[type] = listener; },
      skipWaiting() { activated = true; },
    },
    caches: { open: async () => ({
      addAll(requests) {
        assert(!activated, "cache the shell before activation");
        for (const request of requests) {
          if (request.cache === "reload") pages.delete(request.url);
        }
      },
    }) },
  });
  let installation;
  listeners.install({ waitUntil(promise) { installation = promise; } });
  await installation;
  assert(!pages.size && activated, "reload all HTML entry points and activate the new worker");
});

await checkAsync("installed app leaves Kindle pages and EPUB downloads to the browser", async () => {
  const scope = "https://example.org/site/";
  const listeners = {};
  runInNewContext(workerSource, {
    URL, Request,
    self: {
      registration: { scope }, location: new URL(scope),
      addEventListener(type, listener) { listeners[type] = listener; },
    },
    caches: { open: async () => ({ match: async key => key === "./" ? "cached shell" : null }) },
    fetch: async () => ({ ok: false }),
  });
  async function navigate(path) {
    let response;
    listeners.fetch({
      request: { method: "GET", url: new URL(path, scope).href, mode: "navigate" },
      waitUntil() {},
      respondWith(value) { response = value; },
    });
    return response;
  }
  assert(await navigate("./") === "cached shell", "ordinary navigation retains the app fallback");
  for (const path of [...annualBooks, "kindle", "kindle/", "kindle/?calendar", "kindle/2026-12-16.html"]) {
    assert(await navigate(path) === undefined, `worker intercepted ${path}`);
  }
});

function checkPsalmIcons(html, context) {
  const icons = [...html.matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/g)];
  assert(icons.length === 2, `${context} has both Psalm icons`);
  for (const [index, label] of ["Morning", "Evening"].entries()) {
    const [, attributes, shape] = icons[index];
    assert(attributes.includes('role="img"') && attributes.includes(`aria-label="${label}"`)
      && shape.includes("<path"), `${context} has a labeled ${label} vector icon`);
  }
  assert(!/[\u2600\u263e]/.test(html), `${context} does not depend on font or emoji rendering`);
}

await checkAsync("Kindle serves one self-contained day and a script-free calendar", async () => {
  const { buildKindle } = await import("./build-kindle.mjs");
  const output = await mkdtemp(join(tmpdir(), "kindle-check-"));
  try {
    await buildKindle(output);
    const read = file => readFile(join(output, file), "utf8");
    const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
    const dates = (await readdir(output)).filter(file => /^\d{4}-\d\d-\d\d\.html$/.test(file));
    assert(dates.length === bundle.dates.size, "every date has a page");
    const entry = await read("index.html");
    assert(entry.includes('href="2028.html"'), "year link");
    assert((await read("2028.html")).includes('href="2028-02-29.html"'), "leap day link");
    const day = await read("2026-12-16.html");
    assert(day.includes('href="time-zone.html"') && (await read("time-zone.html")).includes("Central"),
      "the Kindle settings link to a local clock correction");
    const collects = parseCollects(await readText("data/collects/collects.json"));
    const morning = "2026-12-17";
    const simple = model(bundle, { offset: 0, focus: "PS" }, morning, collects);
    const psalm = (await read(morning + ".html")).split('id="morning">')[1].split('class="back"')[0];
    const plain = html => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&")
      .replace(/&#(?:39|x27);/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
    for (const [mode, edition] of [["web", "engwebp"], ["kjv", "eng-kjv"]]) {
      const pack = JSON.parse(await readText(`data/scripture/${edition}.json`));
      const view = applyScriptureToSimpleView(simple, {
        scriptureMode: mode, pack, psalmDisplayMode: "by-time-of-day", psalmOffice: "morning",
      });
      const html = mode === "web" ? psalm : JSON.parse(await read(morning + ".kjv.json")).readings.morning;
      const expected = Object.entries(pack.books.PSA[50]).map(([n, verse]) => n + " " + verse).join(" ");
      assert(view.scripturePages.PS.citation === "Psalm 50" && plain(html).includes(expected)
        && plain(screenHtml(view)).includes(expected), `${morning} ${mode} Psalm 50 must match the complete source text`);
    }
    for (const date of ["2026-12-16", "2026-12-25", "2027-03-28"]) {
      const web = model(bundle, { offset: 0 }, date, collects);
      const html = await read(date + ".html");
      const ids = [...html.matchAll(/class="passage" id="([^"]+)"/g)].map(match => match[1]);
      const slots = { PRAYER: "opening", PS: "morning,evening", OT: "first", NT: "second",
        GS: "gospel", LORDS_PRAYER: "closing", GLORIA: "gloria" };
      assert(ids.join() === web.focusOrder.map(key => slots[key]).join(), `${date} Simple order differs`);
    }
    checkPsalmIcons(day.split('<div class="passage"')[0], "Kindle overview");
    for (const office of ["morning", "evening"]) {
      const section = day.split(`class="passage" id="${office}"`)[1].split("</h3>")[0];
      checkPsalmIcons(section, `Kindle ${office} citations`);
    }
    const calendar = [...bundle.dates.keys()].sort();
    const feasts = upcomingFeastDays(bundle, "2026-12-19");
    const firstList = `feasts-${feasts[0].date}.html`;
    const list = await read(firstList);
    assert(!list.includes("<script src=") && list.includes(`href="feasts-${feasts[12].date}.html"`), "static feast lists link to the next group without a reader download");
    const entries = [...list.matchAll(/href="([0-9-]+)\.html">[^<]*<strong>([^<]+)<\/strong>/g)];
    assert(entries.length === 12 && entries.every(([, date, title], i) =>
      date === feasts[i].date && plain(title) === feasts[i].title), "feast days follow the web calendar across New Year");
    for (const suffix of ["", ".morning", ".evening", ".noonday", ".compline"]) {
      const dated = await read(`2026-12-19${suffix}.html`);
      assert(dated.split(`href="${firstList}"`).length === 3, "feast links in settings and the script-free overview");
    }
    assert((await read("2026-12-21.html")).includes(firstList) && (await read("2026-12-22.html")).includes("feasts-2026-12-24.html"),
      "include the selected feast and advance on the next day");
    for (const format of ["simple", "traditional"]) {
      for (const time of ["morning", "evening"]) {
        assert(day.includes(`id="preview-${format}-${time}"`), `Preview ${format} ${time}`);
      }
    }
    for (const service of ["noonday", "compline"]) {
      assert(day.includes(`href="2026-12-16.${service}.html"`) && day.includes(`id="${service}-enabled"`)
        && day.includes(`id="preview-${service}"`), `Kindle offers ${service} with and without scripts`);
      for (const date of ["2026-12-19", "2027-02-10", "2027-03-28", "2028-02-29"]) {
        const web = model(bundle, { offset: 0 }, date, collects, { service });
        const html = await read(`${date}.${service}.html`);
        const sections = html.split('<div class="passage" id="');
        const intro = sections.shift();
        assert(!intro.includes('class="traditional"') && !intro.includes("<i>"), "short offices use the single-column outline");
        assert(intro.includes(`data-service="${service}"`) && sections.length === web.focusOrder.length,
          `${date} ${service} has the web office`);
        web.focusOrder.forEach((key, i) => {
          const id = sections[i].split('"')[0];
          const section = web.office.sections[key];
          assert(intro.includes(`href="#${id}"`) && sections[i].includes('href="#readings"'), `${key} links`);
          const body = plain(sections[i].split('class="back"')[0]);
          for (const text of [section.citation, section.text, section.response, section.closingPage].filter(Boolean)) {
            assert(body.includes(text.replace(/\*/g, " ").replace(/\s+/g, " ").trim()), `${date} ${key} content`);
          }
        });
      }
    }
    for (const office of ["", ".morning", ".evening", ".noonday", ".compline"]) {
      const page = date => read(`${date}${office}.html`);
      assert((await page("2026-12-24")).includes('data-next="2026-12-25"')
        && (await page("2026-12-25")).includes('data-prev="2026-12-24"'), "swipe to Christmas and back");
      assert((await page("2028-02-29")).includes('data-prev="2028-02-28" data-next="2028-03-01"'), "leap day neighbors");
      assert((await page(calendar[0])).includes('data-prev=""')
        && (await page(calendar.at(-1))).includes('data-next=""'), "stop at the calendar limits");
    }
    const kjv = JSON.parse(await read("2026-12-16.kjv.json"));
    assert(kjv.date === "2026-12-16" && kjv.readings.gospel.includes("The beginning of the gospel of Jesus Christ"),
      "KJV has the same day's Gospel");
    assert(kjv.readings["evening-lesson-1"].includes("And he shewed me Joshua"),
      "KJV also includes the separate evening appointment");
    assert(!day.includes("Remember the word unto thy servant"), "KJV is separate from the initial page");
    const compact = html => html.replace(/>\s+</g, "><").trim();
    for (const key of ["theme", "font", "prayer-format", "scripture", "psalm"]) {
      const start = indexHtml.indexOf(`<fieldset class="settings-options ${key}-options">`);
      assert(start !== -1 && compact(day).includes(compact(indexHtml.slice(start, indexHtml.indexOf("</fieldset>", start)))),
        `Kindle shares the app's ${key} options`);
    }
    const kjvPack = JSON.parse(await readText("data/scripture/eng-kjv.json"));
    for (const service of ["morning", "evening"]) {
      const full = await read(`2026-12-16.${service}.html`);
      const lessons = [...full.matchAll(/data-reading="([^"]+)"/g)];
      const citations = service === "morning" ? ["Isaiah 9:8-17", "2 Peter 2:1-10a"] : ["Zechariah 3:1-10", "Mark 1:1-8"];
      assert(lessons.length === citations.length, "every lesson has a translation slot");
      lessons.forEach(([, slot], index) => {
        const citation = citations[index];
        const verses = resolveCitation(citation, kjvPack).verses.map(v => v.verse + " " + v.text);
        assert(plain(kjv.readings[slot]) === [citation, ...verses].join(" "), `${service} ${slot} must deliver all of ${citation}`);
      });
      assert(full.includes(`data-service="${service}"`) && full.includes("Rite II"), "Traditional office identifies the service");
      assert(full.includes("In the wilderness prepare the way") && full.includes("Isaiah 40:3")
        && full.includes("Most merciful God") && full.includes("The Apostles’ Creed")
        && full.includes("Let us bless the Lord.") && full.includes("Romans 15:13"), "complete Rite II office");
      const sections = [...full.matchAll(/class="passage" id="([^"]+)"/g)].map(match => match[1]);
      const links = [...full.matchAll(/<a href="#([^"]+)"[^>]*>/g)].map(match => match[1])
        .filter(key => key !== "readings" && key !== "top");
      assert(sections.length === (service === "morning" ? 14 : 13) && links.join() === sections.join()
        && new Set(sections).size === sections.length, "Traditional overview matches reading order");
      assert(full.includes(service === "morning" ? "Jubilate" : "O Gracious Light")
        && full.includes(service === "morning" ? "Psalm 119 ·" : "Psalm 49 ·"), "appointed invitatory and Psalter");
      assert(full.includes(service === "morning" ? "2 Peter 2:1-10a" : "Zechariah 3:1-10")
        && full.includes("Mark 1:1-8") === (service === "evening"), "Year One reserves the Gospel for Evening");
      assert(!full.includes(service === "morning" ? "Zechariah 3:1-10" : "2 Peter 2:1-10a"), "one office only");
    }
    const christmasEve = await read("2026-12-24.html");
    assert(christmasEve.includes('<span class="feast">Christmas Eve</span>'), "Kindle labels Christmas Eve");
    assert(christmasEve.includes('href="#evening"') && christmasEve.includes("89:1-29"), "Simple includes Christmas Eve Psalms");
    assert(!(await read("2026-12-21.morning.html")).includes("John 14:1-7")
      && (await read("2026-12-21.evening.html")).includes("John 14:1-7"), "St. Thomas evening Gospel stays in Evening");
    assert(!(await read("2027-03-28.html")).includes("page 285"), "Easter prayer omits the Vigil direction");
    const todayScript = await read("today.min.js");
    for (const html of [entry, day, await read("2026-12-16.evening.html")]) {
      assert(html.includes(`data-build="${APP_VERSION}"`) && html.includes(appVersionLabel())
        && html.includes(`src="today.min.js?v=${APP_VERSION}"`) && html.includes(`href="reader.min.css?v=${APP_VERSION}"`),
        "calendar, dated settings and their assets use one release");
    }
    assert(kjv.build === APP_VERSION, "one release for KJV and daily markup");
    const requests = [];
    const reader = { getAttribute: key => entry.match(new RegExp(key + '="([^"]+)"'))[1] };
    const status = {};
    let response = { status: 200, responseText: day };
    let midnight;
    const window = { scrollTo() {}, setTimeout(fn, delay) {
      if (delay === 60000) midnight = fn;
    }, clearTimeout() {}, XMLHttpRequest: class {
      open(method, file) { requests.push([method, file]); }
      send() {
        Object.assign(this, { readyState: 4 }, response);
        this.onreadystatechange();
      }
    } };
    const clock = new Date(2026, 11, 16, 23, 59);
    let destination;
    const browser = {
      window, XMLHttpRequest: window.XMLHttpRequest,
      Date: class extends Date { constructor(...args) { super(...(args.length ? args : [clock.getTime()])); } },
      document: { documentElement: reader, getElementById: id => id === "reader" ? reader : id === "today" ? status : null },
      location: { search: "?calendar=&staging-shell=123", replace: target => { destination = target; } },
    };
    runInNewContext(todayScript, browser);
    assert(requests.length === 0 && !destination, "calendar stays open across a staging worker update");
    browser.location.search = "";
    runInNewContext(todayScript, { ...browser, document: { ...browser.document,
      documentElement: { getAttribute: () => "previous" } } });
    assert(!requests.length && status.innerHTML.includes("Refresh reader"), "a mismatched script does not enhance the page");
    runInNewContext(todayScript, browser);
    assert(requests.length === 1 && requests[0].join(" ") === `GET 2026-12-16.html?v=${APP_VERSION}`, "only today is fetched");
    assert(reader.innerHTML.includes("Stir up your power"), "today displays without following a link");
    window.onfocus();
    assert(!destination, "same-day focus keeps the current reading");
    window.localStorage = { getItem: key => key === "simple-liturgy.prayer-format" ? "full" : null };
    for (const [hour, service] of [[13, "morning"], [14, "evening"]]) {
      clock.setHours(hour);
      const file = `2026-12-16.${service}.html`;
      response = { status: 200, responseText: await read(file) };
      const before = requests.length;
      runInNewContext(todayScript, browser);
      assert(requests.length === before + 1 && requests.at(-1)[1] === file + "?v=" + APP_VERSION
        && reader.innerHTML.includes(`data-service="${service}"`), "bookmark opens only the scheduled Traditional office");
    }
    for (const format of ["simple", "full"]) {
      for (const [hour, expected] of [[3, "compline"], [4, "morning"], [9, "morning"], [10, "noonday"],
        [13, "noonday"], [14, "evening"], [20, "evening"], [21, "compline"]]) {
        window.localStorage = { getItem: key => ({
          "simple-liturgy.prayer-format": format, "simple-liturgy.compline-enabled": "true",
          "simple-liturgy.noonday-enabled": "true",
        })[key] };
        clock.setHours(hour);
        const service = format === "simple" && ["morning", "evening"].includes(expected) ? "" : "." + expected;
        const file = `2026-12-16${service}.html`;
        response = { status: 200, responseText: await read(file) };
        reader.innerHTML = entry;
        const before = requests.length;
        runInNewContext(todayScript, browser);
        assert(requests.length === before + 1 && requests.at(-1)[1] === file + "?v=" + APP_VERSION
          && reader.innerHTML === response.responseText.split("<body>")[1].split("</body>")[0], `${format} opens only ${expected} at ${hour}`);
      }
    }
    clock.setHours(14);
    reader.innerHTML = entry;
    response = { status: 200, responseText: await read("2026-12-16.morning.html") };
    runInNewContext(todayScript, browser);
    assert(reader.innerHTML === entry && status.innerHTML.includes("2026-12-16.evening.html"), "a wrong office leaves the dated fallback available");
    delete window.localStorage;
    clock.setHours(23);
    clock.setMinutes(60);
    midnight();
    assert(destination === "./", "an uninterrupted bookmark refreshes at midnight");
    destination = null;
    window.onpageshow();
    assert(destination === "./", "returning tomorrow refreshes the date");
    clock.setMinutes(1);
    for (response of [{ status: 503, responseText: day }, { status: 200, responseText: indexHtml },
      { status: 200, responseText: (await read("2026-12-17.html")).replace('id="opening"', 'id="missing"') },
      { status: 200, responseText: (await read("2026-12-17.html")).replace(`data-build="${APP_VERSION}"`, 'data-build="other"') },
      { status: 200, responseText: await read("2026-12-18.html") }]) {
      reader.innerHTML = entry;
      status.innerHTML = "";
      runInNewContext(todayScript, browser);
      assert(reader.innerHTML === entry && status.innerHTML.includes('href="2026-12-17.html"'),
        "a failed or stale download preserves the calendar and direct link");
    }
    delete window.XMLHttpRequest;
    runInNewContext(todayScript, browser);
    assert(destination === "2026-12-17.html", "browsers without XHR open the dated page directly");
    for (const text of ["December 16, 2026", "Stir up your power", "119:49-72", "49, [53]", "Isaiah 9:8-17",
      "2 Peter 2:1-10a", "Mark 1:1-8", "The beginning of the Good News", "Our Father in heaven", "Glory to the Father"]) {
      assert(day.includes(text), `Kindle is missing ${text}`);
    }
    assert((await read("2026-12-25.html")).includes("Christmas Day"), "feast name");
    assert(!/<iframe|<link[^>]+manifest/i.test(day), "day stays independent of the app");
    const icons = [...day.matchAll(/<img class="icon" src="([^"]+)"/g)];
    assert(icons.length === 1 && icons[0][1] === "lit-21-advent.png", "one seasonal icon for the Advent overview");
    const icon = await readFile(join(output, icons[0][1]));
    assert(icon.toString("ascii", 1, 4) === "PNG" && icon.length < 12 * 1024, "small, standalone PNG");
    const style = await read("reader.min.css");
    const webRed = (await readText("design-tokens.css")).match(/--color-bwr-red:\s*(#[a-f0-9]+)/i)?.[1];
    assert(webRed && style.match(/--red:\s*(#[a-f0-9]{6})/i)?.[1] === webRed, "Kindle shares the light web red");
    const darkRed = style.match(/--dark-red:\s*#([a-f0-9]{6})/i)?.[1];
    assert(darkRed && style.includes("var(--dark-red)"), "Kindle has a dark mode accent");
    const [r, g, b] = darkRed.match(/../g).map(hex => parseInt(hex, 16));
    assert(.2126 * r + .7152 * g + .0722 * b >= 128, "dark mode accent stays light after grayscale conversion");
    assert(/@media \(color\),\s*\(min-monochrome:\s*4\)/.test(style) && !style.includes("@import"),
      "the Kindle palette keeps a solid ink fallback without another stylesheet");
    const sample = entry + day + todayScript + style;
    const stagingId = stagingBuildId("a".repeat(40));
    const stagedSample = sample.replaceAll(appVersionLabel(), `Version ${stagingId} · Staging`)
      .replaceAll(APP_VERSION, stagingId);
    for (const [channel, content] of [["production", sample], ["staging", stagedSample]]) {
      const bytes = Buffer.byteLength(content) + icon.length;
      console.log(`Kindle ${channel} sample size: ${bytes} bytes`);
      assert(bytes < 48 * 1024, `the ${channel} Simple bookmark stays below 48 KiB including its script, style and icon`);
    }
    assert(day.includes('class="weekday">Wed</span>') && day.includes('class="feast">Advent</span>')
      && day.includes('id="office"></span><span class="occasion"> · W3 Y1</span>'), "Kindle shows season and compact week/year");
    assert((await read("2026-12-16.noonday.html")).includes('id="office"> · Noonday</span><span class="occasion"> · W3 Y1</span>'),
      "Kindle keeps the office and week/year together without JavaScript");
    assert(day.match(/<script/g).length === 1, "dated pages use the same light reader");
    assert(!/<script/i.test(await read("2028.html")), "year calendar still needs no script");
    const order = ["opening", "morning", "evening", "first", "second", "gospel", "closing", "gloria"];
    const sections = [...day.matchAll(/class="passage" id="([^"]+)"/g)].map(match => match[1]);
    assert(sections.join() === order.join(), "page turns cover prayer through Gloria in reading order");
    assert(day.match(/class="back" href="#readings"/g)?.length === order.length,
      "every section has a way back without scripting");
    for (const section of sections) {
      assert(day.includes(`href="#${section}"`), `no overview link to ${section}`);
    }
    for (const match of day.matchAll(/href="#([^"]+)"/g)) {
      assert(day.includes(`id="${match[1]}"`), `broken jump to ${match[1]}`);
    }
    for (const workflow of ["staging.yml", "publish-pages.yml"]) {
      assert((await readText(".github/workflows", workflow)).includes("npm run build:epub"), `EPUBs missing from ${workflow}`);
      assert((await readText(".github/workflows", workflow)).includes("node scripts/build-kindle.mjs"), `Kindle missing from ${workflow}`);
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

await checkAsync("Kindle uses the saved time zone for the date, office and midnight timer", async () => {
  const { kindleScript } = await import("./build-kindle.mjs");
  const script = await kindleScript();
  function open(instant, zone, timed = false) {
    let file, midnight;
    const reader = { getAttribute: name => ({ "data-build": APP_VERSION, "data-first": "2025", "data-last": "2037" })[name] };
    const values = { "simple-liturgy.kindle-zone": zone, "simple-liturgy.prayer-format": "full",
      "simple-liturgy.noonday-enabled": String(timed), "simple-liturgy.compline-enabled": String(timed) };
    runInNewContext(script, {
      Date: class extends Date { constructor(...args) { super(...(args.length ? args : [instant])); } },
      window: { localStorage: { getItem: key => values[key] }, setTimeout(fn, ms) { midnight = ms; } },
      document: { documentElement: reader, getElementById: id => id === "reader" ? reader : null },
      location: { search: "", replace: path => { file = path; } },
    });
    return { file, midnight };
  }
  const original = process.env.TZ;
  try {
    process.env.TZ = "UTC";
    for (const [instant, expected, hours] of [
      ["2026-12-24T14:00Z", "2026-12-24.morning", 16],
      ["2026-12-25T01:00Z", "2026-12-24.evening", 5],
      ["2026-07-01T18:00Z", "2026-07-01.morning", 11],
      ["2026-07-01T19:00Z", "2026-07-01.evening", 10],
      ["2026-03-08T06:00Z", "2026-03-08.morning", 23],
      ["2026-11-01T05:00Z", "2026-11-01.morning", 25],
    ]) {
      const { file, midnight } = open(instant, "6");
      assert(file === expected + ".html", instant + " opened " + file);
      assert(midnight === hours * 3600000, instant + " wrong Central midnight");
    }
    assert(open("2026-12-24T18:00Z", "6", true).file === "2026-12-24.noonday.html", "Central noon");
    assert(open("2026-12-25T03:00Z", "6", true).file === "2026-12-24.compline.html", "Central night");
    assert(open("2026-12-25T01:00Z", "invalid").file === "2026-12-25.morning.html", "invalid zone uses device");
    process.env.TZ = "America/Chicago";
    for (const zone of [null, "6"]) {
      assert(open("2026-12-24T20:00Z", zone).file === "2026-12-24.evening.html", "no double offset");
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

await checkAsync("Kindle follows Simple Prayer settings, citations and page order", async () => {
  const { kindleScript } = await import("./build-kindle.mjs");
  const script = await kindleScript();
  const buttons = Array.from({ length: 3 }, () => ({
    setAttribute(key, value) { this[key] = value; },
  }));
  const counter = { setAttribute() {} };
  const links = ["opening", "morning", "evening", "closing"].map(id => ({ hash: "#" + id, style: {} }));
  const controls = [...indexHtml.matchAll(/<input type="radio" name="(theme|reading-font|prayer-format|psalm-display|scripture-mode)" value="([^"]+)"( checked)?>/g)]
    .map(([, name, value, checked]) => ({ name, value, defaultChecked: Boolean(checked) }));
  const noonday = { name: "noonday" };
  const compline = { name: "compline" };
  controls.push(noonday, compline);
  const elements = {
    "other-office": {}, "preview-noonday": { style: {} },
    today: {}, office: {}, readings: { getAttribute: () => null, getElementsByTagName: () => links }, menu: { setAttribute() {} },
    "use-simple": {}, "preview-compline": { style: {} }, "preview-simple-evening": {},
    overview: { style: {}, offsetTop: 16, insertBefore(button) { this.resume = button; }, getAttribute: key => key === "data-next" ? "2026-12-17" : "2026-12-15" },
    "settings-page": { getElementsByTagName: () => controls }, "open-reader-button": {},
  };
  const blocks = links.map(link => {
    const id = link.hash.slice(1);
    const psalm = id === "morning" || id === "evening";
    const header = { innerHTML: id, style: {}, appendChild() {}, offsetHeight: 24 };
    header.firstChild = { parentNode: header, innerHTML: id };
    const block = {
      clientWidth: 500, scrollHeight: 550, offsetTop: 100,
      get scrollWidth() { return psalm && ["WEB", "KJV"].includes(this.innerHTML) ? 1016 : 500; },
      children: [], style: {}, getBoundingClientRect: () => ({ left: 0 }), innerHTML: "WEB",
      appendChild(node) { this.retry = node; },
      getElementsByTagName: () => [], getAttribute: () => psalm ? "web" : null,
    };
    elements[id] = { id, style: {}, offsetTop: 60, getElementsByTagName: tag => tag === "div" ? [block] : [header] };
    return block;
  });
  const saved = new Map([["daily-office-theme", "dark"]]);
  const styles = [];
  const children = [elements.readings];
  let alarm, officeResponse, deferred;
  const window = {
    innerHeight: 720, scrollTo() {}, JSON,
    visualViewport: { height: 680, scale: 1 },
    setTimeout(fn, delay) { alarm = { fn, delay }; return 1; },
    clearTimeout() { alarm = null; },
    localStorage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
  };
  const document = {
    documentElement: { getAttribute: () => APP_VERSION, style: { webkitColumnCount: "" }, clientWidth: 540 },
    body: {
      insertBefore(node) { children.unshift(node); },
      appendChild(node) { children.push(node); },
    },
    getElementsByTagName: tag => tag === "head" ? [{ appendChild(link) { styles.push(link); } }] : [{ getAttribute: () => "2026-12-16" }],
    getElementById: id => elements[id],
    createElement: tag => tag === "span" ? counter : {
      style: {}, offsetHeight: tag === "div" ? 56 : 40, getElementsByTagName: () => buttons,
    },
  };
  const clock = new Date(2026, 11, 16, 9);
  const requests = [];
  window.XMLHttpRequest = class {
    abort() {}
    open(method, file) {
      assert(file.endsWith("?v=" + APP_VERSION), "enhanced requests use the page build");
      requests.push(file.split("?")[0]);
    }
    send() {
      if (officeResponse === "pending") {
        deferred = () => this.send();
        return;
      }
      this.status = 200;
      this.readyState = 4;
      this.responseText = officeResponse || JSON.stringify({ build: APP_VERSION, date: "2026-12-16", readings: { evening: "KJV" } });
      this.onreadystatechange();
    }
  };
  runInNewContext(script, {
    document, window, location: { search: "" }, XMLHttpRequest: window.XMLHttpRequest,
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [clock.getTime()])); } },
  });
  window.onload();
  const [previous, overview, next] = buttons;
  const begin = () => overview["aria-label"];
  function checkHomeButton(height) {
    const home = elements.overview;
    const bottom = home.offsetTop + parseFloat(home.style.height) + children.findLast(node => node.id === "turns").offsetHeight;
    assert(bottom > height - 20 && bottom <= height, `${begin()} must fit the visible screen before scrolling`);
  }
  assert(begin() === "Begin Simple Prayer" && overview.innerHTML.includes('class="play"'), "play on today's outline");
  assert(previous["aria-label"] === "Previous day" && next["aria-label"] === "Next day", "outline arrows change dates");
  checkHomeButton(680);
  elements.overview.scrollHeight = 660;
  elements.overview.clientHeight = 540;
  window.visualViewport.height = 610;
  window.visualViewport.onresize();
  checkHomeButton(610);
  assert(elements.readings.className.includes("compact"), "tighten the list when space runs out");
  elements.overview.scrollHeight = elements.overview.clientHeight = 650;
  window.visualViewport.height = 800;
  window.onresize();
  checkHomeButton(720);
  assert(!elements.readings.className.includes("compact"), "restore normal spacing when there is room");
  function choose(value) {
    const input = controls.find(control => control.value === value);
    input.checked = true;
    input.onchange();
  }
  assert(document.documentElement.className === "dark by-time-of-day off serif" && links[2].style.display === "none",
    "restore the theme and default to serif, citations and the current Psalm appointment");
  assert(!styles.length, "opening the reader does not fetch the settings stylesheet");
  elements.menu.onclick();
  assert(styles.length === 1 && styles[0].href === "settings.min.css?v=" + APP_VERSION, "open the matching menu stylesheet on demand");
  choose("monospace");
  choose("together");
  assert(document.documentElement.className.includes("monospace") && saved.get("simple-liturgy.reading-font") === "monospace",
    "Kindle uses the web reading font preference");
  elements["preview-simple-evening"].onclick();
  assert(elements.office.innerHTML.includes("Evening") && !requests.length, "preview Evening from the same Simple document");
  elements.overview.resume.onclick();
  assert(elements.office.innerHTML.includes("Morning"), "resume the current appointment");
  assert(links[2].style.display === "" && saved.get("simple-liturgy.psalm-display") === "together",
    "Together in Settings restores both Psalm appointments");
  links[2].onclick();
  assert(elements.opening.className.includes("current"), "tapping a citation starts the opening prayer");
  const footer = children.find(node => node.id === "turns");
  assert(children.indexOf(footer) > children.indexOf(elements.readings), "page controls follow the reading");
  assert(elements.office.innerHTML.includes("Morning") && !/Morning|Evening/.test(footer.innerHTML + overview.innerHTML),
    "the service name stays on the overview only");
  assert(parseFloat(blocks[0].style.height) + blocks[0].offsetTop + footer.offsetHeight <= window.innerHeight,
    "page height reserves room for the whole footer");
  next.onclick();
  assert(elements.morning.className.includes("current") && !counter.innerHTML, "one page of Psalm citations");
  next.onclick();
  assert(elements.closing.className.includes("current"), "Psalms are a single stop");
  next.onclick();
  assert(document.body.className === "paged", "end returns to the overview");
  elements.menu.onclick();
  assert(document.body.className.includes("settings"), "the menu opens settings");
  choose("web");
  choose("by-time-of-day");
  elements["open-reader-button"].onclick();
  assert(saved.get("simple-liturgy.scripture") === "web" && links[2].style.display === "none",
    "save the same preference as the web reader and show the morning appointment");
  assert(!requests.length, "neither citations nor WEB need another download");
  links[0].onclick();
  next.onclick();
  assert(counter.innerHTML.includes("1/2") && blocks[1].scrollLeft === 0, "next reading starts at the beginning");
  const psalm = elements.morning;
  function gesture(duration, distance, onHold, target = psalm, vertical = 0) {
    const start = { clientX: 450, clientY: 180 };
    target.ontouchstart({ touches: [start], timeStamp: 100 });
    if (onHold) onHold();
    let prevented = false;
    target.ontouchend({
      touches: [], changedTouches: [{ clientX: start.clientX + distance, clientY: start.clientY + vertical }],
      timeStamp: 100 + duration, cancelable: true, preventDefault() { prevented = true; },
    });
    if (!prevented && target.onclick) target.onclick(start);
    return prevented;
  }
  assert(!gesture(150, -60, null, psalm, 120) && blocks[1].scrollLeft === 0, "vertical scrolling ignores a trailing click");
  assert(!gesture(900, 0) && blocks[1].scrollLeft === 0, "a long press cannot turn the page on release");
  assert(!gesture(900, -90) && blocks[1].scrollLeft === 0, "a hold and drag is not a swipe");
  const selection = {
    text: "", toString() { return this.text; }, removeAllRanges() { this.text = ""; },
    addRange(range) { this.text = range.text; },
  };
  window.getSelection = () => selection;
  psalm.contains = node => node === blocks[1];
  document.caretRangeFromPoint = () => ({
    startContainer: blocks[1],
    expand(unit) { this.text = unit === "word" ? "Remember" : ""; },
    getBoundingClientRect: () => ({ left: 410, right: 490, top: 170, bottom: 195 }),
  });
  assert(!gesture(900, 0) && selection.text === "Remember", "a hold selects a word when the browser only sends a click");
  document.onkeydown({ keyCode: 39, shiftKey: true });
  assert(selection.text === "Remember" && blocks[1].scrollLeft === 0, "arrow keys stay with the selection");
  selection.removeAllRanges();
  assert(!gesture(200, -90, () => { selection.text = "your word"; }) && blocks[1].scrollLeft === 0,
    "native text selection takes priority over a swipe");
  assert(!gesture(100, 0, () => selection.removeAllRanges()) && blocks[1].scrollLeft === 0,
    "dismissing a selection does not turn the page");
  assert(gesture(200, -90) && blocks[1].scrollLeft === 516, "a quick swipe advances once");
  selection.text = "your word";
  previous.onclick();
  assert(!selection.text, "the footer releases the previous page's selection");
  gesture(100, 0);
  assert(counter.innerHTML.includes("2/2") && blocks[1].scrollLeft === 516, "tap advances one page");
  next.onclick();
  assert(elements.closing.className.includes("current"), "cross the last page into the next reading");
  previous.onclick();
  assert(blocks[1].scrollLeft === 516 && counter.innerHTML.includes("2/2"), "back resumes the previous reading's last page");
  document.onkeydown({ keyCode: 37 });
  assert(blocks[1].scrollLeft === 0, "arrow key returns to the first page");
  assert(alarm.delay === 3 * 3600000, "a dated Simple page schedules noon");
  clock.setHours(12);
  alarm.fn();
  assert(elements.morning.className.includes("current"), "noon preserves the focused text");
  overview.onclick();
  assert(document.body.className === "paged" && elements.office.innerHTML.includes("Evening"),
    "return to the overview applies the new appointment");
  elements.menu.onclick();
  choose("kjv");
  officeResponse = "pending";
  elements["open-reader-button"].onclick();
  links[1].onclick();
  next.onclick();
  assert(blocks[2].innerHTML.includes("Loading Scripture"), "keep the citation while loading");
  next.onclick();
  officeResponse = "malformed";
  deferred();
  assert(elements.closing.className.includes("current"), "a delayed response cannot move the current section");
  previous.onclick();
  officeResponse = JSON.stringify({ build: "other", date: "2026-12-16", readings: { evening: "stale" } });
  blocks[2].retry.onclick({});
  assert(blocks[2].innerHTML.includes("Refresh reader") && blocks[2].innerHTML.includes("#evening")
    && !blocks[2].innerHTML.includes("stale"), "a new release offers a direct link to the same passage");
  overview.onclick();
  elements.menu.onclick();
  officeResponse = "malformed";
  elements["open-reader-button"].onclick();
  links[1].onclick();
  next.onclick();
  for (const response of [{ date: "2026-12-15", readings: { evening: "stale" } }, { date: "2026-12-16", readings: {} }, null]) {
    assert(blocks[2].innerHTML.includes("evening") && blocks[2].innerHTML.includes("Couldn’t load Scripture")
      && blocks[2].retry, "invalid JSON, wrong date and absent slot preserve citation and retry");
    officeResponse = response ? JSON.stringify({ build: APP_VERSION, ...response }) : "pending";
    blocks[2].retry.onclick({});
    if (!response) {
      next.onclick();
      previous.onclick();
      officeResponse = null;
      deferred();
      assert(counter.innerHTML.includes("2/2"), "reverse entry waits for the last page of a delayed Psalm");
    }
  }
  assert(requests.length === 6 && requests.every(file => file === "2026-12-16.kjv.json") && elements.evening.className.includes("current")
    && blocks[2].innerHTML === "KJV", "KJV is scoped to the date and follows the new office at noon");
  window.innerHeight = 180;
  window.onresize();
  assert(elements.evening.className.includes("continuous"), "short viewports keep the reading scrollable");
  overview.onclick();
  elements.menu.onclick();
  choose("full");
  elements["open-reader-button"].onclick();
  assert(saved.get("simple-liturgy.prayer-format") === "full" && requests.at(-1) === "2026-12-16.morning.html",
    "switching to Traditional saves the format and opens Morning Prayer at noon");
  assert(elements.today.innerHTML.includes("2026-12-16.html#readings"), "a failed switch offers Simple Prayer");
  elements["use-simple"].onclick();
  assert(document.body.className === "paged" && controls.find(input => input.value === "simple").checked,
    "the Simple fallback reopens the existing calendar overview without a reload");

  clock.setHours(13, 59);
  window.innerHeight = 720;
  delete window.visualViewport;
  elements.menu.onclick();
  choose("full");
  elements.confession = { ...elements.closing, id: "confession" };
  const officePage = (service, date = "2026-12-16") => `<html data-build="${APP_VERSION}"><body>
    <time datetime="${date}"></time><div id="today"></div><div id="overview"><span id="office"></span>
    <button id="menu"></button><div id="readings" data-service="${service}"><a href="#opening">Begin</a></div></div>
    <div class="passage" id="opening"></div><div id="settings-page"><button id="open-reader-button"></button></div></body></html>`;
  officeResponse = officePage("morning");
  const shortcuts = [links[0], { hash: "#confession", style: {} }];
  elements.readings.getElementsByTagName = () => shortcuts;
  elements["open-reader-button"].onclick();
  assert(document.body.className === "paged" && begin() === "Begin Morning Prayer",
    "a successful switch closes settings and offers Morning Prayer");
  checkHomeButton(720);
  shortcuts[1].onclick();
  assert(elements.confession.className.includes("current"), "a numbered link opens its own section");
  overview.onclick();
  overview.onclick();
  assert(elements.opening.className.includes("current"), "Begin starts at the opening sentence");
  overview.onclick();
  assert(alarm.delay === 60000, "the overview schedules a single update at 2 pm");
  clock.setHours(14, 0);
  officeResponse = officePage("evening");
  alarm.fn();
  assert(requests.at(-1) === "2026-12-16.evening.html" && begin() === "Begin Evening Prayer",
    "the open overview switches to Evening Prayer without needing to refocus");
  const beforeSwipe = requests.length;
  assert(!gesture(100, -90, null, elements.overview, 150) && !gesture(600, 90, null, elements.overview)
    && requests.length === beforeSwipe, "vertical scrolling and holds leave the day alone");
  elements.overview.offsetTop += 40;
  assert(gesture(150, -90, null, elements.overview) && requests.at(-1) === "2026-12-17.evening.html",
    "swiping left on the overview requests the next day in the same office");
  assert(elements.today.innerHTML.includes("Unable to load") && document.body.innerHTML.includes('datetime="2026-12-16"'),
    "a wrong-date response leaves the original day available");
  checkHomeButton(720);
  officeResponse = officePage("evening", "2026-12-15");
  assert(gesture(150, 90, null, elements.overview) && document.body.innerHTML.includes('datetime="2026-12-15"')
    && requests.slice(-2).join() === "2026-12-15.evening.html,2026-12-15.kjv.json",
    "swiping right displays the previous office and requests its own translation");
  assert(overview.innerHTML === "Today", "previous date offers Today");
  const beforeFocus = requests.length;
  shortcuts[1].onclick();
  assert(overview.innerHTML.includes('class="contents"') && elements.confession.className.includes("current"),
    "tap a section on another date to focus it");
  overview.onclick();
  assert(overview.innerHTML === "Today" && requests.length === beforeFocus, "return to that date's outline locally");
  officeResponse = officePage("evening");
  overview.onclick();
  assert(begin() === "Begin Evening Prayer" && requests.at(-2) === "2026-12-16.evening.html", "Today opens the scheduled office");
  officeResponse = officePage("evening", "2026-12-17");
  next.onclick();
  assert(overview.innerHTML === "Today" && requests.at(-2) === "2026-12-17.evening.html", "next arrow opens tomorrow");
  officeResponse = officePage("evening");
  overview.onclick();
  assert(begin() === "Begin Evening Prayer", "Today returns from a future date");
  officeResponse = officePage("evening", "2026-12-15");
  previous.onclick();
  assert(overview.innerHTML === "Today" && requests.at(-2) === "2026-12-15.evening.html", "previous arrow follows the dated link");
  elements.menu.onclick();
  officeResponse = "pending";
  elements["preview-compline"].onclick();
  elements["open-reader-button"].onclick();
  officeResponse = officePage("compline", "2026-12-15");
  deferred();
  assert(begin() === "Today" && document.body.innerHTML.includes('data-service="evening"'), "leaving settings cancels a pending preview");
  elements.menu.onclick();
  elements["preview-compline"].onclick();
  assert(begin() === "Today" && document.body.innerHTML.includes('data-service="compline"') && alarm.delay === 7 * 3600000,
    "preview Compline until the next period");
  clock.setHours(21);
  officeResponse = officePage("evening", "2026-12-15");
  alarm.fn();
  assert(begin() === "Today" && document.body.innerHTML.includes('data-service="evening"') && !saved.has("simple-liturgy.compline-enabled"),
    "return from preview without enabling Compline");

  function setTimed(control, enabled) {
    control.checked = enabled;
    control.onchange();
    assert(saved.get("simple-liturgy." + control.name + "-enabled") === String(enabled),
      "persist " + control.name);
  }
  function switchTo(service) {
    officeResponse = officePage(service, "2026-12-15");
    elements["open-reader-button"].onclick();
    assert(document.body.innerHTML.includes(`data-service="${service}"`), "open " + service);
    assert(controls.find(input => input.value === "full").checked, "keep Traditional selected");
  }
  elements.menu.onclick();
  setTimed(compline, true);
  switchTo("compline");
  elements.menu.onclick();
  setTimed(compline, false);
  switchTo("evening");
  clock.setHours(13, 59);
  elements.menu.onclick();
  setTimed(noonday, true);
  switchTo("noonday");
  elements.menu.onclick();
  assert(elements["preview-noonday"].style.display === "none" && alarm.delay === 60000, "hide scheduled preview");
  clock.setHours(14, 0);
  alarm.fn();
  assert(elements["preview-noonday"].style.display === "", "restore preview while settings stay open");
  setTimed(noonday, false);
  switchTo("evening");
  officeResponse = officePage("morning", "2026-12-15");
  elements["other-office"].onclick();
  elements.menu.onclick();
  choose("light");
  switchTo("morning");
  assert(requests.filter(file => file.endsWith(".html")).at(-1) === "2026-12-15.morning.html", "theme change keeps the manual tab");
});

await checkAsync("icon catalog files exist", async () => {
  const absent = [];
  for (const path of ALL_ICON_ASSET_PATHS) {
    if (!await exists(path.slice(2))) absent.push(path);
  }
  const manifestCsv = await readText("assets/liturgical-icons/manifest.csv");
  for (const line of manifestCsv.trim().split("\n").slice(1)) {
    const [collection, , , filename] = line.split(",");
    if (!filename) continue;
    const path = `assets/liturgical-icons/${collection}/${filename}`;
    if (!await exists(path)) absent.push(`./${path}`);
  }
  assert(absent.length === 0, `missing icons: ${absent.join(", ")}`);
});

await checkAsync("header icons recolor red without the shared SVG filter", async () => {
  assert(liturgicalPixelIsRed(208, 0, 0), "a red pixel stays red");
  assert(liturgicalPixelIsRed(255, 0, 0), "pure red stays red");
  assert(!liturgicalPixelIsRed(0, 0, 0), "black stays ink");
  assert(!liturgicalPixelIsRed(255, 255, 255), "white stays ink");
  assert(!liturgicalPixelIsRed(128, 128, 128), "gray stays ink");
  assert(!liturgicalPixelIsRed(180, 170, 170), "a slightly warm gray stays ink");
  assert(liturgicalPixelIsRed(200, 40, 40), "a dull red stays red");
  const css = await readText("app.css");
  const painter = await readText("pixel-art.js");
  assert(!indexHtml.includes("reader-art-palette"), "the shared SVG filter is gone");
  assert(!css.includes('filter: url("#reader-art-palette")'), "header icons must not use the SVG filter");
  assert(painter.includes("drawRecoloredIcon"), "header icons are drawn from the embedded png");
});

await checkAsync("reading pack, index, and collects can load today", async () => {
  const packText = await readText("firmware/circuitpython/readings.active.jsonl");
  const bundle = parseBundle(packText);
  const collects = parseCollects(await readText("data/collects/collects.json"));
  const indexBytes = await readFile(repoPath("firmware/circuitpython/readings.active.idx"));
  const entries = parseReadingIndex(indexBytes);
  const today = localIsoDate();
  const dates = [addDays(today, -1), today, addDays(today, 1), "2026-12-25", "2026-04-05"];

  assert(bundle.header.schema_version === 1, "reading pack schema");
  assert(bundle.dates.size > 0 && bundle.readings.size > 0, "reading pack is empty");
  assert(entries.length === bundle.dates.size, `index has ${entries.length} dates, pack has ${bundle.dates.size}`);

  const packBytes = new Uint8Array(await readFile(repoPath("firmware/circuitpython/readings.active.jsonl")));
  for (const iso of dates) {
    const day = bundle.dates.get(iso);
    assert(day, `pack is missing ${iso}`);
    const prayer = resolvePrayer(collects, day);
    assert(prayer?.text, `collect missing for ${iso} (${day.label})`);
    const view = model(bundle, stateForDate(today, iso), today, collects);
    assert(!view.error, `${iso}: ${view.error}`);
    assert(view.values?.OT && view.values?.NT && view.values?.GS, `${iso} is missing lesson citations`);
    const html = screenHtml(view);
    assert(typeof html === "string" && html.length > 40, `${iso} rendered an empty reader`);
    const entry = entries.find(item => item.date === iso);
    assert(entry, `reading index is missing ${iso}`);
    const indexedDay = recordAt(packBytes, entry.dateOffset);
    const indexedReading = recordAt(packBytes, entry.readingOffset);
    assert(indexedDay.date === iso, `index date mismatch for ${iso}`);
    assert(indexedReading.key === day.key, `index reading key mismatch for ${iso}`);
  }

  const feasts = upcomingFeastDays(bundle, today);
  assert(Array.isArray(feasts) && feasts.length > 0, "upcoming feast list is empty");
});

await checkAsync("reader header pairs the feast or season with the office and compact lectionary week", async () => {
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await readText("data/collects/collects.json"));
  for (const [date, banner, meta] of [
    ["2026-12-19", "Advent", "W3 Y1"],
    ["2026-12-21", "St. Thomas", "W4 Y1"],
    ["2026-11-25", "After Pentecost", "W29 Y2"],
    ["2026-03-29", "Palm Sunday", "Y2"],
    ["2026-03-31", "Holy Week", "Y2"],
  ]) {
    const view = model(bundle, stateForDate(date, date), date, collects);
    const html = screenHtml(view, { psalmOffice: "evening" });
    assert(html.includes(`>${banner}</span>`), `reader banner for ${date}`);
    if (date === "2026-12-19") assert(html.includes("Evening. Advent, Week 3, Year One"), "expand week and year for screen readers");
    assert(html.includes('class="service-label">Evening</span>') && html.includes(`· </span>${meta}</span>`),
      `reader office and week/year for ${date}`);
  }
});

await checkAsync("Christmas Eve appears in the calendar and reader without replacing Advent IV", async () => {
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await readText("data/collects/collects.json"));
  const feasts = upcomingFeastDays(bundle, "2026-12-23");
  for (const date of ["2026-12-24", "2028-12-24"]) {
    assert(feasts.find(day => day.date === date)?.title === "Christmas Eve", `calendar label for ${date}`);
    const view = model(bundle, stateForDate("2026-12-23", date), "2026-12-23", collects);
    assert(screenHtml(view).includes('class="feast-banner">Christmas Eve</span>'), `reader label for ${date}`);
    assert(liturgicalColor(view) === "gold", "Christmas Eve keeps its accent");
    if (date === "2028-12-24") assert(view.prayer.title === "Fourth Sunday of Advent", "retain the Advent IV collect");
  }
  assert(feasts.find(day => day.date === "2026-12-25")?.title === "Christmas Day", "Christmas Day stays distinct");
});

await checkAsync("traditional Daily Office composes for today", async () => {
  const today = localIsoDate();
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await readText("data/collects/collects.json"));
  const riteTwo = JSON.parse(await readText("data/daily-office/rite-two.json"));
  const psalter = JSON.parse(await readText("data/daily-office/psalter.json"));
  const appointments = JSON.parse(await readText("dor-engine/office-appointments.json"));
  const index = JSON.parse(await readText("dor-engine/daily-office-content.index.json"));

  assert(riteTwo.schema_version === "bcp1979-rite-two-daily-office-v1", "rite-two schema");
  assert(psalter.schema_version === "bcp1979-psalter-v1" && psalter.psalms.length === 150, "psalter schema");
  assert(appointments.schema_version === "office-appointments-v1", "appointments schema");
  assert(index.schema_version === "daily-office-content-index-v1", "full-office index schema");
  assert(appointments.contexts[today], `appointments missing ${today}`);
  assert(index.contexts[today], `full-office index missing ${today}`);

  for (const service of ["morning", "evening"]) {
    const document = composeDailyOffice({
      service,
      date: today,
      day: bundle.dates.get(today),
      collect: resolvePrayer(collects, bundle.dates.get(today)),
      riteTwo,
      psalter,
      appointments,
    });
    assert(document.schemaVersion === "office-document-v1", `${service} document schema`);
    assert(document.sections.length >= 8, `${service} office is missing sections`);
    const view = model(bundle, { offset: 0, focus: document.sections[0].key, focusPage: 0 }, today, collects, {
      service,
      officeDocument: document,
    });
    assert(!view.error, `${service}: ${view.error}`);
    assert(screenHtml(view).length > 40, `${service} rendered empty`);
  }
});

check("timed-office schedule helpers stay coherent", () => {
  const morning = new Date("2026-09-08T07:00:00");
  const noon = new Date("2026-09-08T12:00:00");
  const evening = new Date("2026-09-08T19:00:00");
  const night = new Date("2026-09-08T22:00:00");
  assert(officePeriodAt(morning) === "morning", "07:00 is morning");
  assert(officePeriodAt(noon) === "midday", "12:00 is midday");
  assert(officePeriodAt(evening) === "evening", "19:00 is evening");
  assert(officePeriodAt(night) === "night", "22:00 is night");
  assert(scheduledServiceAt(morning, { format: "simple", noondayEnabled: false, complineEnabled: false }) === "daily");
  assert(scheduledServiceAt(noon, { format: "simple", noondayEnabled: true, complineEnabled: false }) === "noonday");
  assert(scheduledServiceAt(night, { format: "simple", noondayEnabled: false, complineEnabled: true }) === "compline");
  assert(scheduledServiceAt(morning, { format: "full", noondayEnabled: false, complineEnabled: false }) === "morning");
  assert(scheduledServiceAt(evening, { format: "full", noondayEnabled: false, complineEnabled: false }) === "evening");
});

await checkAsync("reader accents follow the displayed office date and its feast", async () => {
  const css = await readText("app.css");
  assert(/\.feast-about-link\s*\{[^}]*\bcolor:\s*var\(--reader-accent\)/.test(css), "Wikipedia link follows the reader accent");
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const today = "2026-12-17";
  for (const [date, expected] of [
    ["2026-12-17", "violet"], ["2026-12-21", "red"], ["2026-12-25", "gold"],
    ["2026-12-26", "red"], ["2027-01-06", "gold"], ["2027-01-12", "green"],
    ["2027-02-10", "violet"], ["2027-03-21", "red"], ["2027-03-25", "gold"],
    ["2027-03-28", "gold"], ["2027-05-16", "red"], ["2027-05-23", "gold"],
    ["2027-06-03", "green"], ["2026-07-04", "green"],
  ]) {
    const view = model(bundle, stateForDate(today, date), today);
    assert(view.date === date && liturgicalColor(view) === expected, `${date} (${view.label}, ${view.feast}) should be ${expected}`);
  }
});

await checkAsync("Simple Prayer skips unassigned readings in contents and both page directions", async () => {
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const easter = model(bundle, { offset: 0, focus: null }, "2027-03-28");
  assert(easter.values.NT === "-" && !screenHtml(easter).includes('data-reading="NT"'), "no empty Epistle on Easter Day");
  const gospel = handle({ offset: 0, focus: "OT" }, "NEXT_READING", easter);
  assert(gospel.focus === "GS", "advance to the Gospel");
  assert(handle(gospel, "PREV_READING", easter).focus === "OT", "go back to Exodus");
});

check("back into an unmeasured canticle uses its last fitted page", () => {
  const before = ["whole canticle"];
  const fitted = ["first half", "second half"];
  assert(remapFocusPageAfterLayout(0, before, fitted, null, true) === 1, "back to second half");
  assert(remapFocusPageAfterLayout(0, before, fitted) === 0, "forward to first half");
});

check("reader navigation helpers still map gestures", () => {
  const order = { focusOrder: ["first", "last"], focusPageCounts: { first: 3 } };
  const previous = handle({ focus: "last", focusPage: 0 }, "PREV_READING", order);
  assert(previous.focus === "first" && previous.focusPage === 2, "reverse entry starts at the last page");
  assert(!handle({ focus: "first", focusPage: 0 }, "PREV_READING", order).focus, "back from first exits");
  assert(!handle({ focus: "last", focusPage: 0 }, "NEXT_READING", order).focus, "forward from last exits");
  assert(swipeEvent(200, 80) === "NEXT_DAY", "swipe left should advance");
  assert(swipeEvent(80, 200) === "PREV_DAY", "swipe right should go back");
  assert(keyboardEvent(null, "ArrowRight") === "NEXT_DAY", "right arrow");
  assert(keyboardEvent("PS", "ArrowUp") === "OVERVIEW" && keyboardEvent("PS", "Escape") === "OVERVIEW", "keyboard returns to contents");
  const next = handle({ offset: 0, focus: null, focusPage: 0 }, "NEXT_DAY");
  assert(next.offset === 1, "NEXT_DAY should increment the date offset");
  assert(dateWithOffset("2026-09-08", 1) === "2026-09-09", "date offset");
});

check("Simple Liturgy focus order includes The Lord's Prayer", () => {
  assert(
    DAILY_FOCUS_ORDER.join(",") === "PRAYER,PS,OT,NT,GS,LORDS_PRAYER,GLORIA",
    `focus order is ${DAILY_FOCUS_ORDER.join(",")}`,
  );
  const afterGospel = handle({ offset: 0, focus: "GS", focusPage: 0 }, "NEXT_READING");
  assert(afterGospel.focus === "LORDS_PRAYER", "next after Gospel must open The Lord's Prayer");
  const afterPrayer = handle({ offset: 0, focus: "LORDS_PRAYER", focusPage: 0 }, "NEXT_READING");
  assert(afterPrayer.focus === "GLORIA", "next after The Lord's Prayer must open Gloria");
  const previousFromGloria = handle({ offset: 0, focus: "GLORIA", focusPage: 0 }, "PREV_READING");
  assert(previousFromGloria.focus === "LORDS_PRAYER", "previous from Gloria must open The Lord's Prayer");
  const opened = handle({ offset: 0, focus: null, focusPage: 0 }, "LORDS_PRAYER");
  assert(opened.focus === "PRAYER", "overview Lord's Prayer must start focus at the beginning");
  assert(opened.focusPage === 0, "overview Lord's Prayer must start on the first page");
  const gloria = handle({ offset: 0, focus: null, focusPage: 0 }, "GLORIA");
  assert(gloria.focus === "PRAYER", "overview Gloria must start focus at the beginning");
  assert(gloria.focusPage === 0, "overview Gloria must start on the first page");
  const opening = handle({ offset: 0, focus: null, focusPage: 0 }, "PRAYER");
  assert(opening.focus === "PRAYER", "overview Opening Prayer must start focus at the beginning");
  const afterOverview = handle({ offset: 0, focus: "LORDS_PRAYER", focusPage: 0 }, "OVERVIEW");
  assert(afterOverview.focus === null, "overview must clear Lord's Prayer focus");
  const afterDate = handle({ offset: 0, focus: "LORDS_PRAYER", focusPage: 0 }, "NEXT_DAY");
  assert(afterDate.focus === null, "date change must clear Lord's Prayer focus");
});

check("The Lord's Prayer heading uses a curly apostrophe", () => {
  assert(LORDS_PRAYER_HEADING === "The Lord\u2019s Prayer", "heading must be The Lord’s Prayer");
  assert(LORDS_PRAYER_HEADING.includes("\u2019"), "heading must use U+2019");
  assert(!LORDS_PRAYER_HEADING.includes("'"), "heading must not use a straight apostrophe");
});

await checkAsync("Simple Liturgy Lord's Prayer text, lineation, and Amen", async () => {
  const contemporary = "Our Father in heaven, hallowed be your Name, your kingdom come, your will be done, on earth as in heaven. Give us today our daily bread. Forgive us our sins as we forgive those who sin against us. Save us from the time of trial, and deliver us from evil. For the kingdom, the power, and the glory are yours, now and for ever. Amen.";
  const riteTwo = await readText("data/daily-office/rite-two.json");
  assert(riteTwo.includes(contemporary), "Rite II contemporary Lord's Prayer must still be present for comparison");
  assert(LORDS_PRAYER_TEXT.replaceAll("\n", " ") === contemporary, "Simple Liturgy wording must match Rite II contemporary once newlines are ignored");
  assert(!/who art|trespasses|temptation|this day/.test(LORDS_PRAYER_TEXT), "must not use traditional substitutions");
  const html = prayerLineationHtml(LORDS_PRAYER_TEXT);
  assert(html.includes("Our Father in heaven,<br> hallowed be your Name,"), "phrase breaks must be <br> after escaping");
  assert(html.includes("now and for ever.<span class=\"prayer-amen\">Amen.</span>"), "final Amen must be a block span");
  assert(!html.includes("now and for ever. Amen."), "Amen must be peeled off the last doxology line");
});

await checkAsync("Simple Liturgy Lord's Prayer renders in focus and overview", async () => {
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await readText("data/collects/collects.json"));
  const today = localIsoDate();
  const overview = screenHtml(model(bundle, { offset: 0, focus: null, focusPage: 0 }, today, collects));
  assert(overview.includes('data-event="FOCUS"'), "overview markers must start focus at the beginning");
  assert(!overview.includes('data-event="LORDS_PRAYER"'), "overview must not jump to The Lord's Prayer");
  assert(!overview.includes('data-event="GLORIA"'), "overview must not jump to Gloria");
  assert(!overview.includes('data-event="PRAYER"'), "overview must not jump to Opening Prayer");
  assert(overview.includes(LORDS_PRAYER_HEADING), "overview must use the shared heading");
  assert(!overview.includes("Our Father in heaven"), "overview must be label-only");
  const focus = screenHtml(model(bundle, { offset: 0, focus: "LORDS_PRAYER", focusPage: 0 }, today, collects));
  assert(focus.includes(`data-reading="LORDS_PRAYER"`), "focus must target LORDS_PRAYER");
  assert(focus.includes(LORDS_PRAYER_HEADING), "focus label must use the shared heading");
  assert(focus.includes("prayer-text lords-prayer-text"), "focus body must use prayer-text plus lords-prayer-text");
  assert(focus.includes('<span class="prayer-amen">Amen.</span>'), "focus must include the block Amen");
  const noonday = screenHtml(model(bundle, { offset: 0, focus: "NOONDAY_LORDS_PRAYER", focusPage: 0 }, today, collects, { service: "noonday" }));
  assert(noonday.includes(LORDS_PRAYER_HEADING), "Noonday must keep The Lord’s Prayer heading");
  assert(!noonday.includes("For the kingdom, the power, and the glory are yours"), "Noonday must keep the doxology-free wording");
});

await checkAsync("Traditional contents jump to each section, short offices start at the beginning", async () => {
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await readText("data/collects/collects.json"));
  const today = localIsoDate();
  const riteTwo = JSON.parse(await readText("data/daily-office/rite-two.json"));
  const psalter = JSON.parse(await readText("data/daily-office/psalter.json"));
  const appointments = JSON.parse(await readText("dor-engine/office-appointments.json"));
  const idle = { offset: 0, focus: null, focusPage: 0 };

  const simple = model(bundle, idle, today, collects);
  assertOverviewStartsFocusAtBeginning(screenHtml(simple), "Simple Prayer");
  assertReaderControls(simple, "Simple Prayer");
  assert(simple.focusOrder[0] === "PRAYER", "Simple Prayer begins at Opening Prayer");

  for (const service of ["morning", "evening"]) {
    const document = composeDailyOffice({
      service,
      date: today,
      day: bundle.dates.get(today),
      collect: resolvePrayer(collects, bundle.dates.get(today)),
      riteTwo,
      psalter,
      appointments,
    });
    const view = model(bundle, idle, today, collects, { service, officeDocument: document });
    assert(!view.error, `${service}: ${view.error}`);
    assertReaderControls(view, service);
    const buttons = overviewSectionButtons(screenHtml(view));
    assert(buttons.length === view.focusOrder.length, `${service} lists all sections`);
    for (const [index, key] of view.focusOrder.entries()) {
      const button = buttons[index];
      assert(button.includes(`data-reading="${key}"`) && button.includes('data-event="OPEN_SECTION"'), `${service} links ${key}`);
      const target = handle(idle, "OPEN_SECTION", { focusOrder: view.focusOrder, section: key });
      assert(target.focus === key && target.focusPage === 0, `${service} opens ${key} on page one`);
    }
    assert(handle(idle, "OPEN_SECTION", { focusOrder: view.focusOrder, section: "bad" }) === idle, "reject missing sections");
    assert(handle(idle, "FOCUS", view).focus === view.focusOrder[0], "Begin still starts at the beginning");
  }

  for (const service of ["noonday", "compline"]) {
    const view = model(bundle, idle, today, collects, { service });
    assert(!view.error, `${service}: ${view.error}`);
    assertOverviewStartsFocusAtBeginning(screenHtml(view), service);
    assertReaderControls(view, service);
    for (const [relation, edge] of [["past", "left"], ["future", "right"]]) {
      const preview = { ...view, [`${service}PreviewRelation`]: relation };
      assert(screenHtml(preview).includes(`class="weekday weekday-${edge}"`), `${service} marks the ${relation} preview`);
    }
    const laterSection = view.focusOrder.find(key => key !== view.focusOrder[0]);
    const started = handle(idle, laterSection, { focusOrder: view.focusOrder });
    assert(started.focus === view.focusOrder[0], `${service} section tap must start at ${view.focusOrder[0]}`);
    assert(started.focusPage === 0, `${service} section tap must start on page 0`);
  }
});

check("short prayers keep the shared type size and longer ones can shrink to fit", () => {
  assert(largestWholePrayerFont(25.74, 16, () => true) === 25.74, "keep the exact responsive size");
  assert(largestWholePrayerFont(25.74, 16, size => size <= 25) === 25, "try the next whole pixel");
  assert(largestWholePrayerFont(23, 12, size => size <= 12) === 12, "include the Lord's Prayer minimum");
  assert(largestWholePrayerFont(23, 16, size => size < 16) === null, "paginate below the collect minimum");
});

await checkAsync("Lord's Prayer typography inherits the shared prayer token", async () => {
  const css = await readText("app.css");
  assert(
    /\.grid \{[^}]*grid-template-columns: 1fr;\s*grid-template-rows: repeat\(7, auto\);/.test(css),
    "portrait Simple Liturgy overview must use repeat(7, auto)",
  );
  assert(css.includes(".prayer-amen { display: block; }"), "Amen must use the shared block treatment");
  assert(
    css.includes(".lords-prayer-text br { display: none; }"),
    "mobile must drop Lord's Prayer phrase breaks",
  );
  const modifierRules = [...css.matchAll(/\.lords-prayer-text\s*\{([^}]*)\}/g)].map(match => match[1]);
  assert(modifierRules.length > 0, "lords-prayer-text modifier must exist");
  assert(
    modifierRules.every(body => !/font-size|line-height|--type-reader-lords-prayer/.test(body)),
    "lords-prayer-text may not set font-size, line-height, or a private type token",
  );
  assert(!css.includes("--type-reader-lords-prayer"), "must not invent --type-reader-lords-prayer");
  assert(
    /function matchingPrayerLayout\(view\) \{\s*if \(view\.focus === "LORDS_PRAYER"\) return null;/.test(appJs),
    "collect cache must exclude LORDS_PRAYER",
  );
  assert(appJs.includes('screen.querySelector(".lords-prayer-text")'), "fitted size must apply only to .lords-prayer-text");
  assert(appJs.includes("matchingLordsPrayerLayout"), "Lord's Prayer must use a dedicated fitter");
  assert(appJs.includes("measuredLordsPrayerLayout"), "Lord's Prayer must measure its own HTML");
});

check("prayer reminder calendar can be generated", () => {
  const calendar = buildPrayerCalendar({
    selections: { morning: "07:00", evening: "18:00", noonday: "off", compline: "off" },
    appUrl: "https://simpleliturgy.com/",
  });
  assert(calendar.includes("BEGIN:VCALENDAR"), "ICS calendar header");
  assert(calendar.includes("Morning Prayer"), "morning event");
  assert(calendar.includes("Evening Prayer"), "evening event");
  assert(!calendar.includes("Noonday Prayer"), "disabled noonday should stay out");
  assert(!calendar.includes("Compline"), "disabled Compline should stay out");
});

check("first open offers independent Settings choices in the offline reader", () => {
  const setup = indexHtml.match(/<main id="first-open"[^>]* hidden>[\s\S]*?<\/main>/)?.[0];
  assert(setup, "first open is a separate page, hidden until a first visit");
  assert(setup.match(/<section\b/g)?.length === 6, "three introductions and three settings screens");
  assert(setup.includes("Kindle’s web browser") && setup.includes("phone-free") && setup.includes("e-ink"), "describe the Kindle option");
  assert(!setup.includes("setup-psalms"), "Psalm display belongs in Settings only");
  const groups = { format: "prayer-format", scripture: "scripture-mode" };
  const values = name => [...indexHtml.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, "g"))].map(match => match[1]);
  for (const [name, setting] of Object.entries(groups)) {
    const choices = values("setup-" + name);
    assert(choices.length && choices.join() === values(setting).join(), `setup matches ${setting}`);
  }
  for (const [, name] of setup.matchAll(/<input [^>]*name="([^"]+)"/g)) {
    assert(name.startsWith("setup-"), "setup must not join a Settings radio group");
  }
  assert(workerSource.includes(`./first-open.js?v=${APP_VERSION}`), "setup is in the cached shell");
});

check("Psalm display defaults to the current office and remembers Together in Settings", () => {
  const key = "simple-liturgy.psalm-display";
  const memory = new Map();
  const storage = { getItem: name => memory.get(name) ?? null, setItem: (name, value) => memory.set(name, value) };
  const controls = [...indexHtml.matchAll(/name="psalm-display" value="([^"]+)"( checked)?/g)]
    .map(([, value, checked]) => ({ value, checked: Boolean(checked) }));
  const selected = () => controls.filter(control => control.checked).map(control => control.value).join();
  assert(selected() === "by-time-of-day", "Settings starts with By time of day");
  for (const saved of [null, "obsolete", "together", "by-time-of-day"]) {
    memory.set(key, saved);
    const mode = initializePsalmPreference({ controls, storage });
    assert(mode === (saved === "together" ? saved : "by-time-of-day") && selected() === mode, "restore Psalm grouping");
  }
  setPsalmDisplayMode({ controls, storage }, "together");
  assert(memory.get(key) === "together" && selected() === "together", "Together remains editable");
});

check("scripture settings default Off and auto-fit", () => {
  assert(indexHtml.includes('name="scripture-mode" value="off" checked'), "Off must be the default scripture mode");
  assert(indexHtml.includes('name="scripture-mode" value="web"'), "WEB option must be present");
  assert(indexHtml.includes('name="scripture-mode" value="kjv"'), "KJV option must be present");
  assert(!indexHtml.includes('name="scripture-pagination"'), "fixed verse-count spike removed");
  assert(indexHtml.includes("auto-fit"), "settings help mentions auto-fit");
  const memory = new Map();
  const storage = {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, String(value)),
  };
  const controls = [
    { value: "off", checked: false },
    { value: "web", checked: false },
    { value: "kjv", checked: false },
  ];
  assert(initializeScripturePreference({ controls, storage }) === "off", "preference defaults to Off");
  assert(setScriptureMode({ controls, storage }, "web") === "web", "WEB persists");
  assert(initializeScripturePreference({ controls, storage }) === "web", "WEB restores");
});

await checkAsync("reading font restores independently of the color theme", async () => {
  const { bindReadingFont } = await import("../theme.js");
  const memory = new Map([["daily-office-theme", "dark"]]);
  const storage = {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
  };
  const choices = [...indexHtml.matchAll(/name="reading-font" value="([^"]+)"/g)].map(match => match[1]);
  assert(choices.join() === "serif,sans-serif,monospace", "the three reading fonts are available");
  function open(expected) {
    const root = { dataset: { theme: "dark" } };
    const controls = choices.map(value => ({
      value,
      addEventListener(event, handler) { this[event] = handler; },
    }));
    bindReadingFont({ root, controls, storage });
    assert(root.dataset.readingFont === expected, "restored reading font");
    assert(controls.filter(option => option.checked).map(option => option.value).join() === expected, "selected font");
    return { root, controls };
  }
  let page = open("serif");
  for (const value of ["monospace", "sans-serif", "serif"]) {
    page.controls.forEach(option => { option.checked = option.value === value; });
    page.controls.find(option => option.checked).change();
    assert(page.root.dataset.readingFont === value && page.root.dataset.theme === "dark", "live preview without changing theme");
    page = open(value);
  }
  memory.set("simple-liturgy.reading-font", "unknown");
  open("serif");
  assert(memory.get("daily-office-theme") === "dark", "saved theme preserved");
});

await checkAsync("settings option buttons share one selected token recipe", async () => {
  const tokens = await readText("design-tokens.css");
  const css = await readText("app.css");
  assert(tokens.includes("--control-selected-border"), "selected border token");
  assert(tokens.includes("--control-selected-accent"), "selected accent token");
  assert(css.includes("var(--control-selected-border)"), "option selected state uses the border token");
  assert(css.includes("var(--control-selected-accent)"), "option selected state uses the accent token");
  assert(!css.includes(".prayer-format-track"), "custom prayer-format track must be gone");
  assert(!css.includes(".prayer-format-selector"), "custom prayer-format selector must be gone");
  assert(indexHtml.includes('class="settings-options prayer-format-options"'), "prayer format uses settings-options");
  assert(indexHtml.includes('name="prayer-format" value="simple"'), "Simple is a radio option");
  assert(indexHtml.includes('name="prayer-format" value="full"'), "Traditional is a radio option");
  const memory = new Map();
  const storage = {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, String(value)),
  };
  const controls = [
    { value: "simple", checked: false },
    { value: "full", checked: false },
  ];
  assert(initializePrayerFormatPreference({ controls, storage }) === "simple", "prayer format defaults to Simple");
  assert(setPrayerFormat({ controls, storage }, "full") === "full", "Traditional persists");
  assert(controls.find(control => control.value === "full")?.checked, "Traditional radio is selected");
  assert(initializePrayerFormatPreference({ controls, storage }) === "full", "Traditional restores");
});

await checkAsync("settings help stays on the page without tooltip trays", async () => {
  const css = await readText("app.css");
  assert(!indexHtml.includes('id="settings-help-tray"'), "help tray is gone");
  assert(!indexHtml.includes("settings-help-trigger"), "help triggers are gone");
  assert(!indexHtml.includes("settings-help-summary"), "clamped summaries are gone");
  assert(!indexHtml.includes('class="help-tray"'), "help tray markup is gone");
  assert(!indexHtml.includes('id="help-appearance"'), "help templates are gone");
  assert(!css.includes(".help-tray {"), "help tray styles are gone");
  assert(!css.includes(".settings-help-summary"), "summary clamp styles are gone");
  assert(!css.includes(".settings-heading {"), "tooltip heading layout is gone");
  for (const copy of [
    "System follows your device appearance automatically.",
    "Choose one format for both offices. Noonday and Compline remain separate below.",
    "Simple keeps the concise prayer-and-readings backbone.",
    "Traditional follows the complete Rite II office automatically",
    "Order of Service for Noonday",
    "Order for Compline",
    "Choose a local time for each office.",
    "Importing another file can create duplicates.",
    "Pages auto-fit the screen",
    "Applies to Simple format overview grouping.",
    "Midnight to noon shows Morning Psalms",
    "overview can stay Together while Psalm body text still follows time of day",
  ]) {
    assert(indexHtml.includes(copy), `help copy missing: ${copy}`);
  }
  assert(indexHtml.includes('id="prayer-format-status"'), "live prayer-format status stays on the page");
  assert(indexHtml.includes('id="prayer-reminder-status"'), "live reminder status stays on the page");
});

check("prayer reminders sit below scripture and psalms", () => {
  const scripture = indexHtml.indexOf('class="settings-card scripture-settings"');
  const psalms = indexHtml.indexOf('class="settings-card psalm-settings"');
  const reminders = indexHtml.indexOf('class="settings-card prayer-schedule-settings"');
  const feast = indexHtml.indexOf('class="settings-card feast-links-settings"');
  assert(scripture !== -1 && psalms !== -1 && reminders !== -1, "reader and reminder sections exist");
  assert(scripture < psalms, "scripture precedes psalms");
  assert(psalms < reminders, "psalms precede prayer reminders");
  assert(reminders < feast, "reminders precede feast links");
});

check("product copy no longer claims Scripture is absent", () => {
  assert(!indexHtml.includes("meant to be paired with a physical Bible"), "FAQ must not claim Bible-only pairing");
  assert(indexHtml.includes("World English Bible (WEB)") || indexHtml.includes("WEB"), "FAQ mentions WEB");
  assert(indexHtml.includes("King James Version (KJV)") || indexHtml.includes("KJV"), "FAQ mentions KJV");
});

check("a split verse is numbered only where it begins", () => {
  const { pages } = paginateScriptureVersesByFit([
    { verse: 11, text: "They gathered together 12 baskets of bread that day." },
    { verse: 12, text: "Afterward" },
  ], candidate => candidate.split(/\s+/).length <= 4);
  assert(pages.length === 3, "verse 11 spans three pages and finishes alongside verse 12");
  const html = pages.map(numberedLiturgicalTextHtml);
  const numbers = html.map(page => [...page.matchAll(/class="noonday-psalm-number">([^<]*)</g)].map(m => m[1]));
  assert(JSON.stringify(numbers) === '[["11"],[""],["","12"]]', "only verse starts have a number");
  assert(html[1].includes(">12 baskets of bread<"), "a numeral in the continuation stays in the verse text");
  assert(html[2].includes(">that day.<"), "the last words of verse 11 precede verse 12");
  assert(!html.some(page => /…|\.\.\./.test(page) || page.includes(VERSE_CONTINUATION)), "no visible continuation markers");
});

check("scripture citations match the measured page", () => {
  assert(scripturePageShowsCitation({ focus: "OT", chapterHeadings: true, page: 0 }), "multi-chapter lesson page 1 keeps its citation");
  assert(!scripturePageShowsCitation({ focus: "PS", chapterHeadings: true, page: 0 }), "multi-chapter Psalms omit the combined citation");
  assert(!scripturePageShowsCitation({ focus: "NT", chapterHeadings: true, page: 1 }), "continuation pages omit the citation");
  assert(scripturePageShowsCitation({ focus: "GS", chapterHeadings: false, page: 0 }), "single-chapter page 1 keeps its citation");
  assert(appJs.includes("scripturePageShowsCitation"), "scripture measurement reserves the citation the page will show");
});

await checkAsync("scripture packs resolve appointed lesson samples", async () => {
  const web = JSON.parse(await readText("data/scripture/engwebp.json"));
  const kjv = JSON.parse(await readText("data/scripture/eng-kjv.json"));
  assert(web.schema === "scripture-pack-v1" && kjv.schema === "scripture-pack-v1", "pack schema");
  const webDeuterocanon = ["TOB", "JDT", "ESG", "WIS", "SIR", "BAR", "1MA", "2MA", "1ES", "MAN", "PS2", "3MA", "2ES", "4MA", "DAG"];
  assert(Object.keys(web.books).length === 66 + webDeuterocanon.length, `WEB books: ${Object.keys(web.books).length}`);
  assert(Object.keys(kjv.books).length >= 66, "KJV includes Protestant canon");
  assert(kjv.books.WIS, "KJV includes Wisdom");
  for (const id of webDeuterocanon) assert(web.books[id], `WEB includes ${id} from engwebu`);

  const isaiah = "Isaiah 1:1-9";
  const webIsaiah = resolveCitation(isaiah, web);
  const kjvIsaiah = resolveCitation(isaiah, kjv);
  assert(webIsaiah.ok && webIsaiah.verses.length === 9, "WEB Isaiah 1:1-9");
  assert(kjvIsaiah.ok && kjvIsaiah.verses.length === 9, "KJV Isaiah 1:1-9");

  // Tiny height forces mid-verse splits.
  let call = 0;
  const { pages } = paginateScriptureVersesByFit(webIsaiah.verses, candidate => {
    call += 1;
    return candidate.split(/\s+/).length <= 12;
  });
  assert(pages.some(page => page.startsWith(VERSE_CONTINUATION)), "auto-fit splits at least one verse");
  const numbers = pages.flatMap(page => [...numberedLiturgicalTextHtml(page).matchAll(/class="noonday-psalm-number">([^<]+)</g)].map(m => m[1]));
  assert(numbers.join() === "1,2,3,4,5,6,7,8,9", "every Isaiah verse number appears once");
  assert(call > 0, "fit callback used");
  assert(versesToPageText(webIsaiah.verses).includes("1 "), "full page text includes verse 1");

  const wisdom = resolveCitation("Wisdom 1:1-5", web);
  assert(wisdom.ok && wisdom.verses.length === 5, `WEB Wisdom resolves: ${wisdom.reason || "ok"}`);
  const kjvWisdom = resolveCitation("Wisdom 1:1-5", kjv);
  assert(kjvWisdom.ok && kjvWisdom.verses.length === 5, "KJV Wisdom resolves");

  const hebrews = resolveCitation("Hebrews 11:32--12:2", web);
  assert(hebrews.ok && hebrews.verses.length > 10, "cross-chapter Hebrews");

  const heb15 = web.books.HEB?.["1"]?.["5"] || "";
  assert(heb15.includes("You are my Son"), "WEB Hebrews 1:5 keeps verse text");
  assert(!/1:5\s+Psalms/.test(heb15) && !heb15.includes("2 Samuel 7:14"), "WEB omits USFX cross-reference footnotes");
  assert(!(web.books.MAT?.["1"]?.["23"] || "").includes("Isaiah 7:14"), "WEB Matthew 1:23 omits cross-reference");
  const ingestSource = await readText("scripts/ingest-scripture.mjs");
  assert(ingestSource.includes("<x\\b"), "ingest stripMarkup removes USFX <x> cross-refs");
  assert(ingestSource.includes("<d\\b") || ingestSource.includes("<d\\b["), "ingest skips USFX <d> descriptive titles");
  assert(ingestSource.includes("skipDescriptive"), "ingest closes verses before Psalm 119 acrostic titles");
  const psa128 = web.books.PSA?.["119"]?.["128"] || "";
  assert(psa128.includes("false way"), "WEB Psalm 119:128 keeps verse text");
  assert(!/\bPE\b/.test(psa128), "WEB omits Psalm 119 PE acrostic title from verse text");
  assert(!/\bAYIN\b/.test(web.books.PSA?.["119"]?.["120"] || ""), "WEB omits AYIN acrostic title");
  const psa136 = web.books.PSA?.["119"]?.["136"] || "";
  assert(psa136.includes("Streams of tears"), "WEB Psalm 119:136 keeps verse text");
  assert(!/\bTZADHE\b/.test(psa136), "WEB omits Psalm 119 TZADHE acrostic title from verse text");
  assert(!/\bQOPH\b/.test(web.books.PSA?.["119"]?.["144"] || ""), "WEB omits QOPH acrostic title");
  assert(!/SIN AND SHIN/.test(web.books.PSA?.["119"]?.["160"] || ""), "WEB omits SIN AND SHIN acrostic title");
  const css = await readText("app.css");
  assert(css.includes("min-width: 4ch"), "scripture verse numbers reserve 4ch");
  assert(/\.noonday-psalm-number \{[^}]*color:\s*var\(--reader-accent\)/.test(css),
    "numbered readings use the selected day's liturgical accent");

  const ecclus = resolveCitation("Ecclus. 2:1-11", kjv);
  assert(ecclus.ok, `Ecclus. alias: ${ecclus.reason || "ok"}`);
  const ecclus50 = "Ecclus. 50:1, 11-24";
  for (const [label, pack] of [["WEB", web], ["KJV", kjv]]) {
    const resolved = resolveCitation(ecclus50, pack);
    assert(resolved.ok, `${label} ${ecclus50}: ${resolved.reason || "ok"}`);
    assert(resolved.verses.map(v => v.chapter + ":" + v.verse).join() ===
      [1, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].map(n => "50:" + n).join(),
      `${label} Ecclus. 50 includes each appointed verse once`);
    assert(/Simon/i.test(resolved.verses[0].text), `${label} Ecclus. 50:1 is Simon the high priest`);
  }
  const appointedDc = collectAppointedDeuterocanonCitations(await readText("dor-engine/daily-office-content.active.jsonl"));
  assert(appointedDc.length >= 60, `appointed deuterocanon lessons: ${appointedDc.length}`);
  for (const citation of appointedDc) {
    const webResolved = resolveCitation(citation, web);
    const kjvResolved = resolveCitation(citation, kjv);
    assert(webResolved.ok && webResolved.verses.every(verse => verse.text), `WEB ${citation}: ${webResolved.reason || "empty verse"}`);
    assert(kjvResolved.ok && kjvResolved.verses.every(verse => verse.text), `KJV ${citation}: ${kjvResolved.reason || "empty verse"}`);
  }

  const llmsText = await readText("llms.txt");
  assert(!llmsText.includes("does not reproduce Scripture"), "llms.txt must not deny Scripture text");
  assert(llmsText.includes("WEB") && llmsText.includes("KJV"), "llms.txt mentions translations");
  const notice = await readText("NOTICE");
  assert(notice.includes("eBible") && notice.includes("engwebp") && notice.includes("engwebu"), "NOTICE attributes eBible packs");
  assert(!indexHtml.includes("absent from WEB"), "FAQ no longer says WEB lacks deuterocanonical lessons");
  assert(workerSource.includes("data/scripture/engwebp.json"), "SW installs WEB pack");
  assert(workerSource.includes("data/scripture/eng-kjv.json"), "SW installs KJV pack");
  assert(workerSource.includes("scripture-resolve.js"), "SW shells scripture modules");
});

await checkAsync("BCP readings resolve in both editions without dropping or repeating verse ranges", async () => {
  for (const edition of ["engwebp", "eng-kjv"]) {
    const pack = JSON.parse(await readText(`data/scripture/${edition}.json`));
    for (const [citation, first, last] of [
      ["Jude 17-25", 17, 25], ["2 John -13", 1, 13], ["Obadiah 15-21", 15, 21],
      ["Philemon 1-24", 1, 24], ["3 John 1:1-14", 1, 14], ["Heb, 1:1-12", 1, 12],
      ["Philippians 2:5-11", 5, 11], ["Luke 1:39-48a(48b-56)", 39, 56], ["Revelation 7:(4-8)9-17", 4, 17],
    ]) {
      const result = resolveCitation(citation, pack);
      assert(result.ok && result.verses.length === last - first + 1
        && result.verses.every((verse, i) => verse.verse === first + i), `${edition} ${citation} range`);
    }
    const romans = resolveCitation("Romans 16:17-27", pack);
    const ending = edition === "engwebp" ? "14:24,14:25,14:26" : "16:25,16:26,16:27";
    assert(romans.ok && romans.verses.map(v => v.chapter + ":" + v.verse).join() ===
      "16:17,16:18,16:19,16:20,16:21,16:22,16:23,16:24," + ending
      && /glory/i.test(romans.verses.at(-1).text), edition + " includes the doxology once");
    for (const [appointment, first, last] of [
      ["18:1-20", 1, 19], ["18:21-50", 20, 50], ["37:1-18", 1, 17], ["37:19-42", 18, 40],
      ["69:1-23", 1, 21], ["109:1-4(5-19)20-30", 1, 31], ["139:1-17(18-23)", 1, 24],
    ]) {
      const reading = resolveCitation(psalmTokensToCitation(appointment), pack);
      assert(reading.ok && reading.verses.length === last - first + 1
        && reading.verses.every((v, i) => v.verse === first + i), edition + " BCP Psalm " + appointment);
    }
    assert(!resolveCitation("Job 42:16-43:1", pack).ok, "cannot silently skip a missing chapter");
    const goodFriday = resolveCitation(psalmTokensToCitation("40:1:1-14(15-19), 54"), pack);
    assert(goodFriday.ok && goodFriday.verses[0].chapter === 40 && goodFriday.verses[0].verse === 1
      && goodFriday.verses.at(-1).chapter === 54, "Good Friday starts at Psalm 40:1 and includes Psalm 54");
    assert(!resolveCitation("Psalm 40:1:1-14; Psalm 54", pack).ok, "never silently drop a malformed segment");
    const spans = resolveCitation("Job 32:1-10, 19--33:1, 19-28", pack);
    assert(spans.ok && spans.verses[10].verse === 19 && spans.verses.at(-1).chapter === 33
      && spans.verses.at(-1).verse === 28, "continue in the chapter reached by the cross-chapter range");
    const sections = resolveCitation("Job 9:1; 10:1-9, 16-22", pack);
    assert(sections.ok && sections.verses.length === 17 && sections.verses.at(-1).chapter === 10,
      "a new chapter after a semicolon keeps its comma-separated verses");
  }
});

await checkAsync("Simple and Traditional use the appointed Psalms and collects", async () => {
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await readText("data/collects/collects.json"));
  const appointments = JSON.parse(await readText("dor-engine/office-appointments.json"));
  const riteTwo = JSON.parse(await readText("data/daily-office/rite-two.json"));
  const psalter = JSON.parse(await readText("data/daily-office/psalter.json"));
  const simple = date => model(bundle, { offset: 0 }, date, collects);
  const office = (date, service, content = { riteTwo, psalter, appointments }) => {
    const day = bundle.dates.get(date);
    return composeDailyOffice({ date, day, service, collect: resolvePrayer(collects, day), ...content });
  };
  // Exercise the first render before offline hydration, with only the requested records.
  const bytes = await readFile(repoPath("dor-engine/daily-office-content.active.jsonl"));
  const loader = createDailyOfficeDayLoader({
    indexUrl: "dor-engine/daily-office-content.index.json",
    riteTwoUrl: "data/daily-office/rite-two.json",
    packUrl: "dor-engine/daily-office-content.active.jsonl",
    async fetcher(url, { headers }) {
      if (!headers?.Range) return new Response(await readFile(repoPath(url)));
      const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(headers.Range);
      return new Response(bytes.subarray(Number(start), Number(end) + 1), { status: 206 });
    },
  });
  // Turn to St. Thomas before the full Psalter finishes downloading.
  const partialOffice = await loader.loadDay("2026-12-20");
  const psalmTitle = (date, service) => office(date, service, partialOffice)
    .sections.find(section => section.key.endsWith("_PSALMS")).view.citation;
  assert(psalmTitle("2026-12-20", "morning") === "Psalms 24, 29", "Advent before loading the next day");
  mergeDailyOfficeContent(partialOffice, await loader.loadDay("2026-12-21"));
  assert(psalmTitle("2026-12-21", "morning") === "Psalms 23, 121", "next morning uses the newly loaded Psalms");
  assert(psalmTitle("2026-12-21", "evening") === "Psalm 27", "evening uses the newly loaded Psalm");
  assert(psalmTitle("2026-12-20", "morning") === "Psalms 24, 29", "previous day retains its Psalms");

  for (const [date, morning, evening] of [
    ["2026-01-03", "68", "136"], ["2029-12-29", "18:1-20", "23, 27"],
    ["2027-09-23", "83", "85, 86"], ["2027-09-29", "8, 148", "34, 150"],
    ["2026-09-29", "8, 148", "104"],
  ]) {
    const partial = await loader.loadDay(date);
    for (const [service, expected] of [["morning", morning], ["evening", evening]]) {
      for (const content of [partial, undefined]) {
        const psalms = office(date, service, content).sections.find(section => section.key.endsWith("_PSALMS"));
        assert(psalms.view.citation.replace(/^Psalms? /, "") === expected, date + " " + service + " " + psalms.view.citation);
      }
    }
  }
  for (const date of bundle.dates.keys()) {
    const view = simple(date);
    const key = appointments.contexts[date].evening_key;
    assert(view.psalms.morning && view.psalms.evening, `both Psalm slots for ${date}`);
    if (appointments.eves[key]) {
      const expected = appointments.eves[key].evening.psalms.map(p => p.raw).join(", ");
      assert(view.psalms.evening === expected, `${date} ${key} requires ${expected}`);
    }
  }
  for (const [date, expected] of [
    ["2025-01-04", "136"], ["2026-01-03", "136"], ["2029-12-29", "23, 27"],
    ["2027-01-04", "89:1-29"], ["2026-12-24", "89:1-29"],
  ]) {
    assert(simple(date).psalms.evening === expected, `Simple Psalms for ${date}`);
    const psalms = office(date, "evening").sections.find(section => section.key === "EVENING_PSALMS");
    assert(psalms.view.citation.replace(/^Psalms? /, "") === expected, `Traditional Psalms for ${date}`);
  }
  assert(simple("2027-03-28").prayer.text.startsWith("O God, who for our redemption"), "Easter starts with the collect");
  for (const date of ["2027-05-06", "2027-05-07", "2027-05-08"]) {
    assert(simple(date).prayer.title === "Ascension Day", `Ascension collect for ${date}`);
  }
  assert(simple("2025-05-31").prayer.title === "The Visitation", "feast takes precedence after Ascension");
  assert(simple("2027-10-30").values.GS === "Matthew 13:31-35", "Proper 25 Saturday Gospel");
  assert(simple("2026-12-21").values.GS === "John 14:1-7", "Simple keeps the daily Gospel");
  const lessons = (date, service) => office(date, service).sections.filter(s => s.key.includes("_LESSON_")).map(s => s.view.citation);
  assert(lessons("2026-12-21", "morning").join() === "Job 42:1-6,1 Peter 1:3-9", "St. Thomas Morning");
  assert(lessons("2026-12-21", "evening").join() === "Isaiah 43:8-13,John 14:1-7", "St. Thomas Evening");
  assert(lessons("2026-12-24", "evening")[1] === "Philippians 2:5-11", "Christmas Eve second lesson");
  assert(lessons("2027-10-30", "evening").includes("Matthew 13:31-35"), "Traditional Proper 25 Gospel");
  assert(office("2028-04-29", "morning").sections.find(s => s.key === "MORNING_PSALMS")
    .view.citation.includes("21:1-14"), "the complete BCP Psalm 21 includes verse 14");
});

await checkAsync("page breaks keep every verse character once", async () => {
  const web = JSON.parse(await readText("data/scripture/engwebp.json"));
  const kjv = JSON.parse(await readText("data/scripture/eng-kjv.json"));
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const citations = new Set([
    "Leviticus 4:1-21",
    "Mark 3:20-35",
    "Isaiah 40:1-31",
    "Psalm 119",
    "John 3:16",
    "John 7:53--8:11",
    "Hebrews 11:32--12:2",
    "Luke 20:41--21:4",
    "Genesis 1:1-31",
    "Wisdom 1:1-16",
  ]);
  for (const reading of bundle.readings.values()) {
    for (const lesson of reading.lessons || []) citations.add(String(lesson));
    for (const tokens of [reading.psalms_morning, reading.psalms_evening]) {
      if (tokens.length) citations.add(psalmTokensToCitation(tokens));
    }
  }

  const { appointments, eves } = JSON.parse(await readText("dor-engine/office-appointments.json"));
  for (const table of [appointments, eves]) {
    for (const [key, day] of Object.entries(table)) {
      for (const office of [day.morning, day.evening]) {
        for (const lesson of office?.lessons || []) citations.add(lessonCitation(lesson.citation, key));
      }
    }
  }

  const seen = new Set();
  let groups = 0;
  let splits = 0;
  const budgets = [5, 17, 48];

  const normalize = value => String(value || "").normalize("NFC").replace(/\s+/g, " ").trim();
  const same = (label, actual, expected) => {
    if (actual === expected) return;
    let index = 0;
    const limit = Math.min(actual.length, expected.length);
    while (index < limit && actual[index] === expected[index]) index += 1;
    const slice = text => JSON.stringify(text.slice(Math.max(0, index - 24), index + 36));
    throw new Error(`${label} diverges at ${index}: expected ${slice(expected)} got ${slice(actual)}`);
  };
  const recover = (pages, headings) => {
    const markers = [];
    for (const page of pages) {
      for (const [index, block] of page.split(/\n{2,}/).entries()) {
        const line = block.trim();
        if (!line || headings.has(line)) continue;
        if (line.startsWith(VERSE_CONTINUATION)) {
          assert(index === 0 && markers.length, "only a page opening can continue a verse");
          markers.at(-1).parts.push(line.slice(VERSE_CONTINUATION.length));
          splits += 1;
          continue;
        }
        const match = line.match(/^(\d+[a-z]?)(?:\s+([\s\S]*))?$/iu);
        assert(match, `unparsed scripture block: ${line.slice(0, 90)}`);
        markers.push({ verse: match[1], parts: [match[2] || ""] });
      }
    }
    return markers;
  };
  const assertConserved = (label, verses, pages, pageHeadings) => {
    const headings = new Set(
      verses.filter(verse => verse?.kind === "heading").map(verse => String(verse.text || "").trim()),
    );
    const checkMarkers = markerList => {
      let cursor = 0;
      for (const verse of verses) {
        if (verse?.kind === "heading") continue;
        const marker = markerList[cursor++];
        assert(marker?.verse === String(verse.verse), `${label} missing verse ${verse.verse}`);
        same(label, normalize(marker.parts.join(" ")), normalize(verse.text));
        for (const character of String(verse.text || "")) {
          if (character.codePointAt(0) > 127) seen.add(character);
        }
      }
      assert(cursor === markerList.length, `${label} has leftover page text`);
    };
    checkMarkers(recover(pages, headings));
    if (headings.size) {
      const stripped = pages.map((_, index) => scripturePageBodyText({
        pages,
        pageHeadings,
        chapterHeadings: true,
      }, index));
      checkMarkers(recover(stripped, headings));
    }
    groups += 1;
  };

  for (const [packName, pack] of [["WEB", web], ["KJV", kjv]]) {
    for (const citation of citations) {
      const resolved = resolveCitation(citation, pack);
      assert(resolved.ok, `${packName} could not resolve ${citation}: ${resolved.reason}`);
      const decorated = decorateScriptureVerses(resolved.verses);
      for (const budget of budgets) {
        const fitted = paginateScriptureVersesByFit(decorated.verses, candidate => (
          candidate.split(/\s+/).filter(Boolean).length <= budget
        ));
        assert(fitted.pages.length > 0, `${packName} ${citation} produced no pages`);
        assertConserved(`${packName} ${citation} @${budget}`, decorated.verses, fitted.pages, fitted.pageHeadings);
      }
    }
  }

  assert(groups > 1000, `covered too few reading layouts: ${groups}`);
  assert(splits > 0, "expected some verses to split across pages");
  for (const character of ["’", "“", "”", "—", "¶", "æ"]) {
    assert(seen.has(character), `pagination never saw special character ${character}`);
  }

  const john = resolveCitation("John 3:16", web);
  const split = paginateScriptureVersesByFit(john.verses, candidate => (
    candidate.split(/\s+/).filter(Boolean).length <= 4
  ));
  assert(split.pages.length >= 3, "John 3:16 splits into a middle fragment");
  assert(split.pages[0].startsWith("16 "), "opening fragment has the plain verse number");
  assert(split.pages.slice(1).every(page => page.startsWith(VERSE_CONTINUATION)), "later fragments are unnumbered");
});

await checkAsync("Psalm 50 distinguishes a slow or failed download from a missing passage", async () => {
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await readText("data/collects/collects.json"));
  const view = model(bundle, { offset: 0, focus: "PS", focusPage: 0 }, "2026-12-17", collects);
  const options = { scriptureMode: "web", psalmDisplayMode: "by-time-of-day", psalmOffice: "morning" };
  const html = extra => screenHtml(applyScriptureToSimpleView(view, { ...options, ...extra }), options);
  const loading = html({ pack: null });
  assert(loading.includes("Psalm 50") && loading.includes("Loading Scripture"), "keep the citation while loading");
  assert(!loading.includes(unavailableNote()), "a pending download is not a missing Psalm");
  const failure = html({ pack: null, packFailed: true });
  assert(failure.includes("Psalm 50") && failure.includes('data-event="RETRY_SCRIPTURE"'), "offer an in-place retry");
  assert(!failure.includes(unavailableNote()), "a failed download is not a missing Psalm");

  let attempts = 0;
  const loader = createScripturePackLoader({
    urls: { engwebp: "web" },
    fetchImpl: async () => {
      attempts += 1;
      if (attempts === 1) return { ok: false, status: 503 };
      return { ok: true, json: async () => JSON.parse(await readText("data/scripture/engwebp.json")) };
    },
  });
  const failed = await loader.loadEdition("engwebp").catch(error => error);
  assert(failed.message.includes("503") && !loader.getCached("engwebp"), "failed requests must not poison the cache");
  await Promise.all([loader.loadEdition("engwebp"), loader.loadEdition("engwebp")]);
  const recovered = html({ pack: loader.getCached("engwebp") });
  assert(attempts === 2 && recovered.includes("The Mighty One") && recovered.includes(">23<"), "one retry restores all 23 verses");
  assert(!recovered.includes("RETRY_SCRIPTURE"), "retry disappears after recovery");
});

await checkAsync("a wrong edition is retryable and cannot poison the requested pack", async () => {
  let edition = "eng-kjv";
  const loader = createScripturePackLoader({
    urls: { engwebp: "web" },
    fetchImpl: async () => Response.json({ schema: "scripture-pack-v1", edition, books: { PSA: {} } }),
  });
  const error = await loader.loadEdition("engwebp").catch(reason => reason);
  assert(error instanceof Error && !loader.getCached("engwebp"), "reject a different translation");
  edition = "engwebp";
  assert((await loader.loadEdition("engwebp")).edition === edition, "retry restores the requested text");
});

await checkAsync("a stalled Scripture download times out and frees the request for retry", async () => {
  let attempts = 0;
  const loader = createScripturePackLoader({
    urls: { "eng-kjv": "kjv" },
    timeoutMs: 10,
    fetchImpl: async (_, { signal }) => {
      if (++attempts > 1) return Response.json({ schema: "scripture-pack-v1", edition: "eng-kjv", books: { PSA: { 50: { 1: "The mighty God" } } } });
      return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    },
  });
  const error = await loader.loadEdition("eng-kjv").catch(reason => reason);
  assert(error.name === "AbortError", "stalled request must end");
  await loader.loadEdition("eng-kjv");
  assert(loader.getCached("eng-kjv") && attempts === 2, "retry starts a fresh request");
});

await checkAsync("a Scripture retry replaces a damaged offline copy", async () => {
  const scope = "https://example.org/site/";
  const listeners = {};
  let saved = new Response("truncated");
  let downloads = 0;
  runInNewContext(workerSource, {
    URL, Request,
    self: {
      registration: { scope }, location: new URL(scope),
      addEventListener(type, listener) { listeners[type] = listener; },
    },
    caches: {
      match: async () => saved.clone(),
      open: async () => ({ put: async (_, response) => { saved = response; } }),
    },
    fetch: async () => {
      downloads += 1;
      return Response.json({ schema: "scripture-pack-v1", edition: "engwebp", books: { PSA: { 50: { 1: "The Mighty One" } } } });
    },
  });
  const loader = createScripturePackLoader({
    urls: { engwebp: new URL(`data/scripture/engwebp.json?v=${APP_VERSION}`, scope).href },
    fetchImpl(url, options) {
      let response;
      listeners.fetch({ request: new Request(url, options), respondWith(value) { response = value; } });
      return response;
    },
  });
  const error = await loader.loadEdition("engwebp").catch(reason => reason);
  assert(error instanceof SyntaxError && !downloads, "start with an unreadable cached file");
  await loader.loadEdition("engwebp", { reload: true });
  loader.clear();
  const pack = await loader.loadEdition("engwebp");
  assert(downloads === 1 && pack.books.PSA[50][1] === "The Mighty One", "one retry repairs the offline copy");
});

await checkAsync("scripture preference remaps Simple and Traditional lesson focus", async () => {
  const web = JSON.parse(await readText("data/scripture/engwebp.json"));
  const kjv = JSON.parse(await readText("data/scripture/eng-kjv.json"));
  const bundle = parseBundle(await readText("firmware/circuitpython/readings.active.jsonl"));
  const collects = parseCollects(await readText("data/collects/collects.json"));
  const today = localIsoDate();
  const offView = model(bundle, { offset: 0, focus: "OT", focusPage: 0 }, today, collects);
  const offHtml = screenHtml(offView);
  assert(offHtml.includes("Old Testament"), "Off focus shows OT label");
  assert(!offHtml.includes("scripture-lesson-text"), "Off has no scripture body");
  assert(!offHtml.includes("scripture-unavailable-note"), "Off has no unavailable note");

  const webView = applyScriptureToSimpleView(offView, {
    scriptureMode: "web",
    pack: web,
  });
  assert(webView.scripturePages?.OT?.verses?.length > 0, "WEB attaches OT verses");
  assert(webView.scripturePages?.OT?.pages?.length === 1, "initial paint is one unfitted page");
  const webHtml = screenHtml(webView);
  assert(webHtml.includes("scripture-lesson-text") || webHtml.includes("scripture-unavailable-note"), "WEB focus shows body or note");

  const psalmFocus = model(bundle, { offset: 0, focus: "PS", focusPage: 0 }, today, collects);
  assert(psalmTokensToCitation("66, 67") === "Psalm 66; Psalm 67", "plain psalm tokens become citations");
  assert(psalmTokensToCitation("119:1-24") === "Psalm 119:1-24", "ranged psalm tokens keep verses");
  assert(psalmTokensToCitation("21:1-7(8-14)") === "Psalm 21:1-13", "both Bibles number the last verse of Psalm 21 as 13");
  assert(psalmTokensToCitation("[59, 60] or 33") === "Psalm 59; Psalm 60", "bracketed or-alternatives take first choice");
  assert(psalmTokensToCitation("[59, 60] or 19, 46") === "Psalm 59; Psalm 60", "do not mix two Psalm choices");
  assert(psalmTokensToCitation("95* & 32, 143") === "Psalm 95; Psalm 32; Psalm 143", "Simple includes the invitatory once");
  assert(psalmTokensToCitation("137:1-6)7-9), 144") === "Psalm 137:1-6(7-9); Psalm 144", "Psalm 137 keeps its optional ending");
  // Pin a day whose morning/evening Psalms are each a single ranged chapter (not date-dependent).
  const singlePsalmDay = "2026-09-28";
  const singlePsalmFocus = model(bundle, { offset: 0, focus: "PS", focusPage: 0 }, singlePsalmDay, collects);
  const webPsalms = applyScriptureToSimpleView(singlePsalmFocus, {
    scriptureMode: "web",
    pack: web,
    psalmDisplayMode: "by-time-of-day",
    psalmOffice: "morning",
  });
  assert(webPsalms.scripturePages?.PS?.verses?.length > 0, "WEB attaches Psalm verses");
  assert(!webPsalms.scripturePages?.PS?.chapterHeadings, "single-chapter Psalms keep citation chrome");
  assert(webPsalms.scripturePages.PS.verses[0]?.kind !== "heading", "single-chapter Psalms omit bare chapter body headings");
  const psalmHtml = screenHtml(webPsalms, { psalmDisplayMode: "by-time-of-day", psalmOffice: "morning" });
  assert(psalmHtml.includes("scripture-lesson-text"), "WEB Psalm focus shows body text");
  assert(psalmHtml.includes("Morning Psalms"), "WEB Psalm focus uses Morning/Evening label");
  assert(psalmHtml.includes("focus-cite"), "WEB Psalm focus shows the full citation");
  assert(
    psalmHtml.includes(webPsalms.scripturePages.PS.citation),
    "WEB Psalm focus cite matches the appointed range",
  );
  const morningOnly = applyScriptureToSimpleView(singlePsalmFocus, {
    scriptureMode: "web",
    pack: web,
    psalmDisplayMode: "by-time-of-day",
    psalmOffice: "morning",
  });
  const eveningOnly = applyScriptureToSimpleView(singlePsalmFocus, {
    scriptureMode: "web",
    pack: web,
    psalmDisplayMode: "by-time-of-day",
    psalmOffice: "evening",
  });
  assert(
    morningOnly.scripturePages?.PS?.verses?.length > 0
    && eveningOnly.scripturePages?.PS?.verses?.length > 0
    && morningOnly.scripturePages.PS.citation !== eveningOnly.scripturePages.PS.citation,
    "by-time Psalm scripture uses office-specific citations",
  );
  const morningHtml = screenHtml(morningOnly, { psalmDisplayMode: "by-time-of-day", psalmOffice: "morning" });
  assert(morningHtml.includes("Morning Psalms"), "by-time WEB Psalm focus uses Morning Psalms label");
  assert(morningHtml.includes("scripture-lesson-text"), "by-time WEB Psalm focus shows body");
  assert(morningHtml.includes(morningOnly.scripturePages.PS.citation), "morning WEB Psalm focus keeps verse range");
  const eveningOnlyHtml = screenHtml(eveningOnly, { psalmDisplayMode: "by-time-of-day", psalmOffice: "evening" });
  assert(eveningOnlyHtml.includes(eveningOnly.scripturePages.PS.citation), "evening WEB Psalm focus keeps verse range");
  const multiPsalmDay = "2026-03-15";
  const multiPsalmFocus = model(bundle, { offset: 0, focus: "PS", focusPage: 0 }, multiPsalmDay, collects);
  const multiEvening = applyScriptureToSimpleView(multiPsalmFocus, {
    scriptureMode: "web",
    pack: web,
    psalmDisplayMode: "by-time-of-day",
    psalmOffice: "evening",
  });
  assert(multiEvening.scripturePages?.PS?.chapterHeadings, "multi-chapter Psalms insert per-chapter headings");
  assert(
    multiEvening.scripturePages.PS.verses[0]?.kind === "heading"
    && /^Psalm\s+\d+/.test(multiEvening.scripturePages.PS.verses[0].text || ""),
    "multi-chapter Psalm body starts with a Psalm chapter heading",
  );
  const eveningHtml = screenHtml(multiEvening, { psalmDisplayMode: "by-time-of-day", psalmOffice: "evening" });
  assert(eveningHtml.includes("Evening Psalms"), "evening WEB Psalm focus uses Evening Psalms label");
  assert(!eveningHtml.includes("focus-cite"), "multi-chapter Psalm focus omits the combined citation");
  assert(!eveningHtml.includes("Psalm 19; Psalm 46"), "multi-chapter Psalm focus does not stack a combined cite");
  assert(eveningHtml.includes("timed-office-psalm-heading"), "multi-chapter Psalm focus renders one chapter heading at a time");
  assert(/timed-office-psalm-heading[\s\S]*Psalm 19/.test(eveningHtml), "first Psalm is named in the body heading");
  const eveningPage = multiEvening.scripturePages.PS.pages[0] || "";
  assert(
    eveningPage.includes("Psalm 19") && eveningPage.includes("Psalm 46")
    && eveningPage.indexOf("Psalm 19") < eveningPage.indexOf("Psalm 46"),
    "evening WEB Psalms sequence chapter headings in body",
  );
  const psalmPage0 = screenHtml({ ...multiEvening, focusPage: 0 }, { psalmDisplayMode: "by-time-of-day", psalmOffice: "evening" });
  assert(psalmPage0.includes("Evening Psalms"), "Psalm page 1 label is Evening Psalms");
  assert(!/class="label">Psalm 19/.test(psalmPage0), "Psalm page 1 label is not the chapter title");
  const fitted = paginateScriptureVersesByFit(multiEvening.scripturePages.PS.verses, candidate => {
    const blocks = candidate.split(/\n{2,}/).length;
    return blocks <= 3;
  });
  assert(fitted.pages.length > 1, "fitted Psalms span multiple pages");
  assert(fitted.pageHeadings[0] === "Psalm 19", "page 0 heading tracks first chapter");
  const continued = {
    ...multiEvening,
    focusPage: 1,
    scripturePages: {
      ...multiEvening.scripturePages,
      PS: {
        ...multiEvening.scripturePages.PS,
        pages: fitted.pages,
        pageHeadings: fitted.pageHeadings,
      },
    },
  };
  const psalmPage1 = screenHtml(continued, { psalmDisplayMode: "by-time-of-day", psalmOffice: "evening" });
  assert(/class="label">Psalm \d+ \(2\//.test(psalmPage1), "Psalm page 2+ label is the active chapter");
  assert(!psalmPage1.includes("Evening Psalms"), "Psalm page 2+ does not keep Evening Psalms label");
  const headed = withChapterHeadings([
    { bookId: "PSA", chapter: 19, verse: 1, text: "a" },
    { bookId: "PSA", chapter: 19, verse: 2, text: "b" },
    { bookId: "PSA", chapter: 46, verse: 1, text: "c" },
  ]);
  assert(headed[0]?.kind === "heading" && headed[0].text === "Psalm 19", "heading before first chapter");
  assert(headed[3]?.kind === "heading" && headed[3].text === "Psalm 46", "heading before next chapter");
  const multiLesson = scriptureLessonPages({
    citation: "Hebrews 11:32--12:2",
    scriptureMode: "web",
    pack: web,
  });
  assert(multiLesson.chapterHeadings, "multi-chapter lessons get chapter headings");
  assert(
    multiLesson.verses.some(verse => verse.kind === "heading" && verse.text === "Hebrews 11")
    && multiLesson.verses.some(verse => verse.kind === "heading" && verse.text === "Hebrews 12"),
    "multi-chapter lesson sequences Hebrews 11 then Hebrews 12",
  );
  const multiLessonHtml = numberedLiturgicalTextHtml(multiLesson.pages[0]);
  assert(multiLessonHtml.includes("Hebrews 11") && multiLessonHtml.includes("Hebrews 12"), "lesson chapter headings render");
  const singleLesson = scriptureLessonPages({
    citation: "Hosea 1:1-9",
    scriptureMode: "web",
    pack: web,
  });
  assert(!singleLesson.chapterHeadings, "single-chapter lessons keep citation chrome");
  assert(singleLesson.verses[0]?.kind !== "heading", "single-chapter lessons do not insert body headings");
  const offPsalmHtml = screenHtml(psalmFocus);
  assert(!offPsalmHtml.includes("scripture-lesson-text"), "Off Psalm focus stays citation-only");
  checkPsalmIcons(offPsalmHtml, "Psalm focus");
  assert(
    appJs.includes("effectivePsalmDisplayMode")
    && appJs.includes('scriptureMode !== "off"')
    && appJs.includes("by-time-of-day"),
    "Scripture body still office-scopes Psalms via effectivePsalmDisplayMode",
  );
  const paintHtmlCall = appJs.match(/screenHtml\(view,\s*\{[\s\S]*?\}\)/)?.[0] || "";
  assert(
    paintHtmlCall.includes("psalmDisplayMode,")
    && !paintHtmlCall.includes("effectivePsalmDisplayMode"),
    "overview paint uses the stored Psalm preference, not the scripture force",
  );
  const togetherWeb = applyScriptureToSimpleView(singlePsalmFocus, {
    scriptureMode: "web",
    pack: web,
    psalmDisplayMode: "by-time-of-day",
    psalmOffice: "morning",
  });
  const togetherOverview = screenHtml(
    { ...togetherWeb, focus: null, focusPage: 0 },
    { psalmDisplayMode: "together", psalmOffice: "morning" },
  );
  checkPsalmIcons(togetherOverview, "Together overview");
  assert(!togetherOverview.includes("Morning Psalms"), "Together overview does not collapse to Morning Psalms");
  assert(!togetherOverview.includes("scripture-lesson-text"), "overview stays citation-only");
  const togetherFocus = screenHtml(togetherWeb, { psalmDisplayMode: "together", psalmOffice: "morning" });
  assert(togetherFocus.includes("scripture-lesson-text"), "Together+WEB focus still shows Psalm body");
  assert(togetherFocus.includes("Morning Psalms"), "Together+WEB focus labels the current office");
  assert(
    togetherWeb.scripturePages.PS.citation === morningOnly.scripturePages.PS.citation,
    "Together preference does not change which office's Psalm text is attached",
  );
  assert(
    togetherWeb.scripturePages.PS.citation !== eveningOnly.scripturePages.PS.citation,
    "Together+WEB morning body is not the evening citation",
  );
  const riteTwo = JSON.parse(await readText("data/daily-office/rite-two.json"));
  const psalter = JSON.parse(await readText("data/daily-office/psalter.json"));
  const appointments = JSON.parse(await readText("dor-engine/office-appointments.json"));
  const document = composeDailyOffice({
    service: "morning",
    date: today,
    day: bundle.dates.get(today),
    collect: resolvePrayer(collects, bundle.dates.get(today)),
    riteTwo,
    psalter,
    appointments,
  });
  const morning = model(bundle, { offset: 0, focus: document.sections.find(s => /_LESSON_1$/.test(s.key))?.key, focusPage: 0 }, today, collects, {
    service: "morning",
    officeDocument: document,
  });
  const withKjv = applyScriptureToTimedOffice(morning.office, {
    scriptureMode: "kjv",
    pack: kjv,
  });
  const lessonKey = Object.keys(withKjv.sections).find(key => /_LESSON_1$/.test(key));
  assert(lessonKey, "morning has lesson 1");
  for (const packFailed of [false, true]) {
    const office = applyScriptureToTimedOffice(morning.office, { scriptureMode: "kjv", pack: null, packFailed });
    const html = screenHtml({ ...morning, office, morning: office, focus: lessonKey });
    assert(!html.includes(unavailableNote()), "unloaded KJV must not report a missing Traditional lesson");
    assert(html.includes(packFailed ? "RETRY_SCRIPTURE" : "Loading Scripture"), "Traditional lesson reflects download state");
  }
  assert(withKjv.sections[lessonKey].scriptureVerses?.length >= 1, "KJV lesson has verses for fit");
  assert(withKjv.sections[lessonKey].preservePages !== true, "available lessons are auto-fit, not preservePages");
  const kjvFocus = screenHtml({
    ...morning,
    office: withKjv,
    morning: withKjv,
    focus: lessonKey,
  });
  assert(
    kjvFocus.includes("scripture-lesson-text") || kjvFocus.includes("scripture-unavailable-note"),
    "Traditional KJV lesson shows body",
  );

  const wisdomOffice = {
    sections: {
      MORNING_LESSON_1: { citation: "Wisdom 1:1-5", pages: ["Wisdom 1:1-5"], label: "First Lesson" },
    },
  };
  const webWisdom = applyScriptureToTimedOffice(wisdomOffice, {
    scriptureMode: "web",
    pack: web,
  });
  assert(!webWisdom.sections.MORNING_LESSON_1.scriptureUnavailable, "WEB Wisdom resolves");
  assert(webWisdom.sections.MORNING_LESSON_1.scriptureVerses?.length === 5, "WEB Wisdom 1:1-5 has verses");
  assert(!webWisdom.sections.MORNING_LESSON_1.pages[0].includes(unavailableNote()), "WEB Wisdom is not the fallback note");
  const missingOffice = {
    sections: {
      MORNING_LESSON_1: { citation: "Laodiceans 1:1-5", pages: ["Laodiceans 1:1-5"], label: "First Lesson" },
    },
  };
  const webMissing = applyScriptureToTimedOffice(missingOffice, {
    scriptureMode: "web",
    pack: web,
  });
  assert(webMissing.sections.MORNING_LESSON_1.scriptureUnavailable, "unknown book stays unavailable");
  assert(webMissing.sections.MORNING_LESSON_1.pages[0] === unavailableNote(), "R8 note text");
  assert(!screenHtml({ ...morning, office: webMissing, morning: webMissing, focus: lessonKey }).includes("RETRY_SCRIPTURE"), "no network retry for an unknown book");
  assert(webMissing.sections.MORNING_LESSON_1.preservePages === true, "unavailable note preserves pages");
});

await checkAsync("scripture lesson focus stays non-scrolling", async () => {
  const css = await readText("app.css");
  const engine = await readText("bookmark-engine.js");
  assert(css.includes(".focus {") && /overflow:\s*hidden/.test(css), "focus overflow hidden");
  assert(css.includes(".scripture-lesson-text") && css.includes("overflow: hidden"), "scripture body overflow hidden");
  assert(css.includes(".scripture-unavailable-note"), "unavailable note styled");
  assert(appJs.includes("paginateScriptureVersesByFit"), "app measures scripture with auto-fit");
  assert(appJs.includes("measuredScriptureSimpleLayout"), "Simple lessons measure fit");
  assert(
    engine.includes("page > 0") && engine.includes("escapeHtml(citationText)}") && engine.includes("READING_LABELS[key]"),
    "continuation pages use citation as the focus title",
  );
});

await checkAsync("critical URLs return HTTP 200 from a Pages-like server", async () => {
  const server = await startStaticServer();
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  try {
    const results = [];
    for (const path of SMOKE_PATHS) results.push(await fetchStatus(origin, path));
    const failed = results.filter(result => !result.ok);
    assert(failed.length === 0, failed.map(result => `${result.path} -> ${result.status}`).join(", "));
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

console.log("");
if (failures.length > 0) {
  console.error(`${failures.length} failed, ${passed} passed`);
  process.exitCode = 1;
} else {
  console.log(`${passed} passed`);
}
