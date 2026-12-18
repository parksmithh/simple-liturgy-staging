export const APP_VERSION = "0.3.171";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-f33287f1938c85f429beb461567122a060e0a2d4";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
