import { it, expect } from "vitest";
import { Vector3 } from "three";
import { skaterGloves } from "./skaterGlove";
import { CharacterRig, Wardrobe, jointsOf } from "@blipit/sports-core/stage";
import { skating } from "../skate";
import { portraitGrip } from "./portraitGrip";
import { makeTeam, makePlayer } from "@blipit/league";
import { shaft } from "./stick";

for (const hand of ["L", "R"] as const) {
  const rest = (goalie: boolean) =>
    skating({
      t: 0,
      pace: 0,
      yaw: 0,
      edge: 0,
      aim: 0,
      swing: 0,
      goalie,
      hand,
      pose: true,
      official: false,
      butterfly: 0,
      check: 0,
    });
  it("keeps the " + hand + " shot steering hand in line with the forearm", () => {
    const { body, crown, toe, grip } = portraitGrip(hand, rest(false).body);
    expect(Math.abs(toe[0] - crown[0]) * (grip.lower - grip.upper)).toBeGreaterThan(0.24);
    const guide = new Vector3(...crown).lerp(new Vector3(...toe), grip.lower);
    // With the stick out front the guide should clear the midline onto its own side.
    expect(guide.x * (hand === "L" ? 1 : -1)).toBeGreaterThan(0.025);
    expect(guide.z).toBeGreaterThan(0.45);
    const joints = jointsOf(body);
    const axis = new Vector3(...toe).sub(new Vector3(...crown)).normalize();
    for (const side of ["l", "r"] as const) {
      const upper = (hand === "L") === (side === "r");
      const wrist = new Vector3(...joints[side === "l" ? "hand_l" : "hand_r"]);
      const elbow = new Vector3(...joints[side === "l" ? "lowerarm_l" : "lowerarm_r"]);
      const shoulder = new Vector3(...joints[side === "l" ? "upperarm_l" : "upperarm_r"]);
      // A hanging upper arm and a bent elbow should leave room between the
      // steering glove and sweater. The lower arm reaches across the hips.
      expect(elbow.y).toBeLessThan(shoulder.y - 0.16);
      expect(elbow.z).toBeLessThan(wrist.z - 0.12);
      expect(elbow.x * (side === "l" ? 1 : -1)).toBeGreaterThan(0.16);
      if (upper) {
        expect(Math.abs(wrist.x)).toBeLessThan(0.28);
        expect(Math.abs(wrist.y - elbow.y)).toBeLessThan(0.09);
      }
      const palm = new Vector3(...crown).lerp(new Vector3(...toe), upper ? grip.upper : grip.lower);
      const through = palm.sub(wrist);
      expect(through.length()).toBeCloseTo(0.086, 3);
      expect(Math.abs(through.dot(axis))).toBeLessThan(0.001);
      if (upper) {
        expect((through.angleTo(wrist.sub(elbow)) * 180) / Math.PI).toBeLessThan(30);
        expect(through.z).toBeGreaterThan(0.075);
      }
    }
  });
  it("aligns the steering and guide palms with the gloves for " + hand + " shots", () => {
    const team = makeTeam("portrait", 0),
      w = new Wardrobe(),
      rig = new CharacterRig();
    const gloves = skaterGloves({
      w,
      team,
      near: true,
      p: { ...team.players[0], hand },
      base: team.home,
      trim: team.secondary,
      accent: "#ffffff",
      trousers: "#112233",
      goalie: false,
      official: false,
      line: false,
      build: 0,
      muscle: 0,
    });
    const mesh = w.dress(rig);
    gloves.bind(mesh);
    const pose = portraitGrip(hand, rest(false).body);
    rig.apply(pose.body);
    gloves.pose(mesh, pose.crown, pose.toe, pose.grip, false);
    for (const side of ["l", "r"] as const) {
      const bone = mesh.skeleton.getBoneByName("hand_" + side + "_glove")!;
      const back = new Vector3(0, 0, 1).applyQuaternion(bone.quaternion);
      const upper = (hand === "L") === (side === "r");
      const palm = new Vector3(...(side === "l" ? pose.body.palmL : pose.body.palmR));
      expect(back.dot(palm)).toBeCloseTo(-1, 5);
      const fingers = new Vector3(0, 1, 0).applyQuaternion(bone.quaternion);
      const joints = jointsOf(pose.body);
      const arm = new Vector3(...joints[side === "l" ? "hand_l" : "hand_r"]).sub(
        new Vector3(...joints[side === "l" ? "lowerarm_l" : "lowerarm_r"]),
      );
      expect(arm.angleTo(fingers)).toBeLessThan(Math.PI / 6);
      if (upper) {
        // The upper backhand faces up and in. A camera-facing backhand
        // would force the fingers straight down and lift the elbow.
        expect(back.y).toBeGreaterThan(0.5);
        expect(fingers.z).toBeGreaterThan(0.92);
      } else {
        // The guide hand reaches under the shaft with the thumb above it.
        expect(fingers.z).toBeGreaterThan(0.67);
        expect(back.y).toBeLessThan(-0.5);
        // The exposed thumb cap closes over the index edge, not the middle
        // of a clenched fist. Sample the guard outside the curled fingers.
        const { position, skinIndex } = mesh.geometry.attributes;
        const anchor = mesh.skeleton.bones.indexOf(bone);
        const cap: number[] = [];
        for (let i = 0; i < position.count; i++) {
          if (skinIndex.getX(i) === anchor && position.getY(i) > 0 && position.getZ(i) < -0.063)
            cap.push(position.getX(i) * (side === "l" ? 1 : -1));
        }
        expect(cap.length).toBeGreaterThan(0);
        expect(Math.min(...cap)).toBeGreaterThan(0.032);
      }
      const along = new Vector3(side === "l" ? 1 : -1, 0, 0).applyQuaternion(bone.quaternion);
      expect(
        along.dot(new Vector3(...pose.toe).sub(new Vector3(...pose.crown)).normalize()),
      ).toBeCloseTo(1, 5);
    }
  });
  for (const goalie of [false, true])
    it(
      "plants the " + hand + (goalie ? " goalie" : " skater") + " stick with a continuous heel",
      () => {
        const player = makePlayer("portrait", goalie ? 18 : 0);
        const stick = shaft({ ...player, hand }, goalie, true);
        const { toe, crown } = goalie ? rest(true) : portraitGrip(hand, rest(false).body);
        const heel = new Vector3(...toe);
        heel.y = stick.restHeight;
        const direction = heel
          .clone()
          .sub(new Vector3(...crown))
          .normalize();
        stick.poseGrip?.(direction);
        const blade = stick.blade.geometry;
        const a = blade.attributes.position;
        const yaw = stick.portraitYaw;
        const up = new Vector3(0, 1, 0);
        const center = new Vector3();
        for (let i = 0; i < 16; i++) center.add(new Vector3().fromBufferAttribute(a, i));
        center.divideScalar(16).applyAxisAngle(up, yaw);
        expect(center.y).toBeGreaterThan(0.06);
        expect(center.clone().cross(direction).length()).toBeLessThan(0.012);
        // Measure along the blade before yaw. Depth is the largest gap
        // between the curved centre line and its heel-to-toe chord.
        const tip = new Vector3();
        for (let i = a.count - 16; i < a.count; i++)
          tip.add(new Vector3().fromBufferAttribute(a, i));
        tip.divideScalar(16);
        expect(tip.x * (hand === "L" ? -1 : 1)).toBeGreaterThan(goalie ? 0.01 : 0.04);
        let depth = 0;
        for (let row = 6 * 16; row < a.count; row += 16) {
          const x = (a.getX(row) + a.getX(row + 8)) / 2;
          depth = Math.max(
            depth,
            Math.abs(tip.x * a.getZ(row) - tip.z * x) / Math.hypot(tip.x, tip.z),
          );
        }
        expect(depth).toBeGreaterThan(goalie ? 0.003 : 0.013);
        expect(depth).toBeLessThan(goalie ? 0.006 : 0.017);
        if (!goalie) {
          const row = a.count - 16 * 5;
          expect((a.getX(row + 8) - a.getX(row)) * (hand === "L" ? 1 : -1)).toBeGreaterThan(0.009);
        }
        blade.computeBoundingBox();
        const gap = heel.y + blade.boundingBox!.min.y;
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThan(0.002);
      },
    );
}
