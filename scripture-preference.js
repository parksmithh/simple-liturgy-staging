import { preferences, preference } from "./reader-rules.js?v=staging-d06715db3061d06f9b9125c1952316c2770541ce";

const { key: STORAGE_KEY, choices } = preferences["scripture-mode"];
const MODES = new Set(choices);

function updateControls(controls, mode) {
  controls?.forEach(control => {
    control.checked = control.value === mode;
  });
}

export function initializeScripturePreference({ controls, storage }) {
  let saved;
  try { saved = storage.getItem(STORAGE_KEY); } catch {}
  const mode = preference("scripture-mode", saved);
  updateControls(controls, mode);
  return mode;
}

export function setScriptureMode({ controls, storage }, mode) {
  if (!MODES.has(mode)) return null;
  updateControls(controls, mode);
  try {
    storage.setItem(STORAGE_KEY, mode);
  } catch {
    // Keep UI in sync even when storage is unavailable.
  }
  return mode;
}

export function bindScripturePreference({ controls, storage, onChange }) {
  controls.forEach(control => control.addEventListener("change", () => {
    if (!control.checked) return;
    const mode = setScriptureMode({ controls, storage }, control.value);
    if (mode) onChange(mode);
  }));
}

export function editionForMode(mode) {
  if (mode === "web") return "engwebp";
  if (mode === "kjv") return "eng-kjv";
  return null;
}

export const SCRIPTURE_MODES = MODES;
