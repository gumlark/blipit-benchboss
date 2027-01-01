import { sports } from "@gumlark/blipit-core/progress";

const sport = sports.find((entry) => entry.id === "dynasty");
if (!sport) throw new Error("Bench Boss Hockey is missing from the BlipIt directory");
// The shared directory still has the old name until its next release.
export const dynasty = { ...sport, name: "BlipIt Bench Boss Hockey" };
