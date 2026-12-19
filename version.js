export const APP_VERSION = "0.3.172";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-b879c0f1a4cb7535330d0d1f280b25f6386da4ae";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
