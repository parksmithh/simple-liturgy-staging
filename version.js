export const APP_VERSION = "0.3.177";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-a8a2da25ff678178306dc68ad8a8ead93587eb4a";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
