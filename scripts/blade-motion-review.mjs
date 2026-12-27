// Optional offline lab. See docs/blade-motion.md. No browser or Rapier dependency in the game.
import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve, relative, isAbsolute, sep, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// A worktree can share node_modules with a different revision. Resolve all
// internal imports (including those inside the renderer) in this checkout.
const workspace = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith("@blipit/")) return next(name, context);
    const [, pkg, ...entry] = name.split("/");
    const dir = new URL(`../packages/${pkg}/`, import.meta.url);
    const manifest = JSON.parse(readFileSync(new URL("package.json", dir), "utf8"));
    const target = manifest.exports[[".", ...entry].join("/")];
    assert.equal(typeof target, "string", "Missing local export " + name);
    return next(new URL(target, dir).href, context);
  },
});
const { start, step, info, frame } = await import("@blipit/engine");
const { makeLeague } = await import("@blipit/league");
const { skaterHeel, skaterBladeYaw } = await import("../packages/scene3d/src/bladeContact.ts");
const { orient, strideState } = await import("../packages/scene3d/src/motion.ts");
workspace.deregister();

assert(process.argv[2], "Supply an isolated path to @dimforge/rapier3d-compat");
const root = realpathSync(process.argv[2]);
const path = relative(realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), "..")), root);
assert(isAbsolute(path) || path.startsWith(".." + sep), "Keep the package outside the checkout");
const meta = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
assert.equal(meta.name, "@dimforge/rapier3d-compat");
assert.equal(meta.version, "0.21.0");
const R = await import(pathToFileURL(resolve(root, "dist/rapier.mjs")).href);
await R.init();

// Feet and seconds in the rink plane, converted to metres with Y up at each cast.
const ft = 0.3048,
  mm = ft * 1000,
  radius = 0.125,
  half = 0.035,
  span = 0.05;
const disc = new R.Cylinder(ft / 24, ft * radius),
  stick = new R.Cuboid(ft * half, 0.1 * ft, 0.5 * ft);
const vector = (x, y) => ({ x: x * ft, y: 0, z: y * ft });
const yaw = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
const id = yaw(0);
const round = (x) => Number(x.toFixed(4));
const distance = (x, y) => Math.sqrt(x * x + y * y);

// Read both sides from a running match. The release pose is the snap pose used
// on a replay seek. It does not include the history of a smoothly turning torso.
function shots() {
  const [away, home] = makeLeague(),
    samples = [];
  for (const [seed, ticks] of Object.entries({
    goalie8: [40, 58, 128, 185],
    goalie72: [21, 65],
    save168: [34],
    release35: [36],
  })) {
    const g = start(away, home, seed);
    for (let i = 0; i < ticks.at(-1); i++) {
      const carrier = g.puck.owner;
      step(g);
      if (!ticks.includes(g.tick)) continue;
      const f = frame(g),
        p = f.puck,
        a = f.players.find((actor) => actor.i === g.last),
        player = info(g, g.last);
      assert(
        g.releaseAt === g.tick &&
          g.flight === "shot" &&
          carrier === g.last &&
          p.owner === -1 &&
          p.z === 0 &&
          a?.action === "shoot",
        seed + " " + g.tick + " changed",
      );
      assert.deepEqual(g.releasePoint, { x: p.x, y: p.y });
      const model = strideState(a.i);
      const angle = orient(model, a, f, 0, true);
      const scale = player.height / 72 / ft;
      const d = distance(p.x - a.x, p.y - a.y) / scale;
      const [x, , z] = skaterHeel(
        player.hand,
        Math.sin(angle) * d,
        Math.cos(angle) * d,
        player.height / 72,
      );
      const c = Math.cos(model.yaw),
        s = Math.sin(model.yaw);
      samples.push({
        name: seed + "/" + g.tick,
        hand: player.hand,
        point: [p.x, p.y],
        vx: p.vx,
        vy: p.vy,
        hx: a.vx,
        hy: a.vy,
        // Set the local origin at the puck to keep the f32 queries near zero.
        x: a.x - p.x + scale * (x * c + z * s),
        y: a.y - p.y + scale * (z * c - x * s),
        angle: model.yaw + skaterBladeYaw(player.hand),
        clamped: z === 0.28,
        omega: 0,
        begin: 0,
      });
    }
  }
  assert.equal(samples.length, 8);
  for (const k of ["vx", "vy", "hx", "hy"])
    assert(samples.some((s) => s[k] > 0) && samples.some((s) => s[k] < 0));
  assert.equal(new Set(samples.map((s) => s.hand)).size, 2);
  return samples;
}

// Preserve both recorded velocities. Slide the blade along its centreline
// to target controlled heel and toe clearances at t=0. Rotation can move
// the actual closest approach to either side of that instant.
function* controls(samples) {
  for (const s of samples) {
    const angle = Math.atan2(s.hy - s.vy, s.vx - s.hx);
    const stations = [0.5];
    for (const offset of [-8, -2, -0.5, -0.05, 0.05, 0.5, 2, 8]) {
      const gap = radius + offset / mm;
      stations.push(-gap, 1 + gap);
    }
    for (const omega of [-12, 12])
      for (const station of stations)
        for (const begin of [-0.025, -0.0265, -0.028])
          yield {
            ...s,
            angle,
            omega,
            begin,
            x: -station * Math.sin(angle),
            y: -station * Math.cos(angle),
          };
  }
}

function reference({ x, y, vx, vy, hx, hy, angle, omega, begin }) {
  const dx = vx - hx,
    dy = vy - hy;
  function gap(t) {
    const a = angle + omega * t,
      c = Math.cos(a),
      s = Math.sin(a);
    const rx = dx * t - x,
      ry = dy * t - y;
    const u = rx * c - ry * s,
      v = rx * s + ry * c;
    return distance(Math.max(0, Math.abs(u) - half), Math.max(0, -v, v - 1)) - radius;
  }
  const n = 12500,
    dt = span / n;
  let min = Infinity,
    entry = null;
  for (let i = 0; i <= n; i++) {
    const t = begin + i * dt;
    const g = gap(t);
    min = Math.min(g, min);
    if (g <= 0 && entry === null) entry = i * dt;
  }
  // Every instant is within dt/2 of a sample. Only distances outside the
  // grid uncertainty plus the stated tolerance are unambiguous.
  const error = ((distance(dx, dy) + Math.abs(omega) * distance(1, half)) * dt) / 2;
  return {
    entry,
    gapMm: (elapsed) => gap(begin + elapsed) * mm,
    min: min * mm,
    uncertainty: error * mm,
    clear: Math.abs(min * mm) > 0.18 + error * mm,
  };
}

// Express the entire linear puck path relative to the translating heel.
// Bound its projection on both axes in the midpoint frame. The centre
// chord and the corners can rotate different amounts within a fine cast.
function possible({ x, y, vx, vy, hx, hy, angle, omega }, t, duration, guard) {
  const a = angle + omega * (t + duration / 2),
    c = Math.cos(a),
    s = Math.sin(a);
  const rx = (vx - hx) * t - x,
    ry = (vy - hy) * t - y;
  const x1 = rx + (vx - hx) * duration,
    y1 = ry + (vy - hy) * duration;
  const u = rx * c - ry * s,
    v = rx * s + ry * c,
    U = x1 * c - y1 * s,
    V = x1 * s + y1 * c;
  const du = Math.max(0, Math.min(u, U) - half, -half - Math.max(u, U));
  const dv = Math.max(0, Math.min(v, V) - 1, -Math.max(v, V));
  const limit = radius + ((0.5 + distance(0.5, half)) * Math.abs(omega) * duration) / 2 + guard;
  return du * du + dv * dv <= limit * limit;
}

function sweep(sample, rate, guard, counts) {
  const { x, y, vx, vy, hx, hy, angle, omega, begin } = sample;
  const leaves = 64,
    dt = 1 / (rate * leaves),
    velocity = vector(vx, vy);
  function visit(i, count) {
    const t = begin + i * dt;
    if (guard !== null) {
      counts.bounds++;
      if (!possible(sample, t, count * dt, guard)) return null;
    }
    if (count > 1) return visit(i, count / 2) ?? visit(i + count / 2, count / 2);
    const a = angle + omega * t,
      b = a + omega * dt;
    const centre = vector(x + hx * t + 0.5 * Math.sin(a), y + hy * t + 0.5 * Math.cos(a));
    const chord = vector(
      hx + (0.5 * (Math.sin(b) - Math.sin(a))) / dt,
      hy + (0.5 * (Math.cos(b) - Math.cos(a))) / dt,
    );
    counts.casts++;
    const hit = disc.castShape(
      vector(vx * t, vy * t),
      id,
      velocity,
      stick,
      centre,
      yaw((a + b) / 2),
      chord,
      0,
      dt,
      true,
    );
    if (!hit) return null;
    assert(hit.time_of_impact >= 0 && hit.time_of_impact <= dt + 1e-8);
    return i * dt + hit.time_of_impact;
  }
  const stride = guard !== null ? leaves : 1;
  for (let i = 0; i < rate * span * leaves; i += stride) {
    const result = visit(i, stride);
    if (result !== null) return result;
  }
  return null;
}

function score(cases, times) {
  let hits = 0,
    misses = 0,
    lost = 0,
    falseHits = 0,
    ambiguous = 0,
    disagreements = 0;
  const errors = [];
  for (const [i, { r }] of cases.entries()) {
    const hit = times[i];
    if (!r.clear) {
      ambiguous++;
      if ((hit === null) !== (r.entry === null)) disagreements++;
    } else if (r.entry === null) {
      misses++;
      if (hit !== null) falseHits++;
    } else {
      hits++;
      if (hit === null) lost++;
      else errors.push(Math.abs(hit - r.entry) * 1e6);
    }
  }
  errors.sort((a, b) => a - b);
  const us = (p) => round(errors[Math.ceil(errors.length * p) - 1]);
  assert.equal(lost, 0, "Missing a clear geometric hit");
  return {
    hits,
    misses,
    lost,
    falseHits,
    ambiguous,
    disagreements,
    p50us: us(0.5),
    p95us: us(0.95),
    maxUs: us(1),
  };
}

// The wider margin keeps this Rapier version's early reports in the sample.
const wider = 2 / mm,
  tight = 0.001;
function verify(cases, rate) {
  function batch(guard) {
    const counts = { bounds: 0, casts: 0 };
    const start = performance.now();
    const times = cases.map(({ s }) => sweep(s, rate, guard, counts));
    return { times, stats: { ...counts, ms: round(performance.now() - start) } };
  }
  const fixed = batch(null),
    pruned = batch(wider),
    narrow = batch(tight);
  assert.deepEqual(pruned.times, fixed.times, "The 2 mm guard changed Rapier's result");
  const gaps = [];
  for (const [i, expected] of fixed.times.entries()) {
    if (narrow.times[i] === expected) continue;
    assert.notEqual(expected, null);
    const { s, r } = cases[i];
    const gap = r.gapMm(expected);
    assert(gap > 0, "The tight guard skipped an actual overlap");
    gaps.push(round(gap));
    if (r.clear)
      console.log("Clear divergence", s.name, s.begin, s.omega, round(r.min), round(gap));
  }
  const tightScore = score(cases, narrow.times);
  assert.equal(tightScore.falseHits, 0, "Tight guard reported a clear miss as a hit");
  console.log({
    rate,
    fixed: fixed.stats,
    adaptive: pruned.stats,
    tight: narrow.stats,
    gaps,
    full: score(cases, fixed.times),
    tightScore,
  });
}

const samples = shots();
console.log(
  "Seed/tick, hand, [point, puck velocity, skater velocity], reach clamp, initial gap (mm), 120/400 Hz entry (µs)",
);
for (const s of samples) {
  const r = reference(s);
  const results = [120, 400].map((rate) => {
    const counts = { bounds: 0, casts: 0 };
    const t = sweep(s, rate, null, counts);
    assert.equal(t, sweep(s, rate, wider, counts));
    assert.equal(t === null, r.entry === null);
    return t === null ? null : round(t * 1e6);
  });
  console.log(
    s.name,
    s.hand,
    [...s.point, s.vx, s.vy, s.hx, s.hy].map(round),
    s.clamped,
    round(r.gapMm(0)),
    results,
  );
}
const cases = Array.from(controls(samples), (s) => ({ s, r: reference(s) }));
assert.equal(cases.length, 816);
let comparable = 0,
  flipped = 0;
for (const { s, r } of cases) {
  const held = reference({ ...s, hx: 0, hy: 0 });
  if (!r.clear || !held.clear) continue;
  comparable++;
  if ((r.entry === null) !== (held.entry === null)) flipped++;
}
assert(flipped > 0, "The negative control must expose heel translation");
console.log({
  cases: cases.length,
  maxGridErrorMm: round(Math.max(...cases.map(({ r }) => r.uncertainty))),
  comparable,
  flipped,
});
for (const rate of [120, 400]) verify(cases, rate);
