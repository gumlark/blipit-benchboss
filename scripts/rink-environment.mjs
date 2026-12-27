// Standalone Rapier lab. See docs/rink-environment.md for units and limitations.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.argv[2];
assert(root, "Pass a scratch copy of @dimforge/rapier3d-compat");
const manifest = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
assert.equal(manifest.name, "@dimforge/rapier3d-compat");
assert.equal(manifest.version, "0.21.0");
const R = await import(pathToFileURL(resolve(root, "dist/rapier.mjs")).href);
await R.init();

const radius = 0.0381,
  thickness = 0.0254,
  g = 9.80665;
const still = { x: 0, y: 0, z: 0 };

// Side projection of an upright cylinder plus the projected end disk.
// Direction is opposite velocity relative to the air, not absolute motion.
function drag(v, wind, rho, cd) {
  const x = v.x - wind.x,
    y = v.y - wind.y,
    z = v.z - wind.z;
  const projectedSpeed =
    Math.PI * radius * radius * Math.abs(y) + 2 * radius * thickness * Math.hypot(x, z);
  const factor = -0.5 * rho * cd * projectedSpeed;
  return { x: x * factor, y: y * factor, z: z * factor };
}

function run(
  hz,
  {
    mass = 0.17,
    wind = still,
    rho = 1.2,
    cd = 1,
    friction = 0,
    ice = false,
    vx = 38,
    vy = ice ? 0 : 2,
    spin = 0,
  } = {},
) {
  const world = new R.World({ x: 0, y: -g, z: 0 });
  try {
    world.timestep = 1 / hz;
    world.numSolverIterations = 4;
    world.numInternalPgsIterations = 1;
    world.maxCcdSubsteps = 1;
    const y = ice ? thickness / 2 : 0.65;
    if (ice)
      world.createCollider(
        R.ColliderDesc.cuboid(30, 0.5, 10)
          .setTranslation(0, -0.5, 0)
          .setFriction(friction)
          .setRestitution(0),
      );
    const body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(0, y, 0)
        .setLinvel(vx, vy, 0)
        .setAngvel({ x: 0, y: spin, z: 0 })
        .setCcdEnabled(true),
    );
    // Isolate flat flight and sliding from tumbling. Keep yaw free.
    body.setEnabledRotations(false, true, false, true);
    world.createCollider(
      R.ColliderDesc.cylinder(thickness / 2, radius)
        .setMass(mass)
        .setFriction(friction)
        .setRestitution(0),
      body,
    );
    assert(Math.abs(body.mass() - mass) < 1e-6);
    const count = hz / 2;
    let minimum = Infinity,
      maximum = -Infinity;
    for (let step = 0; step < count; step++) {
      body.resetForces(false);
      body.addForce(drag(body.linvel(), wind, rho, cd), true);
      world.step();
      minimum = Math.min(minimum, body.translation().y);
      maximum = Math.max(maximum, body.translation().y);
    }
    const { x, y: height, z } = body.translation(),
      v = body.linvel();
    if (ice) {
      assert(
        minimum > thickness / 2 - 0.002 && maximum < thickness / 2 + 0.002,
        "Unexpected ice separation or penetration",
      );
    } else assert(minimum > thickness / 2, "Flight fixture must end above ice");
    return [x, height, z, v.x, v.y, v.z, body.angvel().y];
  } finally {
    world.free();
  }
}
const cases = {
  vacuum: { rho: 0 },
  freeSpin: { rho: 0, spin: 60 },
  fastSpin: { rho: 0, spin: 300 },
  grip: { ice: true, rho: 0, friction: 0.05 },
  still: {},
  thin: { rho: 0.9 },
  light: { mass: 0.156 },
  head: { wind: { ...still, x: -5 } },
  tail: { wind: { ...still, x: 5 } },
  across: { wind: { ...still, z: 5 } },
  opposite: { wind: { ...still, z: -5 } },
  smooth: { ice: true, rho: 0 },
  glide: { ice: true },
  rough: { ice: true, friction: 0.05 },
  reverse: { ice: true, friction: 0.05, spin: -60 },
  rotate: { ice: true, friction: 0.05, spin: 60 },
  parked: { ice: true, friction: 0.05, vx: 0 },
  coflow: { ice: true, wind: { ...still, x: 38 } },
};
const rounds = [];
for (const hz of [120, 400]) {
  const data = Object.fromEntries(
    Object.entries(cases).map(([name, options]) => {
      const row = run(hz, options);
      assert.deepEqual(row, run(hz, options), "Repeated scenario drifted: " + name);
      console.log(hz, name, row.map((n) => n.toFixed(5)).join(" "));
      return [name, row];
    }),
  );
  assert(Math.abs(data.vacuum[1] - (0.65 + 1 - g / 8)) < g / 2 / hz);
  assert(Math.abs(data.vacuum[4] - (2 - g / 2)) < 0.001);
  assert(Math.abs(data.smooth[0] - 19) < 0.001);
  assert(Math.abs(data.coflow[0] - 19) < 0.001);
  assert(Math.abs(data.parked[4]) < 0.02);
  assert(Math.abs(data.parked[0]) < 0.001);
  assert(
    data.head[0] < data.still[0] && data.still[0] < data.tail[0] && data.tail[0] < data.vacuum[0],
  );
  assert(data.light[0] < data.still[0] && data.still[0] < data.thin[0]);
  assert(data.across[2] > 0 && Math.abs(data.across[2] + data.opposite[2]) < 0.00001);
  assert(data.rough[0] < data.glide[0] && data.glide[0] < data.smooth[0]);
  // Independent solutions for pure quadratic drag and dry friction.
  const k = (1.2 * radius * thickness) / 0.17;
  assert(Math.abs(data.glide[0] - Math.log1p(k * 19) / k) < 0.01);
  assert(Math.abs(data.glide[3] - 38 / (1 + k * 19)) < 0.015);
  assert(Math.abs(data.grip[0] - (19 - (0.05 * g) / 8)) < 0.005);
  assert(Math.abs(data.grip[3] - (38 - (0.05 * g) / 2)) < 0.005);
  assert(Math.abs(data.freeSpin[6] - 60) < 0.01);
  assert(data.rotate[6] > 45 && data.rotate[6] < data.freeSpin[6] - 1);
  assert(Math.abs(data.rotate[6] + data.reverse[6]) < 1.5);
  assert(Math.abs(data.rough[2]) < 0.001);
  // Diagnostic for loss of high spin between contact and flight. Do not
  // transfer the shot into a lower-rate world without checking this value.
  if (hz === 400) assert(Math.abs(data.fastSpin[6] - 300) < 0.02);

  rounds.push(data);
}
for (const key of Object.keys(cases)) {
  const [a, b] = rounds.map((d) => d[key]);
  assert(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.025, "Rate sensitivity: " + key);
}
