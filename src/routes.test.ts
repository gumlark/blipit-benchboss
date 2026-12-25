import { describe, expect, it } from "vitest";
import { PATHS } from "./routes";

describe("routes", () => {
  it("starts at the clubs, then an exhibition, not a finished season", () => {
    expect(PATHS.home).toBe("/");
    expect(PATHS.exhibition).toBe("/exhibition");
    expect(PATHS.teams).toBe("/teams");
    expect(PATHS.create).toBe("/teams/new");
    expect(PATHS.edit("demo-redhook")).toBe("/teams/demo-redhook/edit");
    expect(PATHS.team("RED")).toBe("/teams/RED");
    expect(PATHS.player("RED", 14)).toBe("/teams/RED/players/14");
    expect(PATHS.play("demo-marrow", "demo-redhook")).toBe("/play/demo-marrow/demo-redhook");
  });
});
