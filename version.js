export const APP_VERSION = "0.3.177";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-5de29d8ad3e95599e0d3984d351b7b05757b6a10";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
