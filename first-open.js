import { preference, preferences, timedOffices } from "./reader-rules.js?v=staging-25b133da495315002d5e59c20da99177ef49c56f";
import { scheduledServiceAt } from "./office-schedule.js?v=staging-25b133da495315002d5e59c20da99177ef49c56f";

const KEY = "simple-liturgy.first-open";
const STEPS = 6;

function savedChoices(storage) {
  const choice = name => preference(name, storage?.getItem(preferences[name].key));
  return {
    format: choice("prayer-format"),
    scripture: choice("scripture-mode"),
    psalms: choice("psalm-display"),
    noondayEnabled: storage?.getItem(timedOffices.noonday.key) === "true",
    complineEnabled: storage?.getItem(timedOffices.compline.key) === "true",
  };
}

function sameChoices(current, previous) {
  return Object.keys(current).every(key => current[key] === previous[key]);
}

function validDraft(draft) {
  return Number.isInteger(draft?.step) && draft.step >= 1 && draft.step <= STEPS
    && preferences["prayer-format"].choices.includes(draft.format)
    && preferences["scripture-mode"].choices.includes(draft.scripture)
    && preferences["psalm-display"].choices.includes(draft.psalms)
    && typeof draft.noondayEnabled === "boolean" && typeof draft.complineEnabled === "boolean";
}

export function startFirstOpen({ storage, session, controlled, stamp = null, show }) {
  let saved;
  try { saved = JSON.parse(session.getItem(KEY)); } catch {}
  try { session.removeItem(KEY); } catch {}
  let takeover = false;
  let attempt;
  let initial;
  let draft;
  try {
    const marker = storage.getItem(KEY);
    // Older builds marked existing readers "legacy" without showing setup.
    if (marker === "completed" || marker === "skipped") return {};
    initial = savedChoices(storage);
    try {
      storage.setItem(KEY + ".probe", "1");
      storage.removeItem(KEY + ".probe");
    } catch {
      // Keep the old timed prayer invitation available in read-only profiles.
      const settings = [...Object.values(preferences), ...Object.values(timedOffices)];
      return { legacy: controlled || marker === "legacy" || settings.some(({ key }) => storage.getItem(key) !== null) };
    }
    attempt = marker?.startsWith("active-") ? marker : `active-${Date.now()}-${Math.random()}`;
    draft = { step: 1, ...initial };
    if (saved?.attempt === attempt && (saved.takeover === true || (stamp && stamp !== saved.stamp))
        && validDraft(saved.draft) && sameChoices(initial, saved.initial ?? savedChoices())) {
      draft = saved.draft;
      // Drafts from the five-screen version predate the Kindle introduction.
      if (!saved.initial && draft.step >= 3 && draft.step <= 5) draft.step++;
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
    const snapshot = JSON.stringify({ attempt, stamp, takeover, initial, draft });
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
      if (storage.getItem(KEY) !== attempt) return false;
      const unchanged = sameChoices(savedChoices(storage), initial);
      storage.setItem(KEY, completed ? "completed" : "skipped");
      // Reload newer choices from another tab instead of writing this stale draft.
      return unchanged;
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
    if (draft.step !== panels.length || page.hidden) return;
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
    next.textContent = step === panels.length ? "Begin prayer" : panels[step - 1].dataset.next || "Continue";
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
