export const APP_VERSION = "0.3.172";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-70a7ceff1bcbe2ccd63a50e067a4865bf3003ad0";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
