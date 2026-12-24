export const APP_VERSION = "0.3.179";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-890f3397dbb4d593ec5a25b76562b34de84a217c";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
