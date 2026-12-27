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
      .setMass(0.17)
      .setFriction(0)
      .setRestitution(0)
      .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
    body,
  );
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
