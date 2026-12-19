export const APP_VERSION = "0.3.172";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-77663452c4c0d54f8bf9a563a4e3abad63a0e1fd";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
