export const APP_VERSION = "0.3.171";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-0515b3a9b5626a8dffa18624fab5c28b1bd605b5";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
