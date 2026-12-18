import { preference, preferences, timedOffices } from "./reader-rules.js?v=staging-0515b3a9b5626a8dffa18624fab5c28b1bd605b5";
import { PRAYER_TIME_OPTIONS } from "./prayer-calendar.js?v=staging-0515b3a9b5626a8dffa18624fab5c28b1bd605b5";
import { scheduledServiceAt } from "./office-schedule.js?v=staging-0515b3a9b5626a8dffa18624fab5c28b1bd605b5";

const KEY = "simple-liturgy.first-open";
const readerKeys = [
  ...Object.values(preferences).map(option => option.key),
  ...Object.keys(PRAYER_TIME_OPTIONS).map(office => `simple-liturgy.prayer-reminders.${office}`),
  ...Object.values(timedOffices).map(office => office.key),
  "simple-liturgy.feast-links-enabled", "simple-liturgy.analytics-enabled",
];

function validDraft(draft) {
  return Number.isInteger(draft?.step) && draft.step >= 1 && draft.step <= 5
    && preferences["prayer-format"].choices.includes(draft.format)
    && preferences["scripture-mode"].choices.includes(draft.scripture)
    && preferences["psalm-display"].choices.includes(draft.psalms)
    && typeof draft.noondayEnabled === "boolean" && typeof draft.complineEnabled === "boolean";
}

export function startFirstOpen({ storage, session, controlled, stamp = null, show }) {
  const hasSettings = () => readerKeys.some(key => storage.getItem(key) !== null);
  let saved;
  try { saved = JSON.parse(session.getItem(KEY)); } catch {}
  try { session.removeItem(KEY); } catch {}
  let takeover = false;
  let attempt;
  let draft;
  try {
    const marker = storage.getItem(KEY);
    if (marker === null) {
      if (controlled || hasSettings()) {
        try { storage.setItem(KEY, "legacy"); } catch {}
        return { legacy: true };
      }
      // Probe durable storage before interrupting a reader in private mode.
      storage.setItem(KEY + ".probe", "1");
      storage.removeItem(KEY + ".probe");
      attempt = `active-${Date.now()}-${Math.random()}`;
      draft = {
        step: 1, format: preference("prayer-format"),
        scripture: preference("scripture-mode"), psalms: preference("psalm-display"),
        noondayEnabled: false, complineEnabled: false,
      };
    } else if (marker.startsWith("active-") && saved?.attempt === marker && !hasSettings()
        && (saved.takeover === true || (stamp && stamp !== saved.stamp)) && validDraft(saved.draft)) {
      attempt = marker;
      draft = saved.draft;
    } else {
      return { legacy: marker === "legacy" };
    }
    if (!save()) return {};
    show();
    storage.setItem(KEY, attempt);
  } catch {
    try { session.removeItem(KEY); } catch {}
    return {};
  }

  function save(workerChanged = false) {
    takeover ||= workerChanged;
    const snapshot = JSON.stringify({ attempt, stamp, takeover, draft });
    try {
      session.setItem(KEY, snapshot);
      if (session.getItem(KEY) === snapshot) return true;
    } catch {}
    try { session.removeItem(KEY); } catch {}
    return false;
  }

  function finish(completed) {
    try { session.removeItem(KEY); } catch {}
    try {
      if (storage.getItem(KEY) !== attempt || hasSettings()) return false;
      storage.setItem(KEY, completed ? "completed" : "skipped");
    } catch {
      // The app can still apply the choices in memory if storage was lost.
    }
    return true;
  }

  return { draft, save, finish };
}

export function prayerSummary(draft, now) {
  const service = scheduledServiceAt(now, draft);
  const readings = draft.scripture === "off" ? "Bible references" : draft.scripture.toUpperCase() + " readings";
  if (service === "daily") return `You’ll open Simple Prayer with ${readings}.`;
  if (service === "morning" || service === "evening") {
    return `You’ll open Traditional ${service === "morning" ? "Morning" : "Evening"} Prayer with ${readings}.`;
  }
  const current = timedOffices[service].title;
  const usual = draft.format === "full" ? "Traditional Morning and Evening Prayer" : "Simple Prayer";
  return `You’ll open ${current} now. Your usual service is ${usual} with ${readings}.`;
}

export function offerFirstOpen({ page, storage, session, worker, onExit }) {
  if (!page) return {};
  const visit = startFirstOpen({
    storage, session,
    controlled: worker?.controller?.scriptURL === new URL("./service-worker.js", location.href).href,
    stamp: new URL(location.href).searchParams.get("staging-shell"),
    show: () => { page.hidden = false; },
  });
  const { draft } = visit;
  if (!draft) {
    page.hidden = true;
    return visit;
  }

  const panels = [...page.querySelectorAll("section")];
  const back = page.querySelector("[data-back]");
  const next = page.querySelector('[type="submit"]');
  const summary = page.querySelector("[data-summary]");
  const progress = page.querySelector("#setup-progress");
  const meter = page.querySelector("progress");
  meter.max = panels.length;
  const field = input => input.name.slice("setup-".length);
  for (const input of page.querySelectorAll("input")) {
    const choice = draft[field(input)];
    input.checked = input.type === "checkbox" ? choice : input.value === choice;
  }

  function refresh(now = new Date()) {
    if (draft.step !== 5 || page.hidden) return;
    const text = prayerSummary(draft, now);
    if (summary.textContent !== text) summary.textContent = text;
  }

  const warning = page.querySelector("[data-draft-warning]");
  function saveDraft(workerChanged = false) {
    warning.hidden = visit.save(workerChanged);
  }

  function updateChoices() {
    const simple = draft.format === "simple";
    page.querySelector(".setup-psalms").hidden = !simple;
    page.querySelector("[data-scripture-note]").textContent = simple
      ? "In Simple Prayer, this choice applies to Bible readings and Psalms."
      : "In Traditional Prayer, this choice applies to Bible readings. The Psalms come from the prayer book.";
    refresh();
    saveDraft();
  }

  function display(step) {
    draft.step = step;
    meter.value = step;
    progress.textContent = `Step ${step} of ${panels.length}`;
    panels.forEach((panel, index) => { panel.hidden = index !== step - 1; });
    back.hidden = step === 1;
    next.textContent = step === 5 ? "Begin prayer" : step === 2 ? "Choose how to pray" : "Continue";
    updateChoices();
    panels[step - 1].querySelector("h1").focus({ preventScroll: true });
    page.scrollTop = 0;
  }

  const handoff = () => saveDraft(true);
  const onPageShow = event => {
    if (event.persisted) exit(false);
  };
  function onKeyDown(event) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    exit(false);
  }
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("pageshow", onPageShow);
  worker?.addEventListener("controllerchange", handoff);
  function exit(completed) {
    if (page.hidden) return;
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("pageshow", onPageShow);
    worker?.removeEventListener("controllerchange", handoff);
    const current = visit.finish(completed);
    page.hidden = true;
    if (!current) location.reload();
    else onExit(completed ? draft : null);
  }

  page.addEventListener("change", ({ target }) => {
    draft[field(target)] = target.type === "checkbox" ? target.checked : target.value;
    updateChoices();
  });
  page.addEventListener("submit", event => {
    event.preventDefault();
    if (draft.step === panels.length) exit(true);
    else display(draft.step + 1);
  });
  back.addEventListener("click", () => display(draft.step - 1));
  page.querySelector("[data-skip]").addEventListener("click", () => exit(false));
  display(draft.step);
  return { refresh };
}
