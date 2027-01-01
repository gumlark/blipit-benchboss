import { it, expect } from "vitest";
import { skating, type Stride } from "./skate";
import { followThrough } from "./followThrough";
import { skaterHeel } from "./bladeContact";

const base: Stride = {
  hand: "L",
  t: 0,
  pace: 0.5,
  yaw: 0,
  edge: 0,
  aim: 0,
  swing: 0,
  goalie: false,
  official: false,
  butterfly: 0,
  check: 0,
};
for (const hand of ["L", "R"] as const) {
  const stride = { ...base, hand };
  const sign = hand === "L" ? 1 : -1;
  const heel = skaterHeel(hand, sign * 0.36, 0.67, 1);
  const pass = { tick: 42, shot: false, heel },
    shot = { ...pass, shot: true };
  const grip = (options: Partial<Stride>) => {
    const { crown, toe, grip } = skating({ ...stride, ...options });
    const length = Math.hypot(...toe.map((v, i) => v - crown[i]));
    expect(grip.upper * length).toBeCloseTo(0.036, 5);
    return length * (grip.lower - grip.upper);
  };
  it(hand + " keeps the steering hand at the butt and slides the lower glove with leverage", () => {
    const carry = grip({ blade: heel });
    const extended = grip({ blade: [0, 0.039, 1.23] });
    const brace = grip({ faceoff: { weight: 1, depth: 0.61 } });
    const pressure = grip({ release: followThrough(shot, 42) });
    const passGrip = grip({ release: followThrough(pass, 42) });
    expect(extended).toBeLessThan(carry - 0.06);
    expect(passGrip).toBeGreaterThan(carry + 0.02);
    expect(pressure).toBeGreaterThan(passGrip + 0.03);
    expect(brace).toBeGreaterThan(0.42);
    expect(extended).toBeGreaterThan(0.23);
  });
  it(hand + " keeps blade contact through the release and sweeps lower on a pass", () => {
    const at = (stroke: typeof pass, tick: number) => {
      const release = followThrough(stroke, tick);
      return skating({ ...stride, release, swing: release?.swing ?? 0 });
    };
    const carrying = skating({ ...stride, blade: heel });
    const frame = at(shot, 42);
    expect(frame.toe).toEqual(heel);
    expect(frame.crown).toEqual(carrying.crown);
    expect(at(shot, 42.01).toe[1]).toBeLessThan(0.041);
    expect(at(pass, 42.7).toe[1]).toBeLessThan(at(shot, 42.7).toe[1] - 0.1);
    expect(at(shot, 45)).toEqual(skating(stride));
    expect(at(shot, 42)).toEqual(frame);
  });
}
