export const APP_VERSION = "0.3.177";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-5b7d26b33c4b98f9e3ee3e71a9c3a830b9538d82";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
