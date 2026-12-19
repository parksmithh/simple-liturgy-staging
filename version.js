export const APP_VERSION = "0.3.175";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-6b908f9ffae281a85015287db3f3c0cbad5474d7";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
