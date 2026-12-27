// Standalone fixture. Point at an isolated npm install, never the app dependency tree.
// See docs/physics-evaluation.md for assumptions, controls and repeat instructions.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { cpus } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const root = process.argv[2];
assert(root, "Pass the path to a scratch node_modules/@dimforge/rapier3d-compat directory");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
assert.equal(pkg.name, "@dimforge/rapier3d-compat");
assert.equal(pkg.version, "0.21.0");
const entry = resolve(root, "dist/rapier.mjs");
const now = () => performance.now();
const initial = now();
const R = await import(pathToFileURL(entry).href);
const imported = now();
await R.init();
const ready = now();

// The engine uses feet with z up. Use metres with y up in this fixture.
// Height is measured from the ice to the puck's centre. No ice or drag here:
// each test isolates one contact, or one free flight, above the surface.
const ft = 0.3048;
const hz = 120;
const radius = 0.125; // feet
const height = 2;
const puckMassKg = 0.17;
assert(puckMassKg >= 0.156 && puckMassKg <= 0.17, "IIHF rule 13.1 puck mass");
function checkPuck(body) {
  assert(body.isDynamic());
  assert.equal(body.mass(), Math.fround(puckMassKg), "Check the effective Rapier body mass");
}
const tests = ["gravity", "bank", "post", "pad"];
function scene(test, offset = 0, ccd = true) {
  const world = new R.World({ x: 0, y: -32 * ft, z: 0 });
  world.timestep = 1 / hz;
  world.maxCcdSubsteps = ccd ? 4 : 0;
  const shape = R.ColliderDesc;
  const solid = (collider, x, z, bounce) =>
    world.createCollider(
      collider
        .setTranslation(x * ft, height * ft, z * ft)
        .setFriction(0)
        .setRestitution(bounce),
    );
  let x = 0,
    z = 0,
    vx = 0,
    vz = 0;
  if (test === "bank") {
    solid(shape.cuboid(10 * ft, 2 * ft, 0.25 * ft), 0, 42.75, 0.77);
    z = 35;
    vx = 30;
    vz = 75;
  } else if (test === "post") {
    solid(shape.cylinder(2 * ft, ft / 12), 89, 3, 0.66);
    x = 80 + offset;
    z = 3;
    vx = 150;
  } else if (test === "pad") {
    // Fixed tilted pad in plan view. This cannot decide whether a save occurred.
    const tilted = shape.cuboid(0.15 * ft, 2 * ft, 1 * ft);
    tilted.setRotation({ x: 0, y: 0.195090322, z: 0, w: 0.98078528 });
    solid(tilted, 86, 0, 0.3);
    x = 78;
    vx = 100;
  }
  const body = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(x * ft, height * ft, z * ft)
      .setLinvel(vx * ft, 0, vz * ft)
      .setCcdEnabled(ccd)
      .lockRotations(),
  );
  world.createCollider(
    shape
      .cylinder(ft / 24, radius * ft)
      .setMass(puckMassKg)
      .setFriction(0)
      .setRestitution(0)
      .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
    body,
  );
  checkPuck(body);
  return { world, body };
}

const steps = hz / 5;
function trial(test, offset = 0, ccd = true) {
  const { world, body } = scene(test, offset, ccd);
  try {
    const trace = [];
    for (let i = 0; i < steps; i++) {
      world.step();
      const p = body.translation(),
        v = body.linvel();
      trace.push([p.x, p.z, p.y, v.x, v.z, v.y].map((n) => n / ft));
    }
    return trace;
  } finally {
    world.free();
  }
}

const first = now();
trial("post");
const firstTrialMs = now() - first;
const bytes = (buffer) => ({ raw: buffer.length, gzip: gzipSync(buffer, { level: 9 }).length });
const js = readFileSync(entry);
const wasm = readFileSync(resolve(root, "dist/rapier_wasm3d_bg.wasm"));
const embedded = wasm.toString("base64");
const location = js.indexOf(embedded);
assert(location >= 0, "Revisit inline payload accounting");
const withoutPayload = Buffer.concat([
  js.subarray(0, location),
  js.subarray(location + embedded.length),
]);
console.log({
  node: process.version,
  cpu: cpus()[0].model.trim(),
  package: pkg.version,
  esmWithWasm: bytes(js),
  wasmAlone: bytes(wasm),
  esmWithoutBase64: bytes(withoutPayload),
  importMs: imported - initial,
  initMs: ready - imported,
  firstTrialMs,
});

for (const test of tests) {
  const trace = trial(test);
  assert(trace.flat().every(Number.isFinite));
  for (let i = 0; i < 20; i++) assert.deepEqual(trial(test), trace);
  const [, , h, forward, lateral, vertical] = trace.at(-1);
  if (test === "gravity") {
    assert(Math.abs(h - 1.36) < 0.01 && Math.abs(vertical + 6.4) < 0.01);
  } else if (test === "bank") {
    assert(Math.abs(forward - 30) < 1 && Math.abs(lateral + 75 * 0.77) < 1);
  } else if (test === "post") {
    assert(Math.abs(forward + 150 * 0.66) < 1 && Math.abs(lateral) < 1);
  } else {
    // v' = v − (1 + e) (v · n) n, n = (cos 22.5°, −sin 22.5°)
    assert(Math.abs(forward + 10.96) < 1 && Math.abs(lateral - 45.96) < 1);
  }
  console.log(test, "21 identical traces. Final feet, ft/s", trace.at(-1));
}

// Sample the full range of distances travelled in a step. A post hit here
// requires the puck to return towards the shooter before the test ends.
for (const ccd of [true, false]) {
  let reversed = 0;
  for (let i = 0; i < 40; i++) {
    const trace = trial("post", (150 / hz) * (i / 40), ccd);
    if (trace.at(-1)[3] < 0) reversed++;
  }
  if (ccd) assert.equal(reversed, 40);
  console.log({ ccd, reversed, total: 40 });
}

// Separate solver cost from construction, state extraction and comparison.
// Each batch uses fresh short trajectories with contacts, never empty worlds.
const repeats = 60;
for (const test of tests) {
  const times = [];
  let cpu;
  for (let batch = 0; batch < 11; batch++) {
    if (batch === 1) cpu = process.cpuUsage();
    let ms = 0;
    for (let i = 0; i < repeats; i++) {
      const { world } = scene(test);
      try {
        const start = now();
        for (let k = 0; k < steps; k++) world.step();
        ms += now() - start;
      } finally {
        world.free();
      }
    }
    if (batch) times.push((1000 * ms) / (repeats * steps));
  }
  const { user, system } = process.cpuUsage(cpu);
  times.sort((a, b) => a - b);
  console.log(test, {
    stepWallUs: { min: times[0], median: (times[4] + times[5]) / 2, max: times[9] },
    trialCpuUsWithSetup: (user + system) / (repeats * 10),
  });
}

// The second fixture isolates grazing contacts in local coordinates, with
// gravity disabled. Hit geometry is independent of the Rapier step rates.
const shotSpeed = 150,
  postRadius = 1 / 12,
  halfHeight = 1 / 24;
const rates = [120, 400],
  phases = 8;
const centre = (phase) => 0.025 + phase / phases / rates[0];
const halfWidth = 0.5,
  padSpeed = 18,
  bladeDepth = 0.035;
const tilt = (angle) => ({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) });

function* aims(test) {
  const edge =
    test === "post"
      ? radius + postRadius
      : test === "bar"
        ? halfHeight + postRadius
        : halfWidth + radius;
  // Offset signs describe the nominal distance outside (+) or inside (−)
  // an edge at the reference instant. The surface can move during passage.
  // At ±0.5 mm a blade can come within 0.02 mm of a tangent, below integration precision.
  const fine = test === "blade" ? 1.25 : 0.5;
  const margins = [-20, -8, -2, -fine, fine, 2, 8, 20];
  if (test !== "blade") {
    for (const sign of [-1, 1])
      for (const mm of margins) yield { test, offset: sign * (edge + mm / 304.8), x: 0, mm };
    return;
  }
  for (const angle of [-0.45, 0, 0.45])
    for (const omega of [-24, 24])
      for (const end of [0, 1])
        for (const mm of margins) {
          const tip = end * Math.cos(angle);
          const span = radius + bladeDepth * Math.abs(Math.sin(angle));
          yield {
            test,
            angle,
            omega,
            mm,
            x: end * Math.sin(angle),
            offset: tip + (end ? 1 : -1) * (span + mm / 304.8),
          };
        }
}

// Signed horizontal clearance of a circular puck from the moving rectangle.
// Time is relative to arrival at the aimed feature. Both bodies extend across
// the same height and remain upright, reducing this check to a plan view.
function clearance(aim, t) {
  const x = aim.x + shotSpeed * t;
  let dx, dz;
  if (aim.test === "pad") {
    dx = Math.abs(x) - 0.15;
    dz = Math.abs(aim.offset - padSpeed * t) - halfWidth;
  } else {
    const angle = aim.angle + aim.omega * t;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    dx = Math.abs(x * c - aim.offset * s) - bladeDepth;
    dz = Math.abs(x * s + aim.offset * c - halfWidth) - halfWidth;
  }
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) - radius;
}

function entryTime(aim) {
  const lateral = Math.abs(aim.offset);
  if (aim.test === "post") {
    const r = radius + postRadius;
    return lateral >= r ? null : -Math.sqrt(r * r - lateral * lateral) / shotSpeed;
  }
  if (aim.test === "bar") {
    // The perpendicular section of an upright puck is a rectangle.
    const h = Math.max(0, lateral - halfHeight);
    return h >= postRadius ? null : -(radius + Math.sqrt(postRadius ** 2 - h ** 2)) / shotSpeed;
  }
  // At ±12 ms the puck is beyond the full reach of either moving shape.
  // The puck and any point on the equipment close at < 175 ft/s. Refuse
  // to classify a miss if contact could hide between 2 µs samples. Keep a
  // further 0.0006 ft margin for the position and angle checks in observe.
  const dt = 2e-6;
  let closest = Infinity,
    first = null;
  for (let i = -6000; i <= 6000; i++) {
    const distance = clearance(aim, i * dt);
    if (distance <= 0 && first === null) first = i * dt;
    closest = Math.min(closest, distance);
  }
  assert(Math.abs(closest) > (175 * dt) / 2 + 0.0006, "Ambiguous geometric reference");
  return first;
}

function contactWorld(aim, phase, rate) {
  const world = new R.World({ x: 0, y: 0, z: 0 });
  world.timestep = 1 / rate;
  world.maxCcdSubsteps = 4;
  const t = centre(phase);
  const D = R.RigidBodyDesc,
    C = R.ColliderDesc;
  const { test, offset } = aim;
  const round = test === "post" || test === "bar";
  let moving;
  if (round) {
    const iron = C.cylinder(2 * ft, postRadius * ft);
    if (test === "bar") iron.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 });
    world.createCollider(iron.setFriction(0).setRestitution(0.66));
  } else {
    const pad = test === "pad";
    // Prescribed kinematic pad or blade motion. Only the dynamic puck recoils.
    const motion = D.kinematicVelocityBased();
    if (pad) motion.setTranslation(0, 0, -padSpeed * t * ft).setLinvel(0, 0, padSpeed * ft);
    else
      motion.setRotation(tilt(aim.angle - aim.omega * t)).setAngvel({ x: 0, y: aim.omega, z: 0 });
    const gear = C.cuboid((pad ? 0.15 : bladeDepth) * ft, (pad ? 1 : 0.1) * ft, halfWidth * ft)
      .setTranslation(0, 0, pad ? 0 : halfWidth * ft)
      // Keep the rotation pivot at the heel instead of the box centre of mass.
      .setMassProperties(
        1,
        { x: 0, y: 0, z: pad ? 0 : -halfWidth * ft },
        { x: 1, y: 1, z: 1 },
        tilt(0),
      )
      .setFriction(0)
      .setRestitution(0.3);
    moving = world.createRigidBody(motion);
    assert(moving.isKinematic());
    world.createCollider(gear, moving);
    assert.equal(moving.localCom().z, 0);
  }
  const puck = world.createRigidBody(
    D.dynamic()
      .setTranslation(
        (aim.x - shotSpeed * t) * ft,
        test === "bar" ? offset * ft : 0,
        test === "bar" ? 0 : offset * ft,
      )
      .setLinvel(shotSpeed * ft, 0, 0)
      .setCcdEnabled(true)
      .lockRotations(),
  );
  world.createCollider(
    C.cylinder(halfHeight * ft, radius * ft)
      .setMass(puckMassKg)
      .setRestitution(0)
      .setRestitutionCombineRule(R.CoefficientCombineRule.Max)
      .setFriction(0)
      .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),
    puck,
  );
  checkPuck(puck);
  return { world, handle: puck.handle, gear: moving?.handle };
}

function observe(world, inputs, start, end) {
  const { handle, gear, aim, rate, phase } = inputs;
  const moving = gear === undefined ? null : world.getRigidBody(gear);
  const queue = new R.EventQueue(true);
  const pose = world.getRigidBody(handle);
  const trace = [];
  try {
    for (let step = start; step < end; step++) {
      world.step(queue);
      if (moving) {
        const t = (step + 1) / rate - centre(phase),
          pos = moving.translation(),
          q = moving.rotation();
        const z = aim.test === "pad" ? t * padSpeed : 0;
        const angle = aim.test === "blade" ? aim.angle + aim.omega * t : 0;
        // Verify the trajectory against the reference, not just its final pose.
        assert(Math.hypot(pos.x / ft, pos.z / ft - z) < 1e-5);
        assert(Math.abs(2 * Math.atan2(q.y, q.w) - angle) < 0.0003);
      }
      const events = [];
      queue.drainCollisionEvents((_a, _b, started) => events.push(started));
      const p = pose.translation(),
        v = pose.linvel();
      const velocity = [v.x / ft, v.y / ft, v.z / ft];
      assert([p.x, p.y, p.z, ...velocity].every(Number.isFinite));
      trace.push({ position: [p.x, p.y, p.z], velocity, events });
    }
  } finally {
    queue.free();
  }
  return trace;
}

function contactTrial(aim, phase, rate) {
  const { world, handle, gear } = contactWorld(aim, phase, rate);
  const inputs = { aim, phase, rate, handle, gear };
  const n = rate / 20;
  try {
    // Restore a pre-passage snapshot in phase zero and a post-centre one halfway through the phase grid.
    const split =
      phase === 0
        ? Math.floor((centre(phase) - 0.01) * rate)
        : phase === phases / 2
          ? Math.ceil((centre(phase) + 0.003) * rate)
          : 0;
    const before = split ? observe(world, inputs, 0, split) : [];
    const checkpoint = split ? world.takeSnapshot() : null;
    const after = observe(world, inputs, split, n);
    if (checkpoint) {
      const resumed = R.World.restoreSnapshot(checkpoint);
      try {
        assert.deepEqual(observe(resumed, inputs, split, n), after);
      } finally {
        resumed.free();
      }
    }
    const trace = before.concat(after);
    const event = trace.findIndex((s) => s.events.includes(true));
    const change = trace.map(({ velocity: [x, y, z] }) => Math.hypot(x - shotSpeed, y, z));
    const response = change.findIndex((delta) => delta > 0.1);
    return {
      event: event < 0 ? null : (event + 1) / rate,
      response: response < 0 ? null : (response + 1) / rate,
      restored: !!checkpoint,
      peakChange: Math.max(...change),
      velocity: trace.at(-1).velocity,
    };
  } finally {
    world.free();
  }
}

function distribution(values) {
  assert(values.length);
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q) => Number(sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)].toFixed(3));
  return { min: at(0), p50: at(0.5), p95: at(0.95), max: at(1) };
}

// Independent of world stepping: cast the upright puck along each interval.
// For a rotating blade, interpolate the centre along the chord of its arc
// and freeze the blade at the midpoint orientation within each subdivision.
const id = tilt(0);
const origin = { x: 0, y: 0, z: 0 };
const shot = { x: shotSpeed * ft, y: 0, z: 0 };
const disc = new R.Cylinder(halfHeight * ft, radius * ft);
const solids = {
  post: new R.Cylinder(2 * ft, postRadius * ft),
  bar: new R.Cylinder(2 * ft, postRadius * ft),
  pad: new R.Cuboid(0.15 * ft, ft, halfWidth * ft),
  blade: new R.Cuboid(bladeDepth * ft, 0.1 * ft, halfWidth * ft),
};
const horizontal = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
// Bound all the fine casts in this interval in the blade's midpoint frame.
// Its centre moves along chords between poses on a circle of radius halfWidth.
// A corner can also rotate about that centre. The sum of the two arc lengths
// bounds both displacements, including points on each centre chord.
const reach = halfWidth + Math.hypot(halfWidth, bladeDepth);
function bladeCandidate(aim, t, x, duration) {
  const angle = aim.angle + aim.omega * (t + duration / 2);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const u = x * c - aim.offset * s;
  const v = x * s + aim.offset * c;
  const endU = u + shotSpeed * duration * c;
  const endV = v + shotSpeed * duration * s;
  // The puck centre stays in the box spanning these endpoints. The minimum
  // box-to-box gap is a lower bound even when its two minima occur at
  // different times. Allow a further 0.001 ft for numeric tolerances.
  const dx = Math.max(0, Math.min(u, endU) - bladeDepth, -Math.max(u, endU) - bladeDepth);
  const dz = Math.max(0, Math.min(v, endV) - 2 * halfWidth, -Math.max(v, endV));
  const limit = radius + (reach * Math.abs(aim.omega) * duration) / 2 + 0.001;
  return dx * dx + dz * dz <= limit * limit;
}

function castTrial(aim, phase, rate, subdivisions, counts, adaptive = false) {
  const { test, offset } = aim;
  const dt = 1 / (rate * subdivisions);
  const time = centre(phase);
  const bar = test === "bar";
  const point = { x: 0, y: bar ? offset * ft : 0, z: bar ? 0 : offset * ft };
  function interval(i, count) {
    const t = i * dt - time;
    const x = aim.x + shotSpeed * t;
    const duration = count * dt;
    // Every collider, including the blade tip and the puck radius,
    // is inside this conservative slab along the shot direction.
    if (x + shotSpeed * duration < -1.2 || x > 1.2) return null;
    if (adaptive) {
      counts.bounds++;
      if (!bladeCandidate(aim, t, x, duration)) return null;
    }
    if (count > 1) {
      // Integer indices preserve the exact time and order of the fixed grid.
      const half = Math.floor(count / 2);
      return interval(i, half) ?? interval(i + half, count - half);
    }
    point.x = x * ft;
    let pos = origin,
      rot = bar ? horizontal : id,
      vel = origin;
    if (test === "pad") {
      pos = { x: 0, y: 0, z: t * padSpeed * ft };
      vel = { x: 0, y: 0, z: padSpeed * ft };
    } else if (test === "blade") {
      const a = aim.angle + aim.omega * t,
        b = a + aim.omega * dt;
      rot = tilt((a + b) / 2);
      const arm = halfWidth * ft;
      pos = { x: arm * Math.sin(a), y: 0, z: arm * Math.cos(a) };
      vel = { x: (arm * Math.sin(b) - pos.x) / dt, y: 0, z: (arm * Math.cos(b) - pos.z) / dt };
    }
    if (counts) counts.casts++;
    const result = disc.castShape(point, id, shot, solids[test], pos, rot, vel, 0, dt, true);
    if (result) {
      assert(result.time_of_impact >= 0 && result.time_of_impact <= dt + 1e-8);
      return i * dt + result.time_of_impact;
    }
    return null;
  }
  const stride = adaptive ? subdivisions : 1;
  for (let i = 0; i < (rate * subdivisions) / 20; i += stride) {
    if (aim.x + shotSpeed * (i * dt - time) > 1.2) break;
    const entry = interval(i, stride);
    if (entry !== null) return entry;
  }
  return null;
}

function compareBladeSweeps(cases, rate) {
  const methods = [
    { name: "fixed", adaptive: false, wall: [] },
    { name: "adaptive", adaptive: true, wall: [] },
  ];
  let reference;
  // Warm both traversals once, then alternate their order. Time the whole
  // grid including culling and counter updates. Score outside that window.
  for (let batch = 0; batch <= 5; batch++) {
    for (const method of batch % 2 ? [...methods].reverse() : methods) {
      const counts = { casts: 0, bounds: 0 };
      const perShot = [];
      const start = now();
      const times = cases.map(({ aim, phase }) => {
        const before = counts.casts;
        const time = castTrial(aim, phase, rate, 64, counts, method.adaptive);
        perShot.push(counts.casts - before);
        return time;
      });
      const elapsed = now() - start;
      reference ??= times;
      assert.deepEqual(times, reference, "Blade sweep changed a hit, miss or entry time");
      if (batch) {
        method.wall.push(elapsed);
        assert.deepEqual(counts, method.counts, "Unstable query count");
      } else {
        method.counts = counts;
        method.perShot = distribution(perShot);
      }
    }
  }
  const errors = [];
  for (const [i, { expected }] of cases.entries()) {
    assert.equal(reference[i] === null, expected === null, "Blade contact differs from geometry");
    if (expected !== null) errors.push(Math.abs(reference[i] - expected) * 1e6);
  }
  const [fixed, adaptive] = methods;
  assert(adaptive.counts.casts > 0 && adaptive.counts.casts < fixed.counts.casts);
  console.log(
    "Blade comparison",
    rate,
    JSON.stringify({
      shots: cases.length,
      hits: errors.length,
      absUs: distribution(errors),
      methods: methods.map(({ name, counts, perShot, wall }) => ({
        name,
        ...counts,
        perShot,
        gridMs: distribution(wall),
      })),
    }),
  );
}

// Two independent controls outside the rotating grid. The stationary blade
// puts its leading heel corner at (-bladeDepth, 0) in the horizontal plane.
// The circular puck reaches this corner when the centre is one radius away.
function checkHeelBoundary() {
  const rate = 400,
    subdivisions = 64;
  const ms = (t) => (t === null ? null : Number((1000 * t).toFixed(6)));
  for (const [marginMm, phase] of [
    [0.32, 0],
    [-0.24, 1],
  ]) {
    const distance = radius + marginMm / 304.8;
    const aim = { test: "blade", angle: 0, omega: 0, x: 0, offset: -distance };
    const exact =
      distance > radius
        ? null
        : centre(phase) - (bladeDepth + Math.sqrt(radius ** 2 - distance ** 2)) / shotSpeed;
    const fixed = castTrial(aim, phase, rate, subdivisions);
    const adaptive = castTrial(aim, phase, rate, subdivisions, { casts: 0, bounds: 0 }, true);
    // A numerically early fixed cast is an observation, never a required hit.
    if (exact === null) assert.equal(adaptive, null, "Stationary heel near miss");
    else {
      assert(fixed !== null && adaptive !== null, "Stationary heel contact");
      assert(Math.abs(adaptive - exact) < 1e-6, "Check adaptive heel entry against the exact time");
    }
    console.log(
      "Heel boundary",
      JSON.stringify({
        rate,
        subdivisions,
        marginMm,
        phase,
        exactMs: ms(exact),
        fixedMs: ms(fixed),
        adaptiveMs: ms(adaptive),
        fixedGapMm:
          fixed === null
            ? null
            : Number((clearance(aim, fixed - centre(phase)) * 304.8).toFixed(6)),
      }),
    );
  }
}

function castReport(test, cases) {
  for (const rate of rates)
    for (const subdivisions of test === "blade" ? [1, 4, 16, 64] : [1]) {
      let missed = 0,
        falsePositives = 0;
      const errors = [];
      for (const c of cases) {
        const time = castTrial(c.aim, c.phase, rate, subdivisions);
        if (c.expected === null) {
          if (time !== null) falsePositives++;
        } else if (time === null) missed++;
        else errors.push((time - c.expected) * 1e6);
      }
      if (test !== "blade") {
        assert.equal(missed + falsePositives, 0, "Check translational casts against geometry");
      }
      console.log(
        "Cast",
        rate,
        subdivisions,
        JSON.stringify({
          matched: errors.length,
          missed,
          falsePositives,
          absUs: distribution(errors.map(Math.abs)),
          signedUs: distribution(errors),
        }),
      );
    }
}

for (const test of ["post", "bar", "pad", "blade"]) {
  const cases = [];
  for (const aim of aims(test)) {
    const first = entryTime(aim);
    for (let phase = 0; phase < phases; phase++) {
      const expected = first === null ? null : centre(phase) + first;
      const results = rates.map((rate) => contactTrial(aim, phase, rate));
      cases.push({ aim, expected, results, phase });
    }
  }
  const hits = cases.filter((c) => c.expected !== null);
  const misses = cases.filter((c) => c.expected === null);
  const restored = cases.flatMap((c) => c.results).filter((r) => r.restored).length;
  assert.equal(restored, (cases.length / phases) * 2 * rates.length);
  console.log(test, { hits: hits.length, misses: misses.length, restored });
  castReport(test, cases);
  if (test === "blade") for (const rate of rates) compareBladeSweeps(cases, rate);
  for (const [i, rate] of rates.entries()) {
    const stats = {};
    for (const field of ["event", "response"]) {
      const correct = hits.filter((c) => c.results[i][field] !== null);
      const falsePositives = misses.filter((c) => c.results[i][field] !== null);
      const distances = new Set(cases.map((c) => Math.abs(c.aim.mm)));
      stats[field] = {
        missed: hits.length - correct.length,
        falsePositives: falsePositives.length,
        falseByNominalMm: Object.fromEntries(
          [...distances].map((mm) => [
            mm,
            falsePositives.filter((c) => Math.abs(c.aim.mm) === mm).length,
          ]),
        ),
        delayMs: distribution(correct.map((c) => 1000 * (c.results[i][field] - c.expected))),
      };
    }
    stats.falseAboveOneFtPerSec = misses.filter((c) => c.results[i].peakChange > 1).length;
    console.log(rate, JSON.stringify(stats));
  }

  // Velocity differences on hits with a response at both step rates.
  // Neither solver run is the geometric reference.
  const shared = hits.filter((c) => c.results.every((r) => r.response !== null));
  const speed = [],
    angle = [];
  for (const c of shared) {
    const [a, b] = c.results.map((r) => r.velocity);
    const s = Math.hypot(...a),
      t = Math.hypot(...b);
    speed.push(Math.abs(s - t));
    const dot = a.reduce((v, x, i) => v + x * b[i], 0);
    if (s * t > 0)
      angle.push((Math.acos(Math.max(-1, Math.min(1, dot / (s * t)))) * 180) / Math.PI);
  }
  console.log({
    matched: shared.length,
    speedGapFtPerSec: distribution(speed),
    angleGapDegrees: distribution(angle),
  });
}

checkHeelBoundary();
