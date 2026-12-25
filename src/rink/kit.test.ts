import { describe, expect, it } from "vitest";
import { BODY_SCALE } from "./crew";
import { LEFT_ON_THE_BENCH, WORN, wears } from "./kit";

describe("shared kit", () => {
  it("wears the body and not the baseball gear", () => {
    expect(wears("jersey")).toBe(true);
    expect(wears("face")).toBe(true);
    expect(wears("helmet")).toBe(true);
    for (const name of LEFT_ON_THE_BENCH) expect(wears(name)).toBe(false);
    expect(WORN).not.toContain("bat");
  });

  it("leaves the photographed body at the size it was built", () => {
    expect(BODY_SCALE).toBe(1);
  });
});
