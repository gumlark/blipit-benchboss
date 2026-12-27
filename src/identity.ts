import { sports } from "@gumlark/blipit-core/progress";

const sport = sports.find((entry) => entry.id === "dynasty");
if (!sport) throw new Error("Hockey Dynasty is missing from the BlipIt directory");
export const dynasty = { ...sport, name: "BlipIt " + sport.name };
