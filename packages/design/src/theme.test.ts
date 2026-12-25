import { describe, expect, it } from "vitest";
import { BALLPARK, cssVars, iceTheme } from "./theme";

describe("ice theme", () => {
  it("is a rink palette, not the ballpark", () => {
    const used = Object.values(iceTheme).map((value) => value.toLowerCase());
    for (const brand of BALLPARK) expect(used).not.toContain(brand);
    expect(iceTheme.accent).toBe("#3ec6ff");
    expect(cssVars(iceTheme)["--ink"]).toBe(iceTheme.bg);
  });
});
