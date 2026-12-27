// Aliases can share a deployment. Only the permanent staging host gets
// the tester identity. App ID, storage and worker stay origin-local.
export const staging =
  typeof location !== "undefined" && location.hostname === "staging.dynasty.blipit.net";
export const pageTitle = (label: string) => (staging ? "Staging · " + label : label);
