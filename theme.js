import { preferences, preference } from "./reader-rules.js?v=staging-f33287f1938c85f429beb461567122a060e0a2d4";

const { key: STORAGE_KEY, choices } = preferences["theme"];
const MODES = new Set(choices);

function updateControls(controls, mode) {
  controls?.forEach(control => {
    control.checked = control.value === mode;
  });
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
