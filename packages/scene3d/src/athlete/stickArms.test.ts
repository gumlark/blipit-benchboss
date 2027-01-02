import { expect, it } from "vitest";
import { stickArm, stickArms } from "./stickArms";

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

it("mirrors both arms through a forehand to backhand sweep without reversing the palms", () => {
  const grip = { upper: 0.03, lower: 0.26 };
  for (const x of [-0.64, -0.2, 0, 0.2, 0.64]) {
    const left = stickArms(1, [-0.2, 1.1, 0.45], [x, 0.04, 0.74], grip);
    const right = stickArms(-1, [0.2, 1.1, 0.45], [-x, 0.04, 0.74], grip);
    for (const [a, b] of [
      [left.handL, right.handR],
      [left.handR, right.handL],
      [left.palmL, right.palmR],
      [left.palmR, right.palmL],
    ]) {
      expect(a[0]).toBeCloseTo(-b[0], 6);
      expect(a[1]).toBeCloseTo(b[1], 6);
      expect(a[2]).toBeCloseTo(b[2], 6);
    }
    expect(left.palmL[0]).toBeGreaterThan(0);
    expect(left.palmR[0]).toBeLessThan(0);
  }
});

it("keeps the guide palm facing the steering palm across a diagonal handle", () => {
  for (const side of [1, -1]) {
    const pose = stickArms(side, [-0.27 * side, 1.12, 0.42], [0.65 * side, 0.04, 0.6], {
      upper: 0.03,
      lower: 0.32,
    });
    const facing = pose.palmL.reduce((sum, value, i) => sum + value * pose.palmR[i], 0);
    expect(facing).toBeLessThan(-0.65);
  }
});

it("steers the elbow bend with the glove and keeps a tucked top elbow down", () => {
  for (const side of [1, -1]) {
    const knob = [-side * 0.23, 1.15, 0.42] as const;
    const reach = stickArm(side, false, [...knob], [side * 0.62, 0.04, 0.85], 0.33);
    const pull = stickArm(side, false, [...knob], [-side * 0.42, 0.04, 0.2], 0.33);
    const top = stickArm(-side, true, [...knob], [-side * 0.42, 0.04, 0.2], 0.04);
    // When the glove rolls up, the elbow trails down on the other
    // side of the wrist. A fixed bend pole cannot follow that roll.
    const roll = reach.fingers[1] - pull.fingers[1];
    const bend = reach.elbow[1] - pull.elbow[1];
    expect(roll * bend).toBeLessThan(0);
    expect(top.elbow[1]).toBeLessThan(0);
  }
});
