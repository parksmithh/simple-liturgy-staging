import { preferences, preference } from "./reader-rules.js?v=staging-5de29d8ad3e95599e0d3984d351b7b05757b6a10";

const { key: STORAGE_KEY, choices } = preferences["prayer-format"];
export const [SIMPLE_PRAYER_FORMAT, FULL_PRAYER_FORMAT] = choices;

function updateControls(controls, format) {
  controls?.forEach(control => {
    control.checked = control.value === format;
  });
}

export function initializePrayerFormatPreference({ controls, storage }) {
  const format = preference("prayer-format", storage.getItem(STORAGE_KEY));
  updateControls(controls, format);
  return format;
}

export function setPrayerFormat({ controls, storage }, format) {
  const normalized = preference("prayer-format", format);
  updateControls(controls, normalized);
  try {
    storage.setItem(STORAGE_KEY, normalized);
  } catch {
    // Keep UI in sync even when storage is unavailable.
  }
  return normalized;
}

export function bindPrayerFormatPreference({ controls, storage, onChange }) {
  controls.forEach(control => control.addEventListener("change", () => {
    if (!control.checked) return;
    onChange(setPrayerFormat({ controls, storage }, control.value));
  }));
}
