import { describe, expect, it } from "vitest";
import { KIT_PARTS } from "./body";
import { wears } from "./kit";

describe("skater kit", () => {
  it("only wears body parts the hockey uniform keeps", () => {
    for (const part of KIT_PARTS) {
      if (part === "face") continue;
      expect(wears(part)).toBe(true);
    }
    expect(KIT_PARTS).not.toContain("bat");
    expect(KIT_PARTS).not.toContain("glove");
  });
});
