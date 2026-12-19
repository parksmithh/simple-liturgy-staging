export const APP_VERSION = "0.3.173";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-5a7d4a6182e13780cb1aea9b07a776860a503d46";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
