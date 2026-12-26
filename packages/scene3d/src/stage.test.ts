import { expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { makeLeague } from "@blipit/league";
import { frame, start, step } from "@blipit/engine";
import { FrameGovernor, jointsOf } from "@blipit/sports-core/stage";
import { frameShot, sample } from "./director";
import { skating } from "./skate";
import { rim } from "./rink";
import { cameraChoices, cameras } from "./cameras";

it("uses the snapshot without changing live statistics or extending a jump", () => {
  const [away, home] = makeLeague();
  const g = start(away, home, "arena");
  step(g);
  const before = frame(g);
  step(g);
  const next = frame(g);
  next.puck.x = 2;
  const check = structuredClone(next);
  expect(sample(before, next, 0.5).puck.x).toEqual(1);
  expect(sample(before, { ...next, event: "faceoff" }, 0.5).puck.x).toEqual(2);
  expect(sample(next, before, 0.5)).toEqual(before);
  expect(next).toEqual(check);
  expect(cameraChoices([away, home])).toHaveLength(cameras.length + 40);
});
it("meets the corner curve and holds the puck in both phone and TV framings", () => {
  const points = [0, 0.13, 0.255, 0.31, 0.38, 0.45, 0.52, 0.66, 0.75, 0.8, 0.904, 0.958, 1];
  for (const t of points) {
    const [x, y] = rim(t);
    expect(Math.hypot(Math.max(0, Math.abs(x) - 72), Math.max(0, Math.abs(y) - 14.5))).toBeCloseTo(
      28,
    );
    for (const mode of ["Director", "Wide", "Overhead", "End zone"])
      for (const aspect of [0.74, 1.78]) {
        const v = frameShot(
          mode,
          { x, y, z: 0, vx: 0, vy: 0, vz: 0, owner: -1 },
          aspect,
          Math.min(1, Math.abs(x) / 80),
        );
        const camera = new PerspectiveCamera(v.fov, aspect, 1, 600);
        camera.position.set(...v.eye);
        camera.lookAt(...v.target);
        camera.updateMatrixWorld();
        const screen = new Vector3(x, 0.1, y).project(camera);
        expect(
          Math.max(Math.abs(screen.x), Math.abs(screen.y)),
          mode + " " + t + " " + aspect,
        ).toBeLessThan(1);
      }
  }
});
it("drives a left and right shot across the blade, glides, leans and spreads the goalie pads", () => {
  const stride = {
    t: 0,
    pace: 0.8,
    yaw: 0,
    edge: 0.6,
    aim: 0,
    swing: 0,
    goalie: false,
    official: false,
    butterfly: 0,
    check: 0,
    hand: "L" as const,
  };
  const a = skating(stride);
  const b = skating({ ...stride, hand: "R" });
  expect(a.toe[0]).toEqual(-b.toe[0]);
  expect(skating({ ...stride, swing: 1 }).toe[1]).toBeGreaterThan(a.toe[1]);
  const joints = jointsOf(a.body);
  expect(joints.calf_l[2]).toBeGreaterThan(joints.foot_l[2]);
  expect(joints.foot_r[1]).toBeCloseTo(0.16);
  const goalie = skating({ ...stride, goalie: true, butterfly: 1 });
  expect(goalie.body.footL[0]).toBeGreaterThan(a.body.footL[0]);
  expect(goalie.body.pelvis[1]).toBeLessThan(a.body.pelvis[1]);
});
it("reduces render resolution on a slow device and restores it if the cut does not help", () => {
  let resolution = 2;
  const speed = new FrameGovernor({ min: 0.5, max: 2 }, (r) => (resolution = r));
  for (let i = 0; i < 45; i++) speed.sample(0.07);
  expect(resolution).toBeLessThan(2);
  for (let i = 0; i < 45; i++) speed.sample(0.07);
  expect(resolution).toBe(2);
});
