import { holdDelay, moved } from "./reader-rules.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { offerFirstOpen } from "./first-open.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { initializeAnalytics } from "./analytics.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { controlModel, createState, dateWithOffset, focusPageCounts, focusSwipeEvent, handle, keyboardEvent, LORDS_PRAYER_TEXT, model, numberedLiturgicalTextHtml, paginatePrayerByFit, paginateTimedOfficeByFit, parseBundle, parseCollects, prayerAvailableHeight, prayerLineationHtml, remapFocusPageAfterLayout, resolvePrayer, screenClickDecision, screenHtml, scriptureCitationPresentation, stateAfterDateChange, stateForDate, swipeEvent, timedOfficeAvailableHeight, timedOfficeTextHtml, upcomingFeastDays, usesNumberedVerseLayout } from "./bookmark-engine.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { bindComplinePreference, complinePreviewMarkerAt, complinePreviewRelation, createComplineBoundaryTimer, initializeComplinePreference, refreshComplinePreview, setComplineEnabled, shouldShowComplinePreview } from "./compline-preference.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { createDailyOfficeDayLoader, mergeDailyOfficeContent } from "./daily-office-content.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { composeDailyOffice } from "./daily-office.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { bindFeastLinksPreference, initializeFeastLinks } from "./feast-link-preference.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { createFullOfficePreviewController, fullOfficeLoadingHtml, fullOfficeLoadingService, isFullOfficeService } from "./full-office-lifecycle.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { bindNoondayPreference, createNoondayBoundaryTimer, initializeNoondayPreference, noondayPreviewMarkerAt, noondayPreviewRelation, refreshNoondayPreview, setNoondayEnabled, shouldShowNoondayPreview } from "./noonday-preference.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { localIsoDate, officePeriodAt, scheduledServiceAt, timedOfficePreviewToExit } from "./office-schedule.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { calendarEventIconAssetPath, liturgicalColor, paintPixelArtStack } from "./pixel-art.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { bindPrayerFormatPreference, initializePrayerFormatPreference, setPrayerFormat } from "./prayer-format-preference.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { bindPsalmPreference, createPsalmBoundaryTimer, initializePsalmPreference, psalmOfficeAt, refreshPsalmDisplay, setPsalmDisplayMode } from "./psalm-preference.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { bindPrayerReminderSettings } from "./prayer-calendar.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { createReadingPackLoader, loadAroundToday, mergeReadingBundle } from "./reading-pack-loader.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { createScripturePackLoader } from "./scripture-pack-loader.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import {
  bindScripturePreference,
  editionForMode,
  initializeScripturePreference,
  setScriptureMode,
} from "./scripture-preference.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import {
  applyScriptureToSimpleView,
  applyScriptureToTimedOffice,
  paginateScriptureVersesByFit,
  scripturePageShowsCitation,
} from "./scripture-reading.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { bindReadingFont, initializeTheme, setThemeMode, syncSystemTheme } from "./theme.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { createTimedOfficeOnboardingController } from "./timed-office-onboarding.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";
import { appVersionLabel } from "./version.js?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";

const APP_ROOT = new URL(".", window.location.href);
const CONTENT_ROOT = APP_ROOT.pathname.endsWith("/web/") ? new URL("../", APP_ROOT) : APP_ROOT;
const PACK_URL = new URL("firmware/circuitpython/readings.active.jsonl?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0", CONTENT_ROOT);
const PACK_INDEX_URL = new URL("firmware/circuitpython/readings.active.idx?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0", CONTENT_ROOT);
const COLLECTS_URL = new URL("data/collects/collects.json?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0", CONTENT_ROOT);
const SCRIPTURE_PACK_URLS = {
  engwebp: new URL("data/scripture/engwebp.json?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0", CONTENT_ROOT),
  "eng-kjv": new URL("data/scripture/eng-kjv.json?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0", CONTENT_ROOT),
};
const FULL_OFFICE_URLS = {
  riteTwo: new URL("data/daily-office/rite-two.json?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0", CONTENT_ROOT),
  index: new URL("dor-engine/daily-office-content.index.json?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0", APP_ROOT),
  pack: new URL("dor-engine/daily-office-content.active.jsonl?v=staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0", APP_ROOT),
};
const DOUBLE_KEY_WINDOW_MS = 500;
const INSTALL_TOOLTIP_SESSION_KEY = "simple-liturgy.install-tooltip-dismissed";
const screen = document.querySelector("#screen");
const installButton = document.querySelector("#install-button");
const installDialog = document.querySelector("#install-dialog");
const settingsPage = document.querySelector("#settings-page");
const reader = document.querySelector(".reader");
const deviceScreen = document.querySelector("#device-screen");
const dayStatus = document.querySelector("#day-status");
const themeControls = document.querySelectorAll('input[name="theme"]');
const psalmControls = document.querySelectorAll('input[name="psalm-display"]');
const scriptureControls = document.querySelectorAll('input[name="scripture-mode"]');
const prayerFormatControls = document.querySelectorAll('input[name="prayer-format"]');
const previewSimpleMorningButton = document.querySelector("#preview-simple-morning");
const previewSimpleEveningButton = document.querySelector("#preview-simple-evening");
const previewTraditionalMorningButton = document.querySelector("#preview-traditional-morning");
const previewTraditionalEveningButton = document.querySelector("#preview-traditional-evening");
const prayerFormatStatus = document.querySelector("#prayer-format-status");
const retryFullOfficeButton = document.querySelector("#retry-full-office");
const prayerReminderControls = document.querySelectorAll("[data-prayer-office]");
const createPrayerRemindersButton = document.querySelector("#create-prayer-reminders");
const prayerReminderStatus = document.querySelector("#prayer-reminder-status");
const prayerImportHelp = document.querySelector("#prayer-import-help");
const noondayControl = document.querySelector("#noonday-enabled");
const previewNoondayButton = document.querySelector("#preview-noonday");
const complineControl = document.querySelector("#compline-enabled");
const previewComplineButton = document.querySelector("#preview-compline");
const feastLinksControl = document.querySelector("#feast-links-enabled");
const feastBrowser = document.querySelector("#feast-browser");
const feastList = document.querySelector("#feast-list");
const feastListStatus = document.querySelector("#feast-list-status");
const browseFeastDaysButton = document.querySelector("#browse-feast-days");
const closeFeastBrowserButton = document.querySelector("#close-feast-browser");
const readerMenu = document.querySelector("#reader-menu");
const openReaderButton = document.querySelector("#open-reader-button");
const shareButton = document.querySelector("#share-button");
const shareStatus = document.querySelector("#share-status");
const installTooltip = document.querySelector("#install-tooltip");
const appVersion = document.querySelector("#app-version");
const canonicalUrl = document.querySelector('link[rel="canonical"]')?.href || window.location.href;
// Accessing the storage object itself can throw in private browsers.
function browserStorage(name) {
  const fallback = new Map();
  return {
    hasTemporaryChoices: () => fallback.size > 0,
    getItem(key) {
      if (fallback.has(key)) return fallback.get(key);
      try { return window[name].getItem(key); } catch { return null; }
    },
    setItem(key, value) {
      try {
        window[name].setItem(key, value);
        fallback.delete(key);
      } catch {
        fallback.set(key, String(value));
      }
    },
  };
}
// Analytics and reminders distinguish a temporary choice from a saved one.
function directStorage(name) {
  return {
    getItem: key => window[name].getItem(key),
    setItem: (key, value) => window[name].setItem(key, value),
    removeItem: key => window[name].removeItem(key),
  };
}
const persistentStore = directStorage("localStorage");
const localStore = browserStorage("localStorage");
const sessionStore = browserStorage("sessionStorage");
const setupPage = document.querySelector("main#first-open");
const setup = offerFirstOpen({
  storage: persistentStore,
  page: setupPage,
  session: directStorage("sessionStorage"),
  worker: navigator.serviceWorker,
  onExit: finishSetup,
});
reader.hidden = setupPage?.hidden === false;
const prayerSchedule = bindPrayerReminderSettings({
  controls: prayerReminderControls,
  button: createPrayerRemindersButton,
  status: prayerReminderStatus,
  importHelp: prayerImportHelp,
  storage: persistentStore,
  appUrl: canonicalUrl,
});
const installedPwa = window.matchMedia("(display-mode: standalone)").matches
  || window.matchMedia("(display-mode: fullscreen)").matches
  || window.navigator.standalone === true;
document.documentElement.classList.toggle("installed-pwa", installedPwa);
if (installedPwa) document.documentElement.dataset.standalone = "";

function isAppleTouchDevice() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

// iOS 27 can keep a home-screen bookmark's old black-translucent chrome even
// after the page updates. Sliding a fixed panel once flips WebKit out of the
// wide top scroll-edge blur; leaving the panel off-screen holds that state.
function kickIosPwaTopBlur() {
  if (!installedPwa || !isAppleTouchDevice() || !document.body) return;
  if (document.querySelector(".ios-pwa-blur-panel")) return;

  const cover = document.createElement("div");
  cover.className = "ios-pwa-blur-cover";
  cover.setAttribute("aria-hidden", "true");
  const panel = document.createElement("div");
  panel.className = "ios-pwa-blur-panel";
  panel.setAttribute("aria-hidden", "true");
  document.body.append(cover, panel);
  void panel.offsetWidth;

  requestAnimationFrame(() => {
    cover.classList.add("is-on");
    panel.classList.add("is-in");
    window.setTimeout(() => {
      cover.classList.remove("is-on");
      panel.classList.remove("is-in");
    }, 450);
  });
}
const installTooltipMedia = window.matchMedia("(max-width: 767px), (hover: none) and (pointer: coarse)");
let installTooltipDismissed = sessionStore.getItem(INSTALL_TOOLTIP_SESSION_KEY) === "true";
function syncInstallTooltip() {
  document.documentElement.classList.toggle("install-tooltip-active", setupPage?.hidden !== false && !installedPwa && installTooltipMedia.matches && !installTooltipDismissed);
}
syncInstallTooltip();
const previousControl = document.querySelector("#previous-control");
const centerControl = document.querySelector("#center-control");
const nextControl = document.querySelector("#next-control");
const readerControls = [previousControl, centerControl, nextControl];
let state = createState();
let bundle = null;
let collects = null;
let deferredInstall = null;
let pointerStart = null;
let pointerActivated = false;
let suppressReadingTap = false;
let lastFocusedHtml = null;
let displayedDate = null;
let pendingLastPage = null;
let pendingDay = null;
let prayerLayout = null;
let lordsPrayerLayout = null;
let timedOfficeLayout = null;
let scriptureLayout = null;
/** @type {Map<string, { pages: string[], pageHeadings?: (string|null)[] }>} fitted scripture pages */
const scripturePageCache = new Map();

function effectivePsalmDisplayMode() {
  // Scripture body is morning/evening only — never combined morning+evening.
  // Overview grouping still follows the stored Psalm display preference.
  if (scriptureMode && scriptureMode !== "off") return "by-time-of-day";
  return psalmDisplayMode;
}

function scripturePsalmCacheScope() {
  if (effectivePsalmDisplayMode() === "by-time-of-day") {
    return currentPsalmOffice() === "evening" ? "evening" : "morning";
  }
  return "together";
}

function currentPsalmOffice() {
  return (state.focus && activePsalmOffice) || simpleOfficePreview || psalmOfficeAt();
}

function scripturePageCacheKey(date, focus, mode = scriptureMode) {
  const psalmScope = focus === "PS" ? `:${scripturePsalmCacheScope()}` : "";
  return `${date}:${focus}:${mode}${psalmScope}`;
}

function rememberScripturePages(date, focus, pages, pageHeadings = null) {
  if (!date || !focus || !pages?.length) return;
  scripturePageCache.set(scripturePageCacheKey(date, focus), { pages, pageHeadings });
}

function cachedScripturePages(date, focus) {
  return scripturePageCache.get(scripturePageCacheKey(date, focus)) || null;
}
let observedDeviceSize = "";
let activeLocalDate = null;
let activePsalmOffice = null;
let activeService = "daily";
let prayerFormat = "simple";
let fullOfficeContent = null;
let fullOfficeLoad = null;
let fullOfficeHydration = null;
let fullOfficeHydrated = false;
let fullOfficeError = null;
let fullOfficeOfflineError = null;
let fullOfficeOfflineState = "idle";
let fullOfficePreview = null;
let fullOfficePreviewMarker = null;
let simpleOfficePreview = null;
let simpleOfficePreviewMarker = null;
const fullOfficeDocumentCache = new Map();
let noondayPreview = false;
let noondayPreviewMarker = null;
let complinePreview = false;
let complinePreviewMarker = null;
let lastVerticalKey = null;
let lastVerticalKeyAt = -Infinity;
let loadAttempt = 0;
const readingPackLoader = createReadingPackLoader({
  indexUrl: PACK_INDEX_URL,
  packUrl: PACK_URL,
  parseBundle,
});
const scripturePackLoader = createScripturePackLoader({
  urls: {
    engwebp: SCRIPTURE_PACK_URLS.engwebp.href,
    "eng-kjv": SCRIPTURE_PACK_URLS["eng-kjv"].href,
  },
});
const dailyOfficeLoader = createDailyOfficeDayLoader({
  indexUrl: FULL_OFFICE_URLS.index,
  packUrl: FULL_OFFICE_URLS.pack,
  riteTwoUrl: FULL_OFFICE_URLS.riteTwo,
});

function invalidateLayouts() {
  prayerLayout = null;
  lordsPrayerLayout = null;
  timedOfficeLayout = null;
  scriptureLayout = null;
  scripturePageCache.clear();
}

const themeContext = {
  root: document.documentElement,
  controls: themeControls,
  meta: document.querySelector('meta[name="theme-color"]'),
  statusBarMeta: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'),
  storage: localStore,
  media: window.matchMedia("(prefers-color-scheme: dark)"),
  styles: window.getComputedStyle.bind(window),
};
const feastLinksContext = { control: feastLinksControl, storage: localStore };
const psalmContext = { controls: psalmControls, storage: localStore };
const scriptureContext = { controls: scriptureControls, storage: localStore };
const noondayContext = { control: noondayControl, storage: localStore };
const complineContext = { control: complineControl, storage: localStore };
const prayerFormatContext = { controls: prayerFormatControls, storage: localStore };
const psalmBoundary = createPsalmBoundaryTimer({
  onBoundary: now => refreshAt(now, false),
});
const noondayBoundary = createNoondayBoundaryTimer({
  onBoundary: now => refreshAt(now, false),
});
const complineBoundary = createComplineBoundaryTimer({
  onBoundary: now => refreshAt(now, false),
});

initializeTheme(themeContext);
bindReadingFont({
  root: document.documentElement,
  controls: document.querySelectorAll('input[name="reading-font"]'),
  storage: localStore,
});
initializeFeastLinks(feastLinksContext);
appVersion.textContent = appVersionLabel();
let psalmDisplayMode = initializePsalmPreference(psalmContext);
psalmBoundary.setMode("by-time-of-day");
let scriptureMode = initializeScripturePreference(scriptureContext);
let scripturePackFailed = false;
let noondayEnabled = initializeNoondayPreference(noondayContext);
let complineEnabled = initializeComplinePreference(complineContext);
prayerFormat = initializePrayerFormatPreference(prayerFormatContext);
// The selected edition can render while the other downloads for offline use.
// The loader shares any request already in progress.
loadSelectedScripture();
scripturePackLoader.prefetchAll();
prayerSchedule.setNoondayEnabled(noondayEnabled);
prayerSchedule.setComplineEnabled(complineEnabled);

function scheduleAt(date = new Date()) {
  return scheduledServiceAt(date, {
    format: prayerFormat,
    noondayEnabled,
    complineEnabled,
  });
}

const initialServiceTime = new Date();
activeService = scheduleAt(initialServiceTime);
syncNoondayPreviewButton(initialServiceTime);
syncComplinePreviewButton(initialServiceTime);
noondayBoundary.setEnabled(true, initialServiceTime);
complineBoundary.setEnabled(true, initialServiceTime);
const timedOfficeOnboarding = createTimedOfficeOnboardingController({
  document,
  storage: sessionStore,
  getEnabled: office => office === "noonday" ? noondayEnabled : complineEnabled,
  canOfferAutomatically: () => setup.legacy && settingsPage.hidden && !fullOfficePreview && !simpleOfficePreview && !noondayPreview && !complinePreview,
  enableOffice: enableTimedOffice,
});
let initialTimedOfficeOfferConsumed = false;

function offerInitialTimedOfficeOnboarding() {
  if (!setup.legacy || initialTimedOfficeOfferConsumed) return false;
  initialTimedOfficeOfferConsumed = true;
  return timedOfficeOnboarding.offerAutomatic(initialServiceTime);
}

function hasFullOfficeDate(date) {
  const context = fullOfficeContent?.appointments.contexts[date];
  if (!context) return false;
  return [context.morning_key, context.evening_key].every(key => (
    fullOfficeContent.appointments.appointments[key]
    || fullOfficeContent.appointments.eves[key]
  ));
}

function serviceWithContentFallback(service, date = localIsoDate()) {
  return isFullOfficeService(service) && !hasFullOfficeDate(date) ? "daily" : service;
}

function fullOfficeMarkerAt(date = new Date()) {
  return `${localIsoDate(date)}:${officePeriodAt(date)}`;
}

function syncPrayerFormatStatus() {
  if (fullOfficeLoad) {
    prayerFormatStatus.hidden = false;
    prayerFormatStatus.textContent = "Preparing the Traditional Rite II offices…";
    retryFullOfficeButton.hidden = true;
    return;
  }
  if (fullOfficeError) {
    prayerFormatStatus.hidden = false;
    prayerFormatStatus.textContent = "Traditional Prayer is temporarily unavailable. Simple Prayer will remain active.";
    retryFullOfficeButton.hidden = false;
    return;
  }
  if (fullOfficeOfflineState === "preparing") {
    prayerFormatStatus.hidden = false;
    prayerFormatStatus.textContent = "Traditional Prayer is active; finishing its offline copy…";
    retryFullOfficeButton.hidden = true;
    return;
  }
  if (fullOfficeOfflineError) {
    prayerFormatStatus.hidden = false;
    prayerFormatStatus.textContent = "Traditional Prayer is active online, but its offline copy could not be completed.";
    retryFullOfficeButton.hidden = false;
    return;
  }
  prayerFormatStatus.hidden = true;
  prayerFormatStatus.textContent = "";
  retryFullOfficeButton.hidden = true;
}

// A pending swipe may warm the cache, but only an explicit preparation
// of the selected office can change its availability in Settings.
async function loadOfficeDate(date, requestCache) {
  const partial = await dailyOfficeLoader.loadDay(date, { requestCache });
  if (fullOfficeContent) mergeDailyOfficeContent(fullOfficeContent, partial);
  else fullOfficeContent = partial;
  fullOfficeDocumentCache.clear();
  return fullOfficeContent;
}

async function ensureFullOfficeContentForDate(date, { forceRefresh = false } = {}) {
  if (hasFullOfficeDate(date) && !forceRefresh) return fullOfficeContent;
  const load = loadOfficeDate(date, forceRefresh || fullOfficeError ? "reload" : "default");
  fullOfficeLoad = load;
  fullOfficeError = null;
  fullOfficeOfflineError = null;
  if (forceRefresh) fullOfficeHydrated = false;
  syncPrayerFormatStatus();
  try {
    return await load;
  } catch (error) {
    if (fullOfficeLoad === load) fullOfficeError = error;
    return null;
  } finally {
    if (fullOfficeLoad === load) {
      fullOfficeLoad = null;
      syncPrayerFormatStatus();
    }
  }
}

function beginFullOfficeHydration(today) {
  if (fullOfficeHydrated) return Promise.resolve(fullOfficeContent);
  if (fullOfficeHydration) return fullOfficeHydration;
  fullOfficeOfflineError = null;
  fullOfficeOfflineState = "preparing";
  syncPrayerFormatStatus();
  fullOfficeHydration = loadAroundToday(dailyOfficeLoader, today, {
    onDay: (date, partial) => {
      if (fullOfficeContent) mergeDailyOfficeContent(fullOfficeContent, partial);
      else fullOfficeContent = partial;
      fullOfficeDocumentCache.clear();
      if (dateWithOffset(localIsoDate(), state.offset) === date && bundle && collects) render();
    },
  }).then(async completeContent => {
    if (completeContent) {
      fullOfficeContent = completeContent;
      fullOfficeHydrated = true;
      fullOfficeDocumentCache.clear();
      if (bundle && collects) render();
    }
    try {
      const offlineReady = await cacheFullOfficeForOfflineUse();
      fullOfficeOfflineState = offlineReady ? "ready" : "unsupported";
    } catch (error) {
      fullOfficeOfflineState = "error";
      fullOfficeOfflineError = error;
    }
    return fullOfficeContent;
  }).catch(error => {
    fullOfficeOfflineState = "error";
    fullOfficeOfflineError = error;
    return fullOfficeContent;
  }).finally(() => {
    fullOfficeHydration = null;
    syncPrayerFormatStatus();
  });
  return fullOfficeHydration;
}

function prepareFullOffice(date = new Date()) {
  if (prayerFormat !== "full") return;
  const today = localIsoDate(date);
  ensureFullOfficeContentForDate(dateWithOffset(today, state.offset)).then(content => {
    if (bundle && collects) render();
    if (!content) return;
    beginFullOfficeHydration(today);
  });
}

function fullOfficeDocument(service, date) {
  const cacheKey = `${service}:${date}`;
  if (fullOfficeDocumentCache.has(cacheKey)) return fullOfficeDocumentCache.get(cacheKey);
  const day = bundle?.dates.get(date);
  const collect = resolvePrayer(collects, day);
  if (!day || !collect || !hasFullOfficeDate(date)) return null;
  const document = composeDailyOffice({
    service,
    date,
    day,
    collect,
    riteTwo: fullOfficeContent.riteTwo,
    psalter: fullOfficeContent.psalter,
    appointments: fullOfficeContent.appointments,
  });
  fullOfficeDocumentCache.set(cacheKey, document);
  while (fullOfficeDocumentCache.size > 8) {
    fullOfficeDocumentCache.delete(fullOfficeDocumentCache.keys().next().value);
  }
  return document;
}

function syncNoondayPreviewButton(date = new Date()) {
  previewNoondayButton.hidden = !shouldShowNoondayPreview(date, noondayEnabled);
}

function syncComplinePreviewButton(date = new Date()) {
  previewComplineButton.hidden = !shouldShowComplinePreview(date, complineEnabled);
}

function exitNoondayPreview(now = new Date()) {
  if (!noondayPreview) return;
  noondayPreview = false;
  noondayPreviewMarker = null;
  activateService(scheduleAt(now));
}

function exitComplinePreview(now = new Date()) {
  if (!complinePreview) return;
  complinePreview = false;
  complinePreviewMarker = null;
  activateService(scheduleAt(now));
}

function exitFullOfficePreview(now = new Date()) {
  if (!fullOfficePreview) return;
  fullOfficePreview = null;
  fullOfficePreviewMarker = null;
  activateService(scheduleAt(now));
}

function exitSimpleOfficePreview(now = new Date()) {
  if (!simpleOfficePreview) return;
  simpleOfficePreview = null;
  simpleOfficePreviewMarker = null;
  activateService(scheduleAt(now));
}

function setSettingsOpen(open) {
  if (open) {
    cancelDayChange();
    fullOfficePreviewController.cancel();
    if (fullOfficePreviewMarker !== localIsoDate()) exitFullOfficePreview();
    exitSimpleOfficePreview();
    exitNoondayPreview();
    exitComplinePreview();
    syncNoondayPreviewButton();
    syncComplinePreviewButton();
    syncPrayerFormatStatus();
  }
  document.documentElement.classList.toggle("settings-open", open);
  settingsPage.hidden = !open;
  reader.hidden = open;
  invalidateLayouts();
  setFeastBrowserOpen(false, { focus: false, scroll: false });
  if (open) {
    window.scrollTo({ top: 0, behavior: "auto" });
    openReaderButton.focus({ preventScroll: true });
    return;
  }
  render();
  readerMenu.focus({ preventScroll: true });
}

syncPrayerFormatStatus();
prepareFullOffice(initialServiceTime);

const feastDateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function renderFeastList() {
  const today = localIsoDate();
  feastList.replaceChildren();
  if (!bundle) {
    feastListStatus.textContent = "Feast days will appear when the readings finish loading.";
    return;
  }

  const days = upcomingFeastDays(bundle, today);
  const fragment = document.createDocumentFragment();
  let yearItems = null;
  let activeYear = null;
  for (const day of days) {
    const year = day.date.slice(0, 4);
    if (year !== activeYear) {
      activeYear = year;
      const group = document.createElement("section");
      const heading = document.createElement("h3");
      yearItems = document.createElement("div");
      heading.className = "feast-year-title";
      heading.id = `feast-year-${year}`;
      heading.textContent = year;
      yearItems.className = "feast-year-items";
      group.className = "feast-year-group";
      group.setAttribute("aria-labelledby", heading.id);
      group.append(heading, yearItems);
      fragment.append(group);
    }

    const button = document.createElement("button");
    const iconFrame = document.createElement("span");
    const dateLabel = document.createElement("span");
    const time = document.createElement("time");
    const copy = document.createElement("span");
    const title = document.createElement("strong");
    const detail = document.createElement("span");
    const arrow = document.createElement("span");
    button.className = "feast-list-item";
    button.type = "button";
    button.dataset.feastDate = day.date;
    iconFrame.className = "feast-list-icon";
    iconFrame.setAttribute("aria-hidden", "true");
    const iconPath = calendarEventIconAssetPath(bundle.dates.get(day.date));
    if (iconPath) {
      const icon = document.createElement("img");
      icon.src = new URL(iconPath, import.meta.url).href;
      icon.alt = "";
      icon.draggable = false;
      icon.decoding = "async";
      icon.loading = "lazy";
      iconFrame.append(icon);
    }
    dateLabel.className = "feast-list-date";
    time.dateTime = day.date;
    time.textContent = `${day.date === today ? "Today · " : ""}${feastDateFormatter.format(new Date(`${day.date}T12:00:00Z`))}`;
    copy.className = "feast-list-copy";
    title.textContent = day.title;
    detail.textContent = `${day.kind} · ${day.season}`;
    arrow.className = "feast-list-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "→";
    dateLabel.append(time);
    copy.append(title, detail);
    button.append(iconFrame, dateLabel, copy, arrow);
    yearItems.append(button);
  }
  feastList.append(fragment);
  feastListStatus.textContent = days.length
    ? `Showing ${days.length} upcoming dates through ${days.at(-1).date.slice(0, 4)}.`
    : "There are no more feast days in the installed calendar pack.";
}

function setFeastBrowserOpen(open, { focus = true, scroll = true } = {}) {
  settingsPage.classList.toggle("feast-browser-open", open);
  feastBrowser.hidden = !open;
  if (open) renderFeastList();
  if (scroll) window.scrollTo({ top: 0, behavior: "auto" });
  if (focus) (open ? closeFeastBrowserButton : browseFeastDaysButton).focus({ preventScroll: true });
}

function deviceSize() {
  return `${deviceScreen.clientWidth}x${deviceScreen.clientHeight}`;
}

function matchingPrayerLayout(view) {
  if (view.focus === "LORDS_PRAYER") return null;
  if (view.service !== "daily" || prayerLayout?.date !== view.date || prayerLayout.deviceSize !== deviceSize()) return null;
  return prayerLayout;
}

function matchingLordsPrayerLayout(view) {
  if (view.service !== "daily" || view.focus !== "LORDS_PRAYER") return null;
  if (lordsPrayerLayout?.date !== view.date || lordsPrayerLayout.deviceSize !== deviceSize()) return null;
  return lordsPrayerLayout;
}

function measuredTimedOfficePages(view) {
  if (!["morning", "evening", "noonday", "compline"].includes(view.service)
    || timedOfficeLayout?.date !== view.date
    || timedOfficeLayout.service !== view.service
    || timedOfficeLayout.deviceSize !== deviceSize()) return {};
  return { [timedOfficeLayout.focus]: timedOfficeLayout.pages };
}

function matchingTimedOfficeLayout(view) {
  return measuredTimedOfficePages(view)[view.focus] ? timedOfficeLayout : null;
}

function measuredScripturePages(view) {
  if (view.service !== "daily"
    || !["PS", "OT", "NT", "GS"].includes(view.focus)
    || scriptureLayout?.date !== view.date
    || scriptureLayout.focus !== view.focus
    || (view.focus === "PS" && scriptureLayout.psalmScope !== scripturePsalmCacheScope())
    || scriptureLayout.deviceSize !== deviceSize()) return {};
  return { [scriptureLayout.focus]: scriptureLayout.pages };
}

function matchingScriptureLayout(view) {
  return measuredScripturePages(view)[view.focus] ? scriptureLayout : null;
}

function resetForNewLocalDate(date = new Date()) {
  const currentDate = localIsoDate(date);
  if (activeLocalDate === null) {
    activeLocalDate = currentDate;
    return false;
  }
  const nextState = stateAfterDateChange(state, activeLocalDate, currentDate);
  if (nextState === state) return false;
  cancelDayChange();
  activeLocalDate = currentDate;
  state = nextState;
  invalidateLayouts();
  return true;
}

function scripturePackForMode(mode = scriptureMode) {
  const edition = editionForMode(mode);
  return edition ? scripturePackLoader.getCached(edition) : null;
}

async function loadSelectedScripture(options) {
  const edition = editionForMode(scriptureMode);
  scripturePackFailed = false;
  if (!edition || scripturePackLoader.getCached(edition)) return;
  const pack = await scripturePackLoader.loadEdition(edition, options).catch(() => null);
  if (edition !== editionForMode(scriptureMode)) return;
  scripturePackFailed = !pack;
  if (screen.querySelector(".scripture-unavailable-note")) render();
}

function retryScripture() {
  if (!scripturePackFailed) return;
  loadSelectedScripture({ reload: true });
  if (screen.querySelector(".scripture-unavailable-note")) render();
}

window.addEventListener("online", retryScripture);

function withScripture(view) {
  if (!view || view.error) return view;
  const pack = scripturePackForMode();
  const options = {
    scriptureMode,
    pack,
    packFailed: scripturePackFailed,
    psalmDisplayMode: effectivePsalmDisplayMode(),
    psalmOffice: currentPsalmOffice(),
  };
  if (view.service === "daily") {
    let next = applyScriptureToSimpleView(view, options);
    if (!next.scripturePages) return next;
    const scripturePages = { ...next.scripturePages };
    for (const key of Object.keys(scripturePages)) {
      const cached = cachedScripturePages(next.date, key);
      if (!cached?.pages?.length || scripturePages[key].unavailable) continue;
      scripturePages[key] = {
        ...scripturePages[key],
        pages: cached.pages,
        pageHeadings: cached.pageHeadings ?? scripturePages[key].pageHeadings,
      };
    }
    if (
      scriptureLayout
      && scriptureLayout.date === next.date
      && scriptureLayout.focus === next.focus
      && (next.focus !== "PS" || scriptureLayout.psalmScope === scripturePsalmCacheScope())
      && next.scripturePages?.[next.focus]
      && !next.scripturePages[next.focus].unavailable
    ) {
      scripturePages[next.focus] = {
        ...scripturePages[next.focus],
        pages: scriptureLayout.pages,
        pageHeadings: scriptureLayout.pageHeadings ?? scripturePages[next.focus].pageHeadings,
      };
    }
    return { ...next, scripturePages };
  }
  if (view.service === "morning" || view.service === "evening") {
    let office = applyScriptureToTimedOffice(view.office, options);
    if (
      timedOfficeLayout
      && timedOfficeLayout.date === view.date
      && timedOfficeLayout.service === view.service
      && timedOfficeLayout.focus === view.focus
      && office?.sections?.[view.focus]?.scriptureVerses
    ) {
      office = {
        ...office,
        sections: {
          ...office.sections,
          [view.focus]: {
            ...office.sections[view.focus],
            pages: timedOfficeLayout.pages,
            pageHeadings: timedOfficeLayout.pageHeadings
              ?? office.sections[view.focus].pageHeadings,
          },
        },
      };
    }
    return { ...view, office, [view.service]: office };
  }
  return view;
}

function remapFocusAfterScriptureChange() {
  if (!bundle || !collects) return;
  const view = currentView();
  const counts = focusPageCounts(view, {
    ...measuredTimedOfficePages(view),
    ...measuredScripturePages(view),
  });
  if (state.focus && counts[state.focus] != null) {
    state = {
      ...state,
      focusPage: Math.min(state.focusPage || 0, Math.max(0, counts[state.focus] - 1)),
    };
  }
  render();
}

function currentView() {
  const now = new Date();
  const today = localIsoDate(now);
  const requestedService = requestedServiceAt(now);
  const selectedDate = dateWithOffset(today, state.offset);
  const service = serviceWithContentFallback(requestedService, selectedDate);
  if (service !== activeService) activateService(service);
  const viewOptions = {
    service,
    officeDocument: isFullOfficeService(service)
      ? fullOfficeDocument(service, selectedDate)
      : null,
    noondayPreviewRelation: noondayPreview ? noondayPreviewRelation(now) : null,
    complinePreviewRelation: complinePreview ? complinePreviewRelation(now) : null,
  };
  const baseView = withScripture(model(bundle, state, today, collects, viewOptions));
  const prayer = matchingPrayerLayout(baseView);
  if (prayer) {
    return withScripture(model(bundle, state, today, collects, {
      ...viewOptions,
      prayerPages: prayer.pages,
    }));
  }
  const layout = matchingTimedOfficeLayout(baseView);
  if (layout) {
    const pageOption = isFullOfficeService(service)
      ? "officePages"
      : service === "compline"
        ? "complinePages"
        : "noondayPages";
    return withScripture(model(bundle, state, today, collects, {
      ...viewOptions,
      [pageOption]: { [baseView.focus]: layout.pages },
    }));
  }
  return baseView;
}

function readingCommonOffice(date) {
  return state.focus && (activeService === "daily" || isFullOfficeService(activeService)) && activeLocalDate === localIsoDate(date);
}

function requestedServiceAt(date = new Date()) {
  if (readingCommonOffice(date)) return activeService;
  return fullOfficePreview || (simpleOfficePreview
    ? "daily"
    : noondayPreview
      ? "noonday"
      : complinePreview
        ? "compline"
        : scheduleAt(date));
}

function paint(view) {
  reader.classList.toggle("focus-mode", Boolean(view.focus));
  reader.dataset.liturgicalColor = liturgicalColor(view);
  const feastLinksEnabled = feastLinksControl.checked;
  const psalmOffice = currentPsalmOffice();
  const previousArtStack = screen.querySelector(".pixel-art-stack");
  const html = screenHtml(view, {
    feastLinksEnabled,
    // Overview grouping follows Together / by-time preference; scripture attach
    // separately office-scopes Psalm body text when a translation is on.
    psalmDisplayMode,
    psalmOffice,
  });
  // Replacing identical text nodes destroys the browser's selection.
  if (view.focus && html === lastFocusedHtml && hasReadingSelection()) return false;
  lastFocusedHtml = view.focus ? html : null;
  screen.innerHTML = html;
  if (displayedDate !== view.date) screen.scrollTop = 0;
  displayedDate = view.date;
  const loadingService = fullOfficeLoadingService({
    focus: view.focus,
    requestedService: requestedServiceAt(),
    hasContent: hasFullOfficeDate(view.date),
    loading: Boolean(fullOfficeLoad),
  });
  reader.classList.toggle("full-office-loading-active", Boolean(loadingService));
  if (loadingService) {
    screen.insertAdjacentHTML("beforeend", fullOfficeLoadingHtml(loadingService));
  }
  activeService = view.service || "daily";
  activePsalmOffice = view.service === "daily" ? psalmOffice : null;
  const layout = matchingLordsPrayerLayout(view)
    || matchingScriptureLayout(view)
    || matchingPrayerLayout(view)
    || matchingTimedOfficeLayout(view);
  if (layout?.fontSize) {
    const text = view.focus === "LORDS_PRAYER"
      ? screen.querySelector(".lords-prayer-text")
      : ["PS", "OT", "NT", "GS"].includes(view.focus)
        ? screen.querySelector(".scripture-lesson-text")
        : screen.querySelector(".prayer-text");
    text?.style.setProperty("font-size", `${layout.fontSize}px`);
  }
  paintPixelArtStack(screen, view, previousArtStack);
  controlModel(view).forEach((control, index) => {
    const button = readerControls[index];
    button.disabled = Boolean(loadingService);
    button.dataset.event = control.event;
    if (button === centerControl) button.querySelector("span").textContent = control.label;
    button.setAttribute("aria-label", control.label);
  });
  return true;
}

function appendMeasuredContent(probe, candidate) {
  const startsWithEllipsis = candidate.startsWith("...");
  const endsWithEllipsis = candidate.endsWith("...");
  const start = startsWithEllipsis ? 3 : 0;
  const end = endsWithEllipsis ? -3 : undefined;
  const content = candidate.slice(start, end);
  const nodes = [];
  if (startsWithEllipsis) {
    const prefix = document.createElement("span");
    prefix.className = "continuation-ellipsis";
    prefix.textContent = "...";
    nodes.push(prefix);
  }
  nodes.push(document.createTextNode(content));
  if (endsWithEllipsis) {
    const suffix = document.createElement("span");
    suffix.className = "continuation-ellipsis";
    suffix.textContent = "...";
    nodes.push(suffix);
  }
  probe.replaceChildren(...nodes);
}

function largestWholePrayerFont(
  probe,
  prayer,
  availableHeight,
  preferredFontSize,
  renderCandidate = appendMeasuredContent,
  minimumFontSize = Math.min(16, preferredFontSize),
  allowGrow = true,
) {
  const floor = Math.min(minimumFontSize, preferredFontSize);
  const grownCeiling = Math.max(Math.floor(preferredFontSize), Math.min(36, Math.floor(availableHeight / 2)));
  const maximumFontSize = allowGrow ? grownCeiling : Math.floor(preferredFontSize);
  for (let fontSize = maximumFontSize; fontSize >= floor; fontSize -= 1) {
    probe.style.fontSize = `${fontSize}px`;
    renderCandidate(probe, prayer);
    if (probe.scrollHeight <= availableHeight + 0.5) return fontSize;
  }
  return null;
}

function renderTimedOfficeCandidate(probe, candidate, hasNumberedVerses) {
  if (hasNumberedVerses) probe.innerHTML = numberedLiturgicalTextHtml(candidate);
  else probe.innerHTML = timedOfficeTextHtml(candidate);
}

function createMeasurementProbe(text, textStyle, width) {
  const probe = text.cloneNode(false);
  probe.classList.add("prayer-measure");
  probe.style.width = `${width}px`;
  probe.style.fontFamily = textStyle.fontFamily;
  deviceScreen.append(probe);
  return probe;
}

function measuredTimedOfficeTextArea(focus, text, focusStyle, reservedFooterHeight) {
  const focusRect = focus.getBoundingClientRect();
  const textRect = text.getBoundingClientRect();
  return {
    height: timedOfficeAvailableHeight({
      focusBottom: focusRect.bottom,
      paddingBottom: parseFloat(focusStyle.paddingBottom),
      textTop: textRect.top,
      reservedFooterHeight,
    }),
    width: textRect.width,
  };
}

function measuredTimedOfficeTextAreas(
  focus,
  text,
  section,
  focusStyle,
  isPsalm,
  reservedFooterHeight,
  citation,
  scriptureHeading,
) {
  const scriptureMetadata = scriptureHeading
    ? [[".timed-office-scripture-heading", scriptureHeading, "focus-cite timed-office-scripture-heading"]]
    : [];
  const metadata = section.heading
    ? [
      [".timed-office-section-title", section.heading, "timed-office-section-title"],
      [".noonday-subtitle", section.subtitle, "noonday-subtitle timed-office-section-subtitle"],
      [".focus-cite", citation, "focus-cite timed-office-section-cite"],
      ...scriptureMetadata,
    ]
    : [
      [".focus-cite", citation, `focus-cite${isPsalm ? " noonday-psalm-cite" : ""}`],
      [".noonday-subtitle", section.subtitle, "noonday-subtitle"],
      ...scriptureMetadata,
    ];
  const temporaryElements = [];
  const elements = metadata
    .filter(([, value]) => value)
    .map(([selector, value, className]) => {
      const existing = focus.querySelector(selector);
      if (existing) return existing;
      const element = document.createElement("span");
      element.className = className;
      element.textContent = value;
      element.style.visibility = "hidden";
      focus.insertBefore(element, text);
      temporaryElements.push(element);
      return element;
    });
  const originalDisplays = elements.map(element => element.style.display);
  const label = focus.querySelector(".label");
  const savedLabelText = label?.textContent;
  try {
    const firstPage = measuredTimedOfficeTextArea(
      focus,
      text,
      focusStyle,
      reservedFooterHeight,
    );
    elements.forEach(element => {
      element.style.display = "none";
    });
    if (label && citation && (section.numberedVerses || section.scriptureVerses)) {
      label.textContent = `${citation} (2/9)`;
    }
    return [
      firstPage,
      measuredTimedOfficeTextArea(focus, text, focusStyle, reservedFooterHeight),
    ];
  } finally {
    elements.forEach((element, index) => {
      element.style.display = originalDisplays[index];
    });
    if (label && savedLabelText != null) label.textContent = savedLabelText;
    temporaryElements.forEach(element => element.remove());
  }
}

function measuredTimedOfficeLayout(view) {
  const section = (view[view.service] || view.office || view.noonday || view.compline)?.sections?.[view.focus];
  const focus = screen.querySelector(".noonday-focus");
  const text = screen.querySelector(".noonday-text");
  if (!section?.pages || !focus || !text) return null;
  const isOpening = view.focus?.endsWith("_OPENING");
  const isConclusion = view.focus?.endsWith("_CONCLUSION");
  const scripturePresentation = scriptureCitationPresentation(section.footnote);

  let temporaryResponse = null;
  if (section.response && !focus.querySelector(".noonday-response")) {
    temporaryResponse = document.createElement("span");
    temporaryResponse.className = "noonday-response";
    temporaryResponse.textContent = section.response;
    temporaryResponse.style.visibility = "hidden";
    focus.append(temporaryResponse);
  }
  let temporaryScriptureCitation = null;
  const renderedScriptureCitation = focus.querySelector(
    ".timed-office-scripture-heading, .timed-office-scripture-footnote",
  );
  const reserveScriptureCitation = scripturePresentation === "footnote" || isConclusion;
  if (reserveScriptureCitation && section.footnote && !renderedScriptureCitation) {
    temporaryScriptureCitation = document.createElement("span");
    temporaryScriptureCitation.className = `focus-cite timed-office-scripture-${scripturePresentation}`;
    temporaryScriptureCitation.textContent = scripturePresentation === "footnote"
      ? `– ${section.footnote}`
      : section.footnote;
    temporaryScriptureCitation.style.visibility = "hidden";
    focus.append(temporaryScriptureCitation);
  }

  const focusStyle = getComputedStyle(focus);
  const textStyle = getComputedStyle(text);
  const reservedFooterElements = [
    ...focus.querySelectorAll(".noonday-response"),
    ...focus.querySelectorAll(".timed-office-scripture-footnote"),
    ...(temporaryScriptureCitation ? [temporaryScriptureCitation] : []),
  ];
  const reservedFooterHeight = reservedFooterElements.reduce((total, element) => {
    const style = getComputedStyle(element);
    return total
      + element.getBoundingClientRect().height
      + parseFloat(style.marginTop || 0)
      + parseFloat(style.marginBottom || 0);
  }, 0);
  const isPsalm = /_PSALMS?$/.test(view.focus || "");
  const hasNumberedVerses = usesNumberedVerseLayout(section, view.focus || "");
  const citation = view.focus?.endsWith("_PSALMS") || section.chapterHeadings ? null : section.citation;
  const scriptureHeading = isOpening && scripturePresentation === "heading"
    ? section.footnote
    : null;
  const hasFirstPageMetadata = Boolean(
    section.heading
    || section.subtitle
    || citation
    || scriptureHeading
  );
  const textAreas = hasFirstPageMetadata
    ? measuredTimedOfficeTextAreas(
      focus,
      text,
      section,
      focusStyle,
      isPsalm,
      reservedFooterHeight,
      citation,
      scriptureHeading,
    )
    : [measuredTimedOfficeTextArea(focus, text, focusStyle, reservedFooterHeight)];
  if (textAreas.some(area => area.height <= 0 || area.width <= 0)) {
    temporaryResponse?.remove();
    temporaryScriptureCitation?.remove();
    return null;
  }

  const probe = createMeasurementProbe(text, textStyle, textAreas[0].width);
  const renderCandidate = (element, candidate) => renderTimedOfficeCandidate(
    element,
    candidate,
    hasNumberedVerses,
  );
  try {
    const preferredFontSize = parseFloat(textStyle.fontSize);
    if (section.preservePages) return { pages: section.pages, fontSize: preferredFontSize };
    const pageHeights = textAreas.map(area => hasNumberedVerses
      ? Math.max(0, area.height - Math.ceil(preferredFontSize * 0.5))
      : area.height);

    probe.style.fontSize = `${preferredFontSize}px`;
    const fits = (candidate, pageIndex) => {
      renderCandidate(probe, candidate);
      return probe.scrollHeight <= pageHeights[Math.min(pageIndex, pageHeights.length - 1)];
    };
    const textPagesResult = section.scriptureVerses?.length
      ? paginateScriptureVersesByFit(section.scriptureVerses, fits)
      : null;
    const textPages = textPagesResult
      ? textPagesResult.pages
      : paginateTimedOfficeByFit(
        section.pageGroups || [{ text: section.text }],
        fits,
        { preserveNumberedCallResponse: hasNumberedVerses },
      );
    const pages = section.closingPage ? [...textPages, section.closingPage] : textPages;
    if (section.scriptureVerses?.length) {
      rememberScripturePages(view.date, view.focus, textPages, textPagesResult?.pageHeadings);
    }
    return {
      pages,
      pageHeadings: textPagesResult?.pageHeadings || null,
      fontSize: preferredFontSize,
    };
  } finally {
    probe.remove();
    temporaryResponse?.remove();
    temporaryScriptureCitation?.remove();
  }
}

function renderLordsPrayerCandidate(probe, html) {
  probe.innerHTML = html;
}

function measuredLordsPrayerLayout() {
  const focus = screen.querySelector(".prayer-focus");
  const text = screen.querySelector(".lords-prayer-text");
  const label = focus?.querySelector(".label");
  if (!focus || !text || !label) return null;

  const focusStyle = getComputedStyle(focus);
  const textStyle = getComputedStyle(text);
  const availableHeight = prayerAvailableHeight({
    focusHeight: focus.getBoundingClientRect().height,
    paddingTop: parseFloat(focusStyle.paddingTop),
    paddingBottom: parseFloat(focusStyle.paddingBottom),
    labelHeight: label.getBoundingClientRect().height,
    textMarginTop: parseFloat(textStyle.marginTop),
  });
  const textWidth = text.getBoundingClientRect().width;
  if (availableHeight <= 0 || textWidth <= 0) return null;

  const probe = createMeasurementProbe(text, textStyle, textWidth);
  try {
    const maximumFontSize = parseFloat(textStyle.fontSize);
    const html = prayerLineationHtml(LORDS_PRAYER_TEXT);
    const fontSize = largestWholePrayerFont(
      probe,
      html,
      availableHeight,
      maximumFontSize,
      renderLordsPrayerCandidate,
      12,
      false,
    );
    return { fontSize: fontSize ?? 12 };
  } finally {
    probe.remove();
  }
}

function measuredPrayerLayout(view) {
  const focus = screen.querySelector(".prayer-focus");
  const text = screen.querySelector(".prayer-text");
  const label = focus?.querySelector(".label");
  const feastAbout = focus?.querySelector(".feast-about-link");
  if (!focus || !text || !label) return null;

  const focusStyle = getComputedStyle(focus);
  const textStyle = getComputedStyle(text);
  const feastAboutStyle = feastAbout ? getComputedStyle(feastAbout) : null;
  const focusHeight = focus.getBoundingClientRect().height;
  const labelHeight = label.getBoundingClientRect().height;
  const availableHeight = prayerAvailableHeight({
    focusHeight,
    paddingTop: parseFloat(focusStyle.paddingTop),
    paddingBottom: parseFloat(focusStyle.paddingBottom),
    labelHeight,
    textMarginTop: parseFloat(textStyle.marginTop),
    feastLinkHeight: feastAbout?.getBoundingClientRect().height || 0,
    feastLinkMarginTop: feastAboutStyle ? parseFloat(feastAboutStyle.marginTop) : 0,
    feastLinkMarginBottom: feastAboutStyle ? parseFloat(feastAboutStyle.marginBottom) : 0,
  });
  const textWidth = text.getBoundingClientRect().width;
  if (availableHeight <= 0 || textWidth <= 0) return null;

  const probe = createMeasurementProbe(text, textStyle, textWidth);
  try {
    const maximumFontSize = parseFloat(textStyle.fontSize);
    const wholePrayerFont = largestWholePrayerFont(probe, view.prayer.text, availableHeight, maximumFontSize);
    if (wholePrayerFont !== null) return { pages: [view.prayer.text], fontSize: wholePrayerFont };

    probe.style.fontSize = `${maximumFontSize}px`;
    const pages = paginatePrayerByFit(view.prayer.text, candidate => {
      appendMeasuredContent(probe, candidate);
      return probe.scrollHeight <= availableHeight + 0.5;
    });
    return { pages, fontSize: maximumFontSize };
  } finally {
    probe.remove();
  }
}

function measuredScriptureSimpleLayout(view) {
  const built = view.scripturePages?.[view.focus];
  if (!built?.verses?.length || built.unavailable) return null;
  const focus = screen.querySelector(".prayer-focus, .reading.focus");
  const text = screen.querySelector(".scripture-lesson-text");
  if (!focus || !text) return null;

  const focusStyle = getComputedStyle(focus);
  const textStyle = getComputedStyle(text);
  const citationText = built.citation || view.values?.[view.focus] || "Citation";
  const temporary = [];
  let label = focus.querySelector(".label");
  let citation = focus.querySelector(".focus-cite");
  // Reserve first-page chrome (section label + citation) and continuation chrome
  // (citation-as-title label) even when measuring from the other page.
  if (!label) {
    label = document.createElement("span");
    label.className = "label";
    label.style.visibility = "hidden";
    focus.insertBefore(label, text);
    temporary.push(label);
  }
  if (!citation) {
    citation = document.createElement("span");
    citation.className = "focus-cite";
    citation.style.visibility = "hidden";
    focus.insertBefore(citation, text);
    temporary.push(citation);
  }
  const saved = {
    labelText: label.textContent,
    labelDisplay: label.style.display,
    citeText: citation.textContent,
    citeDisplay: citation.style.display,
  };
  const measure = () => measuredTimedOfficeTextArea(focus, text, focusStyle, 0);
  const sectionLabel = view.focus === "PS"
    ? `${currentPsalmOffice() === "evening" ? "Evening" : "Morning"} Psalms`
    : { OT: "Old Testament", NT: "New Testament", GS: "Gospel" }[view.focus] || "Reading";
  let textAreas;
  try {
    // Match the citation the painted page will show. A multi-chapter lesson
    // still shows it on page 1; measuring that page with the citation hidden
    // overstates the text height, and overflow:hidden then clips the last
    // lines. Those lines are not copied onto the next page.
    label.style.display = "";
    label.textContent = `${sectionLabel} (1/9)`;
    if (scripturePageShowsCitation({
      focus: view.focus,
      chapterHeadings: Boolean(built.chapterHeadings),
      page: 0,
    })) {
      citation.style.display = "";
      citation.textContent = citationText;
    } else {
      citation.style.display = "none";
    }
    const firstPage = measure();
    citation.style.display = "none";
    label.textContent = built.chapterHeadings
      ? "Psalm 119 (2/9)"
      : `${citationText} (2/9)`;
    const continuation = measure();
    textAreas = [firstPage, continuation];
  } finally {
    label.textContent = saved.labelText;
    label.style.display = saved.labelDisplay;
    citation.textContent = saved.citeText;
    citation.style.display = saved.citeDisplay;
    temporary.forEach(element => element.remove());
  }
  if (textAreas.some(area => area.height <= 0 || area.width <= 0)) return null;

  const preferredFontSize = parseFloat(textStyle.fontSize);
  const pageHeights = textAreas.map(area => Math.max(0, area.height - Math.ceil(preferredFontSize * 0.5)));
  const probe = createMeasurementProbe(text, textStyle, textAreas[0].width);
  probe.style.fontSize = `${preferredFontSize}px`;
  try {
    const { pages, pageHeadings } = paginateScriptureVersesByFit(built.verses, (candidate, pageIndex) => {
      probe.innerHTML = numberedLiturgicalTextHtml(candidate);
      return probe.scrollHeight <= pageHeights[Math.min(pageIndex, pageHeights.length - 1)];
    });
    return { pages, pageHeadings, fontSize: preferredFontSize };
  } finally {
    probe.remove();
  }
}

function render({ previousTimedOfficePages = null } = {}) {
  if (!bundle || !collects) return;
  resetForNewLocalDate();
  let view = currentView();
  if (!paint(view)) return;
  if (view.focus === "LORDS_PRAYER") {
    const layout = measuredLordsPrayerLayout();
    if (!layout?.fontSize) return;
    const previousLayout = lordsPrayerLayout;
    const fontChanged = previousLayout?.fontSize !== layout.fontSize;
    lordsPrayerLayout = { date: view.date, deviceSize: deviceSize(), ...layout };
    if (!fontChanged) return;
    view = currentView();
    paint(view);
    return;
  }
  const measuringPrayer = Boolean(view.focus === "PRAYER" && view.prayer);
  const measuringSimpleScripture = Boolean(
    view.service === "daily"
    && ["PS", "OT", "NT", "GS"].includes(view.focus)
    && view.scripturePages?.[view.focus]?.verses?.length
    && !view.scripturePages[view.focus].unavailable
    && !(
      scriptureLayout?.date === view.date
      && scriptureLayout.focus === view.focus
      && (view.focus !== "PS" || scriptureLayout.psalmScope === scripturePsalmCacheScope())
      && scriptureLayout.deviceSize === deviceSize()
      && cachedScripturePages(view.date, view.focus)?.pages?.length
    ),
  );
  const layout = measuringPrayer
    ? measuredPrayerLayout(view)
    : measuringSimpleScripture
      ? measuredScriptureSimpleLayout(view)
      : measuredTimedOfficeLayout(view);
  if (!layout?.pages.length) return;
  const enterFromEnd = pendingLastPage === state;
  pendingLastPage = null;
  const { pages } = layout;
  const section = measuringPrayer
    ? view.prayer
    : measuringSimpleScripture
      ? view.scripturePages[view.focus]
      : (view[view.service] || view.office || view.noonday || view.compline).sections[view.focus];
  const changed = pages.length !== section.pages.length || pages.some((page, index) => page !== section.pages[index]);
  const previousLayout = measuringPrayer
    ? prayerLayout
    : measuringSimpleScripture
      ? scriptureLayout
      : timedOfficeLayout;
  const fontChanged = previousLayout?.fontSize !== layout.fontSize;
  const measuredLayout = { date: view.date, deviceSize: deviceSize(), ...layout };
  if (measuringPrayer) prayerLayout = measuredLayout;
  else if (measuringSimpleScripture) {
    scriptureLayout = {
      focus: view.focus,
      psalmScope: view.focus === "PS" ? scripturePsalmCacheScope() : null,
      ...measuredLayout,
    };
    rememberScripturePages(view.date, view.focus, pages, measuredLayout.pageHeadings);
  } else {
    timedOfficeLayout = { service: view.service, focus: view.focus, ...measuredLayout };
  }
  if (!changed && !fontChanged && (!enterFromEnd || state.focusPage === pages.length - 1)) return;
  state.focusPage = remapFocusPageAfterLayout(
    state.focusPage,
    previousTimedOfficePages || section.pages,
    pages,
    section.closingPage,
    enterFromEnd,
  );
  view = currentView();
  paint(view);
}

function cancelDayChange() {
  pendingDay = null;
  dayStatus.hidden = true;
}

function dispatch(event, section) {
  cancelDayChange();
  if (!bundle || !collects) return;
  if (event === "TODAY") {
    exitFullOfficePreview();
    exitSimpleOfficePreview();
    exitNoondayPreview();
    exitComplinePreview();
  }
  if (resetForNewLocalDate()) return render();
  const view = currentView();
  const nextState = handle(state, event, {
    section,
    focusPageCounts: focusPageCounts(view, {
      ...measuredTimedOfficePages(view),
      ...measuredScripturePages(view),
    }),
    focusOrder: view.focusOrder,
  });
  if (nextState === state) return;
  const targetDate = dateWithOffset(localIsoDate(), nextState.offset);
  const requestedService = requestedServiceAt();
  const needsReadings = !bundle.dates.has(targetDate);
  const needsFullOffice = nextState.offset !== state.offset && isFullOfficeService(requestedService) && !hasFullOfficeDate(targetDate);
  if (needsReadings || needsFullOffice) {
    // Keep the visible date usable. A subsequent action supersedes this load.
    pendingDay = nextState;
    dayStatus.textContent = "Loading " + targetDate + "…";
    dayStatus.hidden = false;
    Promise.all([
      needsReadings ? readingPackLoader.loadDay(targetDate) : null,
      needsFullOffice ? loadOfficeDate(targetDate, "default") : null,
    ])
      .then(([partial]) => {
        if (pendingDay !== nextState) return;
        if (partial) mergeReadingBundle(bundle, partial);
        cancelDayChange();
        state = nextState;
        render();
      })
      .catch(() => {
        if (pendingDay !== nextState) return;
        pendingDay = null;
        dayStatus.textContent = "Couldn’t load " + targetDate + ". ";
        const retry = document.createElement("button");
        retry.textContent = "Retry";
        retry.onclick = () => dispatch(event, section);
        dayStatus.appendChild(retry);
      });
    return;
  }
  state = nextState;
  // Each navigation supersedes any delayed reverse entry.
  pendingLastPage = event === "PREV_READING" && state.focus !== view.focus ? state : null;
  render();
}

function showLoadError(error) {
  reader.classList.remove("focus-mode");
  const canChangeDate = Boolean(bundle && collects);
  previousControl.disabled = nextControl.disabled = !canChangeDate;
  centerControl.disabled = true;
  const title = document.createElement("b");
  const detail = document.createElement("div");
  const retry = document.createElement("button");
  title.textContent = "READINGS UNAVAILABLE";
  detail.className = "meta";
  detail.textContent = String(error.message || error);
  retry.className = "warning";
  retry.id = "retry-load";
  retry.type = "button";
  retry.textContent = "RETRY";
  retry.addEventListener("click", event => {
    event.stopPropagation();
    if (canChangeDate) dispatch("OVERVIEW");
    else loadPack();
  });
  screen.replaceChildren(title, detail, retry);
}

function cacheCompletePackForOfflineUse() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready
    .then(registration => registration.active?.postMessage({ type: "CACHE_COMPLETE_READING_PACK" }))
    .catch(() => {});
}

async function cacheFullOfficeForOfflineUse() {
  if (!("serviceWorker" in navigator) || typeof MessageChannel === "undefined") {
    return false;
  }
  const registration = await navigator.serviceWorker.ready;
  const worker = registration.active || navigator.serviceWorker.controller;
  if (!worker) throw new Error("No active service worker is available");
  await new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error("Offline Full Daily Office preparation timed out"));
    }, 15000);
    channel.port1.onmessage = event => {
      window.clearTimeout(timeout);
      channel.port1.close();
      if (event.data?.ok) resolve();
      else reject(new Error(event.data?.message || "Offline Full Daily Office preparation failed"));
    };
    worker.postMessage({ type: "CACHE_FULL_DAILY_OFFICE" }, [channel.port2]);
  });
  return true;
}

async function retryFullOfficePreparation() {
  const today = localIsoDate();
  const selectedDate = dateWithOffset(today, state.offset);
  if (!hasFullOfficeDate(selectedDate) || fullOfficeError) {
    const content = await ensureFullOfficeContentForDate(selectedDate, { forceRefresh: true });
    if (content) beginFullOfficeHydration(today);
    return content;
  }
  fullOfficeOfflineError = null;
  fullOfficeOfflineState = "preparing";
  syncPrayerFormatStatus();
  try {
    const offlineReady = await cacheFullOfficeForOfflineUse();
    fullOfficeOfflineState = offlineReady ? "ready" : "unsupported";
  } catch (error) {
    fullOfficeOfflineState = "error";
    fullOfficeOfflineError = error;
  }
  syncPrayerFormatStatus();
  return fullOfficeContent;
}

async function loadPack() {
  const attempt = ++loadAttempt;
  const today = localIsoDate();
  screen.textContent = "Loading readings…";
  bundle = null;
  collects = new Map();

  fetch(COLLECTS_URL, { priority: "high" })
    .then(response => {
      if (!response.ok) throw new Error(`Prayers could not be loaded (${response.status})`);
      return response.text();
    })
    .then(text => {
      if (attempt !== loadAttempt) return;
      collects = parseCollects(text);
      invalidateLayouts();
      if (bundle) render();
    })
    .catch(error => {
      if (attempt !== loadAttempt) return;
      collects = null;
      showLoadError(error);
    });

  try {
    bundle = await readingPackLoader.loadDay(today);
    if (attempt !== loadAttempt) return;
    render();
    offerInitialTimedOfficeOnboarding();

    loadAroundToday(readingPackLoader, today, {
      onDay: (date, partial) => {
        if (attempt !== loadAttempt) return;
        mergeReadingBundle(bundle, partial);
        if (dateWithOffset(localIsoDate(), state.offset) === date) render();
      },
    }).then(completeBundle => {
      if (attempt !== loadAttempt || !completeBundle) return;
      bundle = completeBundle;
      cacheCompletePackForOfflineUse();
      if (!feastBrowser.hidden) renderFeastList();
      render();
      offerInitialTimedOfficeOnboarding();
    }).catch(() => {});
  } catch (error) {
    try {
      bundle = await readingPackLoader.loadFullBundle();
      if (attempt !== loadAttempt) return;
      cacheCompletePackForOfflineUse();
      render();
      offerInitialTimedOfficeOnboarding();
    } catch (fullPackError) {
      if (attempt === loadAttempt) showLoadError(fullPackError);
    }
  }
}

for (const button of readerControls) {
  button.addEventListener("click", () => dispatch(button.dataset.event));
}

function hasReadingSelection() {
  const selection = window.getSelection();
  return selection && !selection.isCollapsed && screen.contains(selection.anchorNode);
}

window.addEventListener("keydown", event => {
  if (reader.hidden || !bundle || !collects || reader.classList.contains("full-office-loading-active") || installDialog.open || timedOfficeOnboarding.isOpen() || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return;
  if (event.key === "Enter" && event.target instanceof Element && event.target.closest("button, a")) return;
  if (hasReadingSelection() || event.shiftKey) return;
  const verticalKey = event.key === "ArrowUp" || event.key === "ArrowDown";
  const now = performance.now();
  const doublePress = verticalKey && !event.repeat && event.key === lastVerticalKey && now - lastVerticalKeyAt <= DOUBLE_KEY_WINDOW_MS;
  if (!verticalKey || event.repeat || doublePress) {
    lastVerticalKey = null;
    lastVerticalKeyAt = -Infinity;
  } else {
    lastVerticalKey = event.key;
    lastVerticalKeyAt = now;
  }
  const action = keyboardEvent(state.focus, event.key, doublePress);
  if (!action) return;
  event.preventDefault();
  dispatch(action);
});

deviceScreen.addEventListener("click", event => {
  if (event.target.closest(".full-office-loading")) return;
  const fromPointer = pointerActivated;
  pointerActivated = false;
  const link = event.target.closest("a");
  const control = event.target.closest("[data-event]");
  const reading = event.target.closest("[data-reading]");
  const bounds = deviceScreen.getBoundingClientRect();
  const decision = screenClickDecision({
    focus: state.focus,
    clientX: event.clientX,
    screenLeft: bounds.left,
    screenWidth: bounds.width,
  }, {
    suppressed: (event.detail > 0 && suppressReadingTap) || (!control && !link && hasReadingSelection()),
    link: Boolean(link),
    controlEvent: control?.dataset.event,
    detail: event.detail,
    fromPointer,
    reading: Boolean(reading),
  });
  if (decision.preventDefault) event.preventDefault();
  if (decision.action === "RETRY_SCRIPTURE") return retryScripture();
  if (decision.action === "SWITCH_OFFICE") {
    const office = control.dataset.office;
    if (!isFullOfficeService(office) || office === activeService) return;
    cancelDayChange();
    setFullOfficePreview(office);
    render();
    return;
  }
  if (decision.action) dispatch(decision.action, reading?.dataset.reading);
});

deviceScreen.addEventListener("pointerdown", event => {
  if (event.target.closest(".full-office-loading")) return;
  pointerActivated = true;
  suppressReadingTap = !event.isPrimary || hasReadingSelection();
  pointerStart = { x: event.clientX, y: event.clientY, time: event.timeStamp };
});

deviceScreen.addEventListener("pointerup", event => {
  if (!pointerStart) return;
  const start = pointerStart;
  pointerStart = null;
  // The browser owns a long press, a selection drag, and its dismissal tap.
  if (suppressReadingTap || hasReadingSelection() || event.timeStamp - start.time >= holdDelay) {
    suppressReadingTap = true;
    return;
  }
  const swipe = swipeEvent(start.x, event.clientX, start.y, event.clientY);
  suppressReadingTap = moved(event.clientX - start.x, event.clientY - start.y);
  if (!swipe) return;
  dispatch(focusSwipeEvent(state.focus, swipe));
});

deviceScreen.addEventListener("pointercancel", () => {
  pointerActivated = false;
  pointerStart = null;
  suppressReadingTap = true;
});

themeControls.forEach(control => control.addEventListener("change", () => {
  if (!control.checked) return;
  setThemeMode(themeContext, control.value);
  if (bundle && collects) paintPixelArtStack(screen, currentView());
}));

bindFeastLinksPreference({
  ...feastLinksContext,
  invalidateLayout: invalidateLayouts,
  isReady: () => Boolean(bundle && collects),
  render,
});

bindPsalmPreference({
  ...psalmContext,
  onChange: mode => {
    psalmDisplayMode = mode;
    activePsalmOffice = null;
    invalidateLayouts();
    if (bundle && collects) {
      if (state.focus === "PS") remapFocusAfterScriptureChange();
      else render();
    }
  },
});

bindScripturePreference({
  ...scriptureContext,
  onChange: mode => {
    scriptureMode = mode;
    invalidateLayouts();
    loadSelectedScripture();
    remapFocusAfterScriptureChange();
  },
});

function activateService(service) {
  if (service !== activeService) state = { ...state, focus: null, focusPage: 0 };
  activeService = service;
  invalidateLayouts();
}

function activateTimedOfficePreview(office, now = new Date()) {
  exitFullOfficePreview(now);
  fullOfficePreviewController.cancel();
  if (office === "noonday") {
    noondayPreview = true;
    noondayPreviewMarker = noondayPreviewMarkerAt(now, noondayEnabled);
  } else {
    complinePreview = true;
    complinePreviewMarker = complinePreviewMarkerAt(now, complineEnabled);
  }
  activeLocalDate = localIsoDate(now);
  state = createState();
  activateService(office);
  setSettingsOpen(false);
}

function commitFullOfficePreview(office, activatedAt) {
  if (fullOfficePreview !== office || fullOfficePreviewMarker !== fullOfficeMarkerAt(activatedAt)) return;
  if (bundle && collects) render();
}

function setFullOfficePreview(office, activatedAt) {
  fullOfficePreview = office;
  // The overview tabs stay selected for the day. Settings previews follow
  // the shorter office period in which they were requested.
  fullOfficePreviewMarker = activatedAt ? fullOfficeMarkerAt(activatedAt) : localIsoDate();
}

function beginFullOfficePreview(office, activatedAt) {
  setFullOfficePreview(office, activatedAt);
  activeLocalDate = localIsoDate(activatedAt);
  state = createState();
  activateService(office);
  setSettingsOpen(false);
}

const fullOfficePreviewController = createFullOfficePreviewController({
  load: async activatedAt => {
    const today = localIsoDate(activatedAt);
    const content = await ensureFullOfficeContentForDate(today);
    if (content) beginFullOfficeHydration(today);
    return content;
  },
  begin: beginFullOfficePreview,
  activate: commitFullOfficePreview,
});

async function activateFullOfficePreview(office) {
  const button = office === "morning" ? previewTraditionalMorningButton : previewTraditionalEveningButton;
  const originalLabel = button.textContent;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = "Loading…";
  const activated = await fullOfficePreviewController.preview(office);
  if (!activated && fullOfficePreview === office && !hasFullOfficeDate(localIsoDate())) {
    exitFullOfficePreview();
    if (bundle && collects) render();
  }
  button.disabled = false;
  button.removeAttribute("aria-busy");
  button.textContent = originalLabel;
}

function activateSimpleOfficePreview(office, now = new Date()) {
  fullOfficePreviewController.cancel();
  fullOfficePreview = null;
  fullOfficePreviewMarker = null;
  simpleOfficePreview = office;
  simpleOfficePreviewMarker = fullOfficeMarkerAt(now);
  activeLocalDate = localIsoDate(now);
  state = createState();
  activateService("daily");
  setSettingsOpen(false);
}

function applyPrayerFormat(format, now = new Date()) {
  exitFullOfficePreview(now);
  exitSimpleOfficePreview(now);
  prayerFormat = format;
  fullOfficeDocumentCache.clear();
  syncPrayerFormatStatus();
  const nextService = scheduleAt(now);
  prepareFullOffice(now);
  activateService(serviceWithContentFallback(nextService, localIsoDate(now)));
  if (bundle && collects) render();
}

function updateTimedOffice(office, enabled, now) {
  if (office === "noonday") {
    noondayEnabled = Boolean(enabled);
    prayerSchedule.setNoondayEnabled(noondayEnabled);
    syncNoondayPreviewButton(now);
  } else {
    complineEnabled = Boolean(enabled);
    prayerSchedule.setComplineEnabled(complineEnabled);
    syncComplinePreviewButton(now);
  }
}

function finishSetup(draft) {
  reader.hidden = false;
  const now = new Date();
  if (draft) {
    const format = setPrayerFormat(prayerFormatContext, draft.format);
    if (format === "simple") psalmDisplayMode = setPsalmDisplayMode(psalmContext, draft.psalms);
    activePsalmOffice = null;
    scriptureMode = setScriptureMode(scriptureContext, draft.scripture);
    updateTimedOffice("noonday", setNoondayEnabled(noondayContext, draft.noondayEnabled), now);
    updateTimedOffice("compline", setComplineEnabled(complineContext, draft.complineEnabled), now);
    resetForNewLocalDate(now);
    rescheduleTimeBoundaries(now);
    loadSelectedScripture();
    applyPrayerFormat(format, now);
    if (localStore.hasTemporaryChoices()) {
      dayStatus.textContent = "Some choices could only be saved for this visit.";
      dayStatus.hidden = false;
    }
  } else {
    refreshAt(now);
  }
  syncInstallTooltip();
  readerMenu.focus({ preventScroll: true });
}

function applyTimedOfficePreference(office, enabled, now = new Date()) {
  updateTimedOffice(office, enabled, now);
  const nextService = scheduleAt(now);
  if (isFullOfficeService(nextService)) prepareFullOffice(now);
  activateService(serviceWithContentFallback(nextService, localIsoDate(now)));
  if (bundle && collects) render();
}

function enableTimedOffice(office, now) {
  const enabled = office === "noonday"
    ? setNoondayEnabled(noondayContext, true)
    : setComplineEnabled(complineContext, true);
  applyTimedOfficePreference(office, enabled, now);
}

bindNoondayPreference({ ...noondayContext, onChange: enabled => applyTimedOfficePreference("noonday", enabled) });

bindComplinePreference({ ...complineContext, onChange: enabled => applyTimedOfficePreference("compline", enabled) });
bindPrayerFormatPreference({ ...prayerFormatContext, onChange: applyPrayerFormat });

themeContext.media.addEventListener?.("change", () => {
  if (!syncSystemTheme(themeContext)) return;
  if (bundle && collects) paintPixelArtStack(screen, currentView());
});

if ("ResizeObserver" in window) {
  observedDeviceSize = deviceSize();
  new ResizeObserver(() => {
    const nextSize = deviceSize();
    if (nextSize === observedDeviceSize) return;
    observedDeviceSize = nextSize;
    const previousTimedOfficePages = timedOfficeLayout?.pages || null;
    invalidateLayouts();
    render({ previousTimedOfficePages });
  }).observe(deviceScreen);
}

readerMenu.addEventListener("click", () => setSettingsOpen(true));
openReaderButton.addEventListener("click", () => setSettingsOpen(false));
previewNoondayButton.addEventListener("click", () => activateTimedOfficePreview("noonday"));
previewComplineButton.addEventListener("click", () => activateTimedOfficePreview("compline"));
previewSimpleMorningButton.addEventListener("click", () => activateSimpleOfficePreview("morning"));
previewSimpleEveningButton.addEventListener("click", () => activateSimpleOfficePreview("evening"));
previewTraditionalMorningButton.addEventListener("click", () => activateFullOfficePreview("morning"));
previewTraditionalEveningButton.addEventListener("click", () => activateFullOfficePreview("evening"));
retryFullOfficeButton.addEventListener("click", retryFullOfficePreparation);
browseFeastDaysButton.addEventListener("click", () => setFeastBrowserOpen(true));
closeFeastBrowserButton.addEventListener("click", () => setFeastBrowserOpen(false));
feastList.addEventListener("click", event => {
  const button = event.target instanceof Element ? event.target.closest("[data-feast-date]") : null;
  const targetDate = button?.dataset.feastDate;
  if (!targetDate || !bundle || !collects) return;
  const today = localIsoDate();
  activeLocalDate = today;
  state = stateForDate(today, targetDate);
  invalidateLayouts();
  setSettingsOpen(false);
});
installTooltip.addEventListener("click", () => {
  installTooltipDismissed = true;
  sessionStore.setItem(INSTALL_TOOLTIP_SESSION_KEY, "true");
  syncInstallTooltip();
});
installTooltipMedia.addEventListener?.("change", syncInstallTooltip);

shareButton.addEventListener("click", async () => {
  const shareData = {
    title: "Simple Liturgy",
    text: "BCP 1979 Daily Office readings and prayers.",
    url: canonicalUrl,
  };
  if (typeof navigator.share === "function") {
    try {
      await navigator.share(shareData);
      shareStatus.textContent = "Share sheet opened.";
    } catch (error) {
      if (error.name !== "AbortError") shareStatus.textContent = "Sharing could not be opened. Please try again.";
    }
    return;
  }
  try {
    await navigator.clipboard.writeText(canonicalUrl);
    shareStatus.textContent = "Link copied to clipboard.";
  } catch {
    shareStatus.textContent = "Sharing is not available in this browser.";
  }
});

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstall = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!deferredInstall) return installDialog.showModal();
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  installButton.hidden = true;
});

window.addEventListener("appinstalled", () => { installButton.hidden = true; });
function rescheduleTimeBoundaries(date) {
  psalmBoundary.reschedule(date);
  noondayBoundary.reschedule(date);
  complineBoundary.reschedule(date);
}
function refreshAt(date, rescheduleTimer = true) {
  setup.refresh?.(date);
  syncNoondayPreviewButton(date);
  syncComplinePreviewButton(date);
  if (readingCommonOffice(date)) {
    if (rescheduleTimer) rescheduleTimeBoundaries(date);
    return;
  }
  const scheduledService = scheduleAt(date);
  if (isFullOfficeService(scheduledService)) prepareFullOffice(date);
  if (fullOfficePreview || simpleOfficePreview) {
    const marker = fullOfficePreviewMarker || simpleOfficePreviewMarker;
    const previewExpired = marker !== fullOfficeMarkerAt(date) && marker !== localIsoDate(date);
    if (previewExpired) exitFullOfficePreview(date);
    if (previewExpired) exitSimpleOfficePreview(date);
    resetForNewLocalDate(date);
    if (bundle && collects) render();
    if (rescheduleTimer) rescheduleTimeBoundaries(date);
    return;
  }
  const previewToExit = timedOfficePreviewToExit({ noondayPreview, complinePreview, scheduledService });
  if (previewToExit === "noonday") exitNoondayPreview(date);
  if (previewToExit === "compline") exitComplinePreview(date);
  if (noondayPreview) {
    refreshNoondayPreview({
      date,
      marker: noondayPreviewMarker,
      enabled: noondayEnabled,
      exit: exitNoondayPreview,
      resetForNewLocalDate,
      render: () => { if (bundle && collects) render(); },
    });
    if (rescheduleTimer) rescheduleTimeBoundaries(date);
    return;
  }
  if (complinePreview) {
    refreshComplinePreview({
      date,
      marker: complinePreviewMarker,
      enabled: complineEnabled,
      exit: exitComplinePreview,
      resetForNewLocalDate,
      render: () => { if (bundle && collects) render(); },
    });
    if (rescheduleTimer) rescheduleTimeBoundaries(date);
    return;
  }
  const dateChanged = resetForNewLocalDate(date);
  const service = serviceWithContentFallback(scheduledService, localIsoDate(date));
  const serviceChanged = service !== activeService;
  if ((dateChanged || serviceChanged) && bundle && collects) {
    activateService(service);
    render();
  }
  activeService = service;
  if (service === "daily") {
    const previousOffice = activePsalmOffice;
    refreshPsalmDisplay({
      date,
      activeOffice: activePsalmOffice,
      resetForNewLocalDate,
      render: () => {
        if (previousOffice && previousOffice !== currentPsalmOffice()) invalidateLayouts();
        if (bundle && collects) render();
      },
    });
  }
  timedOfficeOnboarding.refresh(date);
  if (rescheduleTimer) rescheduleTimeBoundaries(date);
}
function refreshForCurrentTime() {
  refreshAt(new Date());
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshForCurrentTime();
});
window.addEventListener("focus", refreshForCurrentTime);
window.addEventListener("pageshow", refreshForCurrentTime);

if ("serviceWorker" in navigator) {
  let reloading = false;
  const reloadFreshShell = () => {
    if (reloading) return;
    reloading = true;
    const next = new URL(window.location.href);
    next.searchParams.set("staging-shell", String(Date.now()));
    window.location.replace(next.href);
  };
  navigator.serviceWorker.addEventListener("controllerchange", reloadFreshShell);
  const nudgeWaitingWorker = registration => {
    registration.waiting?.postMessage({ type: "SKIP_WAITING" });
  };
  navigator.serviceWorker
    .register("./service-worker.js", { updateViaCache: "none" })
    .then(registration => {
      const checkForUpdate = () => {
        // GitHub Pages caches service-worker.js for ten minutes. Fetch it
        // with no-store before the update check so the next publish is visible.
        fetch("./service-worker.js", { cache: "no-store" }).catch(() => {});
        registration.update().then(() => nudgeWaitingWorker(registration)).catch(() => nudgeWaitingWorker(registration));
      };
      nudgeWaitingWorker(registration);
      checkForUpdate();
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) checkForUpdate();
      });
      window.addEventListener("pageshow", checkForUpdate);
      window.addEventListener("focus", checkForUpdate);
    })
    .catch(() => {});
}

loadPack();
kickIosPwaTopBlur();
initializeAnalytics({ document, storage: persistentStore, trackerWindow: window });
