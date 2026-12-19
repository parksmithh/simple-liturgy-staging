export const APP_VERSION = "0.3.178";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-0fa568b6f187be0bdb1c065ba4f5619e3c64c3df";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
