export const APP_VERSION = "0.3.174";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-25b133da495315002d5e59c20da99177ef49c56f";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
