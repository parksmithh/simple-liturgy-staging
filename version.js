export const APP_VERSION = "0.3.171";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-9d63605a1d184c64f12593f08c86a073d0baefb1";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
