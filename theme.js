import { preferences, preference } from "./reader-rules.js?v=staging-4e540ed70fba1476b51bfe400556cb10914e839b";

const { key: STORAGE_KEY, choices } = preferences["theme"];
const MODES = new Set(choices);

function updateControls(controls, mode) {
  controls?.forEach(control => {
    control.checked = control.value === mode;
  });
}

export function bindReadingFont({ root, controls, storage }) {
  const { key } = preferences["reading-font"];
  const saved = preference("reading-font", storage.getItem(key));
  root.dataset.readingFont = saved;
  updateControls(controls, saved);
  controls.forEach(control => control.addEventListener("change", () => {
    if (!control.checked) return;
    root.dataset.readingFont = control.value;
    storage.setItem(key, control.value);
  }));
}

function themeColor(context) {
  const styles = context.styles
    ? context.styles(context.root)
    : globalThis.getComputedStyle?.(context.root);
  return styles?.getPropertyValue("--app-background").trim() || "";
}

function resolvedTheme(mode, media) {
  return mode === "system" ? media.matches ? "dark" : "light" : mode;
}

function applyStatusBarStyle(context, theme) {
  // iOS 27 keeps the top scroll-edge blur forever when the status bar is
  // black-translucent (obscuredInsets.top stays 0). Opaque black/default
  // restores the platform color-extension path that can hide that blur.
  context.statusBarMeta?.setAttribute("content", theme === "dark" ? "black" : "default");
}

function applyTheme(context, mode) {
  const theme = resolvedTheme(mode, context.media);
  context.root.dataset.themeMode = mode;
  context.root.dataset.theme = theme;
  const color = themeColor(context);
  if (color) context.meta?.setAttribute("content", color);
  applyStatusBarStyle(context, theme);
  updateControls(context.controls, mode);
  return theme;
}

export function initializeTheme({ root, controls, storage, media, meta, statusBarMeta, styles }) {
  const saved = storage.getItem(STORAGE_KEY);
  const mode = preference("theme", saved);
  applyTheme({ root, controls, media, meta, statusBarMeta, styles }, mode);
  return mode;
}

export function setThemeMode(context, mode) {
  if (!MODES.has(mode)) return context.root.dataset.themeMode;
  applyTheme(context, mode);
  context.storage.setItem(STORAGE_KEY, mode);
  return mode;
}

export function syncSystemTheme(context) {
  if (context.root.dataset.themeMode !== "system") return null;
  return applyTheme(context, "system");
}
