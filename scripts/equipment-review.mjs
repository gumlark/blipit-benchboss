// Standalone equipment bench. Supply the isolated Rapier path in docs/equipment-physics.md.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.argv[2];
assert(root, "Pass the scratch node_modules/@dimforge/rapier3d-compat directory");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
assert.equal(pkg.name, "@dimforge/rapier3d-compat");
assert.equal(pkg.version, "0.21.0");
const R = await import(pathToFileURL(resolve(root, "dist/rapier.mjs")).href);
await R.init();

const inch = 0.0254;
const m = 0.17,
  radius = 1.5 * inch,
  height = inch;
const shot = 23;
const vec = (x, y, z) => ({ x, y, z });
const pitch = (a) => ({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) });
const skew = Math.PI / 3;
const heel = 60 * inch;
const paddle = 26 * inch;
// Cross & Lindsey's Vapor 1X data and Pure Goalie's complete Ultrasonic mass.
// Dimensions, section allocations and off-axis terms are lab assumptions.
const skaterMass = 0.4228,
  goalieMass = 0.608;
const balance = 0.892,
  swing = 1703 / 10000;

// Shot +X, butt to heel +Z. A blade rises into +Y. Thin boxes are
// collision surfaces. Compute whole-stick properties once, independently.
function equipment(goalie, bladeShare = 0.18) {
  const mass = goalie ? goalieMass : skaterMass;
  const len = goalie ? 0.356 : 0.3;
  const bladeZ = heel + (len / 2) * Math.cos(skew);
  const share = goalie ? bladeShare : (balance - heel / 2) / (bladeZ - heel / 2);
  const sections = [];
  function part(id, fraction, z, length, width, depth, angle = 0) {
    sections.push({
      id,
      weight: fraction * mass,
      length,
      width,
      depth,
      angle,
      y: (length / 2) * Math.sin(angle),
      z: z + (length / 2) * Math.cos(angle),
    });
  }
  if (goalie) {
    part("shaft", 1 - share - 0.42, 0, heel - paddle, 0.03, 0.02);
    part("paddle", 0.42, heel - paddle, paddle, 0.085, 0.015);
  } else part("shaft", 1 - share, 0, heel, 0.03, 0.02);
  part("blade", share, heel, len, goalie ? 0.085 : 0.065, goalie ? 0.009 : 0.006, skew);
  const sum = (f) => sections.reduce((a, s) => a + s.weight * f(s), 0);
  const y = sum((s) => s.y) / mass,
    z = sum((s) => s.z) / mass;
  // Centred second moments of each box after its rotation around X.
  const xx = sum((s) => s.depth ** 2 / 12);
  const zz = sum(
    (s) =>
      (s.z - z) ** 2 +
      ((s.length * Math.cos(s.angle)) ** 2 + (s.width * Math.sin(s.angle)) ** 2) / 12,
  );
  const yy = sum(
    (s) =>
      (s.y - y) ** 2 +
      ((s.length * Math.sin(s.angle)) ** 2 + (s.width * Math.cos(s.angle)) ** 2) / 12,
  );
  const yz = -sum(
    (s) =>
      (s.z - z) * (s.y - y) +
      (Math.cos(s.angle) * Math.sin(s.angle) * (s.length ** 2 - s.width ** 2)) / 12,
  );
  // Calibrate the skater's transverse entry with the parallel-axis theorem.
  const iy = goalie ? zz + xx : swing - mass * (balance - 0.5) ** 2;
  const iz = yy + xx;
  // Diagonalize the symmetric YZ block for Rapier's principal frame.
  const axis = Math.atan2(2 * yz, iy - iz) / 2;
  const half = (iy + iz) / 2,
    delta = Math.hypot((iy - iz) / 2, yz);
  assert(half > delta);
  return {
    mass,
    y,
    z,
    sections,
    iy,
    iz,
    yz,
    inertia: vec(iy + iz - 2 * xx, half + delta, half - delta),
    frame: pitch(axis),
  };
}
const skater = equipment(false),
  keeper = equipment(true);
assert(Math.abs(skater.z - balance) < 1e-10);
assert(Math.abs(skater.iy + skater.mass * (skater.z - 0.5) ** 2 - swing) < 1e-10);

// The tilted cylinder leads with one rim. At zero tilt the line of
// contact is approximated by its midpoint for comparison only.
const Ip = (m * (3 * radius ** 2 + height ** 2)) / 12;
function rim(tilt) {
  const a = (Math.abs(tilt) * Math.PI) / 180;
  return {
    rx: radius * Math.cos(a) + (height / 2) * Math.sin(a),
    ry: Math.sign(tilt) * (radius * Math.sin(a) - (height / 2) * Math.cos(a)),
  };
}

// Instantaneous, frictionless point-impact reference. Never applied to a body.
// The normal impulse's moment arm on the gear is (0, z, -y).
function analytical(g, hit, e, wall, tilt = 12) {
  const { ry } = rim(tilt);
  const y = hit.y - g.y,
    z = hit.z - g.z;
  // Inverse YZ inertia block times moment arm, per unit normal impulse.
  const det = g.iy * g.iz - g.yz ** 2;
  const wy = (g.iz * z + g.yz * y) / det,
    wz = (-g.iy * y - g.yz * z) / det;
  const iq = wall ? 0 : 1 / g.mass + wy * z - wz * y;
  const impulse = ((1 + e) * shot) / (1 / m + iq + ry ** 2 / Ip);
  return {
    p: shot - impulse / m,
    stick: wall ? 0 : impulse / g.mass,
    wy: wall ? 0 : wy * impulse,
    wz: wall ? 0 : wz * impulse,
    J: impulse,
    pwz: (ry * impulse) / Ip,
  };
}
function impact(g, id, offset) {
  const s = g.sections.find((s) => s.id === id);
  return {
    id,
    y: s.y + Math.sin(s.angle) * offset,
    z: s.z + Math.cos(s.angle) * offset,
    depth: s.depth,
  };
}

// A 46 mm approach takes 2 ms. Resolve the FIRST impulse only.
// The small prediction distance limits speculative contacts at the opposite rim.
function run(g, hit, e, wall, tilt) {
  const { rx, ry } = rim(tilt),
    alpha = (tilt * Math.PI) / 180;
  const world = new R.World(vec(0, 0, 0));
  world.timestep = 1 / 10000;
  world.integrationParameters.normalizedPredictionDistance = 0.0001;
  world.numSolverIterations = 1;
  world.numInternalPgsIterations = 30;
  try {
    const D = R.RigidBodyDesc,
      C = R.ColliderDesc;
    const desc = wall ? D.kinematicVelocityBased() : D.dynamic();
    const stick = world.createRigidBody(
      desc
        .setAdditionalMassProperties(g.mass, vec(0, g.y, g.z), g.inertia, g.frame)
        .setCcdEnabled(true),
    );
    let target;
    for (const part of g.sections) {
      const coll = world.createCollider(
        C.cuboid(part.depth / 2, part.width / 2, part.length / 2)
          .setTranslation(0, part.y, part.z)
          .setRotation(pitch(-part.angle))
          .setRestitution(e)
          .setDensity(0)
          .setFriction(0),
        stick,
      );
      if (part.id === hit.id) target = coll;
    }
    const puck = world.createRigidBody(
      D.dynamic()
        .setRotation({ x: 0, y: 0, z: Math.sin(alpha / 2), w: Math.cos(alpha / 2) })
        .setCcdEnabled(true)
        .setTranslation(-rx - hit.depth / 2 - 0.046, hit.y - ry, hit.z)
        .setLinvel(shot, 0, 0),
    );
    const disc = world.createCollider(
      C.cylinder(height / 2, radius)
        .setMass(m)
        .setFriction(0)
        .setRestitution(0)
        .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
      puck,
    );
    stick.recomputeMassPropertiesFromColliders();
    assert(puck.isDynamic() && Math.abs(puck.mass() - m) < 1e-7);
    assert(stick.isKinematic() === wall && stick.isDynamic() === !wall);
    if (!wall) {
      const com = stick.localCom();
      assert(Math.abs(stick.mass() - g.mass) < 1e-6);
      assert(Math.hypot(com.x, com.y - g.y, com.z - g.z) < 1e-6);
      const sorted = (t) => [t.x, t.y, t.z].sort((a, b) => a - b);
      const principal = sorted(stick.principalInertia());
      sorted(g.inertia).forEach((v, i) => assert(Math.abs(principal[i] - v) < 1e-6));
    }
    // Convert the actual impulse-weighted contact locations from part
    // coordinates to stick coordinates, including Rapier's reversed pairs.
    let impulse = 0,
      dy = 0,
      dz = 0,
      step = 0;
    for (let i = 0; i < 30; i++) {
      world.step();
      world.contactPair(target, disc, (manifold, flipped) => {
        const ref = g.sections.find((s) => s.id === hit.id);
        const s = Math.sin(ref.angle),
          c = Math.cos(ref.angle);
        for (let j = 0; j < manifold.numContacts(); j++) {
          const q = manifold.contactImpulse(j);
          if (!q) continue;
          const p = flipped ? manifold.localContactPoint2(j) : manifold.localContactPoint1(j);
          dy += q * (ref.y + c * p.y + s * p.z - hit.y);
          dz += q * (ref.z - s * p.y + c * p.z - hit.z);
          impulse += q;
        }
      });
      if (impulse > 0) {
        step = i + 1;
        break;
      }
    }
    assert.equal(step, 21, "Expected first impulse on the target at 2 ms");
    const pv = puck.linvel(),
      pw = puck.angvel(),
      sv = stick.linvel(),
      sw = stick.angvel();

    // Check angular impulse about the initial gear COM in the contact frame.
    // The puck axis in that frame is (-sin(alpha), cos(alpha), 0).
    const ax = Math.sin(alpha),
      ay = Math.cos(alpha),
      extra = ((m * radius ** 2) / 2 - Ip) * (-ax * pw.x + ay * pw.y);
    const x = -rx - hit.depth / 2,
      y = hit.y - ry - g.y,
      z = hit.z - g.z;
    const dp = vec(m * (pv.x - shot), m * pv.y, m * pv.z);
    const lin = Math.hypot(dp.x + g.mass * sv.x, dp.y + g.mass * sv.y, dp.z + g.mass * sv.z);
    const ang = Math.hypot(
      g.inertia.x * sw.x + Ip * pw.x - ax * extra + y * dp.z - z * dp.y,
      g.iy * sw.y + g.yz * sw.z + Ip * pw.y + ay * extra + z * dp.x - x * dp.z,
      g.yz * sw.y + g.iz * sw.z + Ip * pw.z + x * dp.y - y * dp.x,
    );
    if (wall) assert.equal(Math.hypot(sv.x, sv.y, sv.z, sw.x, sw.y, sw.z), 0);
    const gearSpinEnergy2 =
      g.inertia.x * sw.x ** 2 + g.iy * sw.y ** 2 + 2 * g.yz * sw.y * sw.z + g.iz * sw.z ** 2;
    const puckSpinEnergy2 =
      Ip * Math.hypot(pw.x, pw.y, pw.z) ** 2 + extra * (-ax * pw.x + ay * pw.y);
    const energy =
      (m * Math.hypot(pv.x, pv.y, pv.z) ** 2 +
        g.mass * Math.hypot(sv.x, sv.y, sv.z) ** 2 +
        gearSpinEnergy2 +
        puckSpinEnergy2) /
      (m * shot ** 2);
    assert(energy <= 1.00001, "Kinetic energy gained at a passive contact");
    const momentum = wall ? { energy } : { energy, lin, ang };
    return {
      ...momentum,
      step,
      impulse,
      dy: dy / impulse,
      dz: dz / impulse,
      p: pv.x,
      stick: sv.x,
      wy: sw.y,
      wz: sw.z,
      J: m * (shot - pv.x),
      pwy: pw.y,
      pwz: pw.z,
      e: (sv.x + sw.y * (hit.z - g.z) - sw.z * (hit.y - g.y) - pv.x + pw.z * ry) / shot,
    };
  } finally {
    world.free();
  }
}

const rows = [
  ["blade heel", skater, "blade", -0.1],
  ["blade centre", skater, "blade", 0],
  ["blade toe", skater, "blade", 0.1],
  ["upper paddle", keeper, "paddle", -0.2],
  ["mid paddle", keeper, "paddle", 0],
  ["lower paddle", keeper, "paddle", 0.25],
  // Add a point mass at the exact balance point to isolate mass from inertia.
  ["ballasted blade", { ...skater, mass: goalieMass }, "blade", 0],
  ["14% blade", equipment(true, 0.14), "paddle", 0],
  ["22% blade", equipment(true, 0.22), "paddle", 0],
];
const peaks = { rim: {}, upright: {} };
const examples = {};
const round = (value) => Number(value.toFixed(6));
let cases = 0;
// Treat the upright cylinder's line contact as a separate stress test.
// Its impulse need not act exactly at mid-height, even without friction.
for (const [name, g, part, offset] of rows) {
  const hit = impact(g, part, offset);
  const samples = [];
  for (const tilt of [12, -12, 0])
    for (const wall of [false, true]) {
      let prior = 0;
      for (const e of [0.2, 0.45, 0.7]) {
        const expected = analytical(g, hit, e, wall, tilt);
        const result = run(g, hit, e, wall, tilt);
        assert.deepEqual(run(g, hit, e, wall, tilt), result, "Replay mismatch");
        cases++;
        const group = tilt === 0 ? peaks.upright : peaks.rim;
        const measure = (key, value, limit = Infinity) => {
          const error = Math.abs(value);
          assert(error < limit, [name, tilt, e, wall, key, error].join(" "));
          group[key] = Math.max(group[key] ?? 0, error);
        };
        if (!wall) {
          measure("momentum", result.lin, 1e-5);
          measure("angularMomentum", result.ang, 1e-5);
        }
        measure("retainedEnergy", result.energy);
        measure("manifoldImpulse", result.J - result.impulse, 1e-4);
        measure("contactMm", 1000 * Math.hypot(result.dy, result.dz), tilt ? 1 : 14);
        measure("puckDelta", result.p - expected.p, tilt ? 0.06 : Infinity);
        measure("gearDelta", result.stick - expected.stick, tilt ? 0.01 : Infinity);
        measure("spinGearY", result.wy - expected.wy, tilt ? 0.05 : Infinity);
        measure("spinGearZ", result.wz - expected.wz, tilt ? 0.2 : Infinity);
        measure("spinPuckZ", result.pwz - expected.pwz, tilt ? 6 : Infinity);
        measure("spinPuckY", result.pwy);
        measure("effectiveRestitution", result.e - e, tilt ? 0.002 : Infinity);
        if (tilt) {
          assert.equal(Math.sign(result.pwz), -Math.sign(tilt));
          assert(result.J > prior, "Impulse must rise with restitution");
          prior = result.J;
        }
        if (tilt === 12 && e === 0.45) samples.push(result);
      }
    }
  const [free, wall] = samples;
  assert(free.p > wall.p);
  examples[name] = {
    free: round(free.p),
    wall: round(wall.p),
    gear: round(free.stick),
    spinY: round(free.wy),
    spinZ: round(free.wz),
    puckSpinZ: round(free.pwz),
  };
}
assert(examples["blade centre"].free - examples["ballasted blade"].free > 0.4);
assert.equal(examples["blade centre"].wall, examples["ballasted blade"].wall);
assert(examples["blade toe"].free > examples["blade heel"].free);
assert(examples["14% blade"].free > examples["22% blade"].free);
console.log({
  node: process.version,
  rapier: pkg.version,
  cases,
  repeated: cases,
  peaks,
  examples,
});
