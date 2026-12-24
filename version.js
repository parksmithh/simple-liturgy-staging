export const APP_VERSION = "0.3.180";
export const APP_CHANNEL = "staging";

export const BUILD_ID = "staging-344e1bd49fe100d60c18fd2f6d8fa6ec4664a957";

export function appVersionLabel() {
  return `Version ${BUILD_ID}${APP_CHANNEL === "staging" ? " · Staging" : ""}`;
}
