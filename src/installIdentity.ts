// Aliases can share a deployment. Only permanent staging hosts get
// the tester identity. App ID, storage and worker stay origin-local.
export const staging =
  typeof location !== "undefined" &&
  ["staging.benchboss.blipit.net", "staging.dynasty.blipit.net"].includes(location.hostname);
// Keep both qualifiers visible even when the launcher truncates long names.
export const installLabel = staging ? "Staging Beta · Bench Boss" : "Bench Boss Beta";
export function pageTitle(label: string) {
  const title = label.endsWith(" Beta") ? label : label + " Beta";
  return staging && !title.startsWith("Staging · ") ? "Staging · " + title : title;
}
