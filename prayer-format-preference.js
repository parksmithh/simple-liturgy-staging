import { preferences, preference } from "./reader-rules.js?v=staging-b879c0f1a4cb7535330d0d1f280b25f6386da4ae";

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
