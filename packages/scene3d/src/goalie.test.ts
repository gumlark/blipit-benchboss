import { expect, it } from "vitest";
import { Vector3 } from "three";
import { catcher } from "./athlete/gloves";
import { frame, start, step, type Frame } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { jointsOf } from "@blipit/sports-core/stage";
import { keeperRead, type Read } from "./athlete/goalie";
import { keeperPads } from "./athlete/skates";
import { skating } from "./skate";
import { sample } from "./director";

const [away, home] = makeLeague();
const crease = frame(start(away, home, "winter0"));
const actor = { i: 18, slot: 18, side: 0 as const, x: -84, y: 0, vx: 0, vy: 0, action: "save" };
function contact(x: number, z: number, age = 0, freeze = false): Frame {
  return {
    ...crease,
    players: [actor],
    tick: 51 + age,
    event: age ? "" : freeze ? "whistle" : "save",
    signal: freeze ? "Covered by Xu" : "",
    puck: { owner: -1, x: -83, y: -x / 0.3048, z: 0.3, vx: 18, vy: 0, vz: 4 },
    saveContact: {
      tick: 51,
      goalie: 18,
      x: -83,
      y: -x / 0.3048,
      z: z / 0.3048,
      response: freeze ? "freeze" : "rebound",
    },
  };
}
function stance(hand: "L" | "R", read: Read) {
  const result = skating({
    goalie: true,
    hand,
    t: 0,
    pace: 0,
    edge: 0,
    yaw: read.front,
    aim: 0,
    official: false,
    swing: 0,
    butterfly: read.drop,
    save: read,
    check: 0,
  });
  if (!("hit" in result)) throw Error("Missing point of contact");
  const joints = jointsOf(result.body);
  return { ...result, joints };
}
for (const hand of ["L", "R"] as const) {
  const gloved = hand === "L" ? 1 : -1;
  it("meets high shots on the " + hand + " catcher and its opposite blocker", () => {
    for (const side of [gloved, -gloved])
      for (const h of [0.64, 0.94, 1.12]) {
        const f = contact(side * 0.61, h);
        const read = keeperRead(f, actor, hand, 1)!;
        const catching = side === gloved;
        expect(read.piece).toBe(catching ? "glove" : "blocker");
        const { hit, crown, joints } = stance(hand, read);
        const wrist = side > 0 ? joints.hand_l : joints.hand_r;
        const grip = gloved === 1 ? joints.hand_r : joints.hand_l;
        expect(Math.hypot(hit[0] - wrist[0], hit[1] - wrist[1], hit[2] - wrist[2])).toBeLessThan(
          0.2,
        );
        expect(Math.abs(hit[0] - side * 0.61)).toBeLessThan(0.04);
        expect(Math.abs(hit[1] - h)).toBeLessThan(0.04);
        expect(new Vector3(...grip).distanceTo(new Vector3(...crown))).toBeLessThan(0.076);
        expect(Math.sign(hit[0])).toBe(side);
      }
  });
}
it("seals the five-hole with the stick and pads on the ice, then recovers from a rebound", () => {
  const pads = keeperPads({ p: away.players[18], team: away, trim: away.secondary, near: false });
  for (const x of [0, 0.51, -0.58]) {
    const read = keeperRead(contact(x, 0.084), actor, "L", 1)!;
    const { body, hit, toe } = stance("L", read);
    expect(read.piece).toBe(x === 0 ? "stick" : "pad");
    expect(read.contact).toBe(1);
    expect(hit[0]).toBeCloseTo(x);
    expect(hit[1]).toBeLessThan(0.11);
    if (x === 0) expect(hit[1]).toBeCloseTo(toe[1]);
    pads.align(body, read.drop);
    for (const mesh of pads.meshes) {
      mesh.updateMatrix();
      const p = new Vector3();
      const geometry = mesh.geometry.attributes.position;
      let low = Infinity,
        middle = Infinity,
        top = -Infinity;
      for (let i = 0; i < geometry.count; i++) {
        p.fromBufferAttribute(geometry, i).applyMatrix4(mesh.matrix);
        low = Math.min(low, p.y);
        top = Math.max(top, p.y);
        middle = Math.min(middle, Math.abs(p.x - body.pelvis[0]));
      }
      expect(low).toBeGreaterThan(-0.004);
      expect(low).toBeLessThan(0.01);
      expect(top).toBeLessThan(0.305);
      expect(middle).toBeLessThan(0.013);
    }
    const recover = keeperRead(contact(x, 0.084, 2), actor, "L", 1)!;
    expect(recover.contact).toBe(0);
    expect(recover.drop).toBeLessThan(read.drop);
    expect(keeperRead(contact(x, 0.084, 4), actor, "L", 1)?.drop).toBe(0);
  }
});
it("reads the incoming puck, reacts to a changed angle and folds over a covered puck", () => {
  const f = contact(0.2, 0.15);
  delete f.saveContact;
  const track = { ...actor, action: "track" };
  f.puck = { ...f.puck, x: -68, vx: -100, vy: 8, z: 2.6, y: 0 };
  const near = keeperRead(f, track, "L", 1)!;
  expect(near.piece).toBe("blocker");
  expect(near.contact).toBe(0);
  f.puck.vy = -8;
  expect(keeperRead(f, track, "L", 1)?.piece).toBe("glove");
  expect(keeperRead({ ...f, puck: { ...f.puck, vx: 90 } }, track, "L", 1)).toBeUndefined();
  const saved = contact(0.2, 0.15, 2, true);
  const { joints, hit, body } = stance("L", keeperRead(saved, actor, "L", 1)!);
  expect(body.palmL[1]).toBeLessThan(-0.85);
  expect(joints.hand_l[1]).toBeLessThan(0.3);
  expect(hit[1]).toBeLessThan(0.09);
  expect(keeperRead({ ...saved, saveContact: undefined }, actor, "L", 1)?.contact).toBe(1);
});
it("replays real frozen shots, pad deflections and glove outlets without moving the simulation", () => {
  const g = start(away, home, "winter0"),
    pieces = new Set(),
    outcomes = new Set();
  let before = frame(g);
  for (let i = 0; i < 10000; i++) {
    step(g);
    if (g.saveContact?.tick === g.tick) {
      const f = frame(g),
        copy = structuredClone(f),
        i = f.saveContact!.goalie;
      const a = f.players.find((p) => p.i === i)!;
      const p = g.teams[a.side].players[a.slot];
      const read = keeperRead(f, a, p.hand, p.height / 72)!;
      expect(read.contact).toBe(1);
      expect(keeperRead(sample(before, f, 0), a, p.hand, p.height / 72)?.contact).toBe(0);
      const repeated = keeperRead(copy, a, p.hand, p.height / 72)!;
      expect(stance(p.hand, read).hit).toEqual(stance(p.hand, repeated).hit);
      expect(frame(g)).toEqual(copy);
      pieces.add(read.piece);
      outcomes.add(f.saveContact!.response);
    }
    before = frame(g);
  }
  expect(outcomes).toEqual(new Set(["freeze", "outlet", "rebound"]));
  expect(pieces).toEqual(new Set(["glove", "blocker", "pad", "stick", "chest"]));
}, 20000);

it("gives both catches a deep open basket between the padded finger and thumb wings", () => {
  for (const near of [false, true]) {
    const measure = (k: number) => {
      let wings = 0,
        open = 0,
        deep = -Infinity,
        rim = Infinity;
      catcher({ near, p: away.players[18], team: away }, k, (g) => {
        const a = g.attributes.position;
        for (let i = 0; i < a.count; i++) {
          const x = a.getX(i) * k,
            y = a.getY(i),
            z = a.getZ(i);
          if (y > 0.164 && y < 0.218) {
            if (Math.abs(x) < 0.023) {
              open++;
              deep = Math.max(deep, z);
              expect(g.type).toBe("TubeGeometry");
            }
            if (Math.abs(x) > 0.097 && Math.abs(x) < 0.16) {
              wings++;
              rim = Math.min(rim, z);
            }
          }
        }
        g.dispose();
      });
      expect(open).toBeGreaterThan(4);
      expect(wings).toBeGreaterThan(30);
      expect(deep - rim).toBeGreaterThan(0.07);
      return [deep, rim];
    };
    const a = measure(-1),
      b = measure(1);
    expect(a[0]).toBeCloseTo(b[0], 2);
    expect(a[1]).toBeCloseTo(b[1], 2);
  }
});

it("keeps the pad faces apart through the entire butterfly descent", () => {
  const pads = keeperPads({ p: away.players[18], team: away, trim: away.secondary, near: true });
  const base = keeperRead(contact(0.15, 0.24), actor, "L", 1)!;
  for (let i = 0; i <= 20; i++) {
    const drop = i / 20;
    const { body } = stance("L", { ...base, drop });
    pads.align(body, drop);
    for (const [index, mesh] of pads.meshes.entries()) {
      mesh.updateMatrix();
      const point = new Vector3();
      const vertices = mesh.geometry.attributes.position;
      let nearest = Infinity,
        bottom = Infinity;
      for (let j = 0; j < vertices.count; j++) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(mesh.matrix);
        nearest = Math.min(nearest, (point.x - body.pelvis[0]) * (index === 1 ? 1 : -1));
        bottom = Math.min(bottom, point.y);
      }
      expect(nearest).toBeGreaterThanOrEqual(-0.002);
      expect(bottom).toBeGreaterThan(-0.005);
    }
  }
});
