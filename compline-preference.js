import { createBoundaryTimer } from "./boundary-timer.js?v=staging-a8a2da25ff678178306dc68ad8a8ead93587eb4a";
import { timedOffices, inOfficeHours } from "./reader-rules.js?v=staging-a8a2da25ff678178306dc68ad8a8ead93587eb4a";

const { key: STORAGE_KEY, start: COMPLINE_START_HOUR } = timedOffices.compline;
export const COMPLINE_END_HOUR = timedOffices.compline.end;

export function initializeComplinePreference({ control, storage }) {
  const enabled = storage.getItem(STORAGE_KEY) === "true";
  control.checked = enabled;
  return enabled;
}

export function setComplineEnabled({ control, storage }, enabled) {
  const normalized = Boolean(enabled);
  control.checked = normalized;
  try {
    storage.setItem(STORAGE_KEY, String(normalized));
  } catch {}
  return normalized;
}

export function bindComplinePreference({ control, storage, onChange }) {
  control.addEventListener("change", () => {
    onChange(setComplineEnabled({ control, storage }, control.checked));
  });
}

export function complineServiceAt(date = new Date(), enabled = true) {
  return enabled && inOfficeHours(date, timedOffices.compline) ? "compline" : "daily";
}

export function complinePreviewRelation(date = new Date()) {
  const compline = new Date(date);
  compline.setHours(COMPLINE_START_HOUR, 0, 0, 0);
  return date < compline ? "future" : "past";
}

function complinePreviewPeriodAt(date = new Date(), enabled = true) {
  if (complineServiceAt(date, enabled) === "compline") return "compline";
  return date.getHours() < COMPLINE_START_HOUR ? "before-compline" : "after-compline";
}

export function complinePreviewMarkerAt(date = new Date(), enabled = true) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}:${complinePreviewPeriodAt(date, enabled)}`;
}

export function refreshComplinePreview({
  date,
  marker,
  enabled,
  exit,
  resetForNewLocalDate,
  render,
}) {
  const exited = complinePreviewMarkerAt(date, enabled) !== marker;
  if (exited) exit(date);
  resetForNewLocalDate(date);
  render();
  return { exited };
}

export function shouldShowComplinePreview(date = new Date(), enabled = true) {
  return complineServiceAt(date, enabled) !== "compline";
}

export function millisecondsUntilComplineBoundary(date = new Date()) {
  const boundary = new Date(date);
  if (date.getHours() < COMPLINE_END_HOUR) {
    boundary.setHours(COMPLINE_END_HOUR, 0, 0, 0);
  } else if (date.getHours() < COMPLINE_START_HOUR) {
    boundary.setHours(COMPLINE_START_HOUR, 0, 0, 0);
  } else {
    boundary.setDate(boundary.getDate() + 1);
    boundary.setHours(COMPLINE_END_HOUR, 0, 0, 0);
  }
  return Math.max(1, boundary.getTime() - date.getTime());
}

export function createComplineBoundaryTimer({
  now = () => new Date(),
  setTimer = (callback, delay) => globalThis.setTimeout(callback, delay),
  clearTimer = timer => globalThis.clearTimeout(timer),
  onBoundary,
}) {
  let enabled = false;
  const timer = createBoundaryTimer({
    millisecondsUntilBoundary: millisecondsUntilComplineBoundary,
    isActive: () => enabled,
    setState(nextEnabled) {
      enabled = Boolean(nextEnabled);
      return enabled;
    },
    now,
    setTimer,
    clearTimer,
    onBoundary,
  });

  return {
    reschedule: timer.reschedule,
    setEnabled: timer.setState,
    stop: timer.stop,
  };
}
