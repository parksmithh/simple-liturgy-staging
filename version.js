export const APP_VERSION = "0.3.177";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-98259448344d48dde2b438ff816e6db90dfd7a57";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
