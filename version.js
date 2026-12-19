export const APP_VERSION = "0.3.176";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-d40e82cbd16d567207c6242c377a7e08caf65659";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
