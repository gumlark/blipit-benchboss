import { expect, it } from "vitest";
import { stickArm } from "./stickArms";

it("wraps opposite palms around a level shaft, with both wrists behind it", () => {
  // Lay the stick horizontally to distinguish palms down and up without
  // depending on the camera angle or the player's shooting side.
  for (const shot of [1, -1]) {
    const top = stickArm(-shot, true, [0, 1, 0.4], [shot, 1, 0.4], 0.04);
    const guide = stickArm(shot, false, [0, 1, 0.4], [shot, 1, 0.4], 0.38);
    expect(top.palm[1]).toBeLessThan(-0.9);
    expect(guide.palm[1]).toBeGreaterThan(0.8);
    expect(top.wrist[0]).toBeCloseTo(shot * 0.04);
    expect(guide.wrist[0]).toBeCloseTo(shot * 0.38);
    expect(top.wrist[2]).toBeLessThan(0.33);
    expect(guide.wrist[2]).toBeLessThan(0.34);
    expect(top.elbow[0] * shot).toBeLessThan(0);
    expect(guide.elbow[0] * shot).toBeGreaterThan(0);
  }
});
