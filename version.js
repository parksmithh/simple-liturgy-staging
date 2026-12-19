export const APP_VERSION = "0.3.177";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-4e540ed70fba1476b51bfe400556cb10914e839b";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
