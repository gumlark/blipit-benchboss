import { it, expect } from "vitest";
import { crestFor } from "./crestFor";
import { crests, trims, validCrest } from "@blipit/sports-core/crestIds";

it("can match every subject and treatment without a new picker", () => {
  const ids = new Set<string>();
  for (const name of crests) {
    expect(crestFor(name)).toBe(name);
    for (const [trim, words] of Object.entries(trims)) {
      const id = crestFor(words.split(" ")[0] + " " + name);
      expect(id).toBe(name + "/" + trim);
      expect(validCrest(id)).toBe(true);
      ids.add(id);
    }
  }
  expect(ids.size).toBe(576);
});
it.each([
  ["FROZEN PRÉTZELS", "Wolf", "Pretzel/Ice"],
  ["Racing", "Puffin", "Puffin/Rush"],
  ["Royal Raccoons", "Jam", "Raccoon/Royal"],
  ["Polar Night", "", "Moon"],
  ["Victory Wave", "", "Wave"],
  ["Ice Cream Waffles", "", "Waffle"],
  ["Compass", "", "Peaks"],
  ["", "", "Peaks"],
])("matches %s by whole words before city", (name, city, expected) =>
  expect(crestFor(name, city)).toBe(expected),
);
it.each([null, 123, "", "__proto__", "Wolf/constructor", "Peaks/", "Wing/Ice/Storm"])(
  "rejects invalid saved crest %s",
  (id) => expect(validCrest(id)).toBe(false),
);
