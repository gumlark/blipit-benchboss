import { altercation, infraction, awayFromPuck, creaseInterference } from "./discipline";
import type { Game, Brain, Puck, Side } from "./types";
import { sides, side, opp, roll, info, name, dir, dist, emit, clamp } from "./base";
import { restrict, lane, isScreen } from "./brains";
import { whistle, assess, score } from "./rules";
import { keeperCanTrap, outlet, saveResponse } from "./goalie";
export function zone(g: Game, s: Side, offense = false) {
  return { x: dir(g, s) * (offense ? 69 : -69), y: g.puck.y >= 0 ? 22 : -22 };
}
function gain(g: Game, i: number) {
  const p = g.puck,
    s = side(i);
  if (g.offside === s) {
    whistle(g, "Offside · touched before tagging up", { x: dir(g, s) * 20, y: p.y > 0 ? 22 : -22 });
    return;
  }
  if (g.delayed?.side === s) {
    whistle(g, "Delayed call · possession changed", zone(g, s));
    return;
  }
  if (g.last >= 0 && side(g.last) !== s) {
    g.touches = [];
    if (g.puck.owner >= 0 || g.flight === "pass") g.stats[i].takeaways++;
    emit(
      g,
      g.puck.owner >= 0 || g.flight === "pass" ? "takeaway" : "carry",
      name(g, i) + (g.flight === "pass" ? " intercepts" : " takes possession"),
      i,
      g.last,
    );
  } else if (g.flight === "pass" && g.last !== i) {
    if (p.z > 4) {
      whistle(g, "High stick · played above the shoulder", zone(g, s));
      return;
    }
    if (p.z > 2.7 && p.x * dir(g, s) > -25 && roll(g, 405) < 0.25) {
      whistle(g, "Hand pass outside the defending zone", zone(g, s));
      return;
    }
    emit(g, "carry", name(g, i) + " settles the pass", i, g.last);
  }
  p.owner = g.last = i;
  g.touches.unshift(i);
  g.touches.length = Math.min(5, g.touches.length);
  p.z = p.vz = 0;
  g.held = 0;
  g.loose = 0;
  g.flight = "";
  g.icing = g.intended = g.shotBy = -1;
}
function launch(g: Game, b: Brain, x: number, y: number, speed: number, kind: string, lift = 0) {
  // play() has already positioned the puck at the blade and checked the
  // blue line. Keep that same point for the release, aim and rule checks.
  const p = g.puck,
    length = Math.max(0.01, dist(p, { x, y }));
  p.owner = -1;
  g.loose = 0;
  g.flight = kind;
  p.vx = (speed * (x - p.x)) / length;
  p.vy = (speed * (y - p.y)) / length;
  p.vz = lift;
  g.last = b.i;
  g.releaseAt = g.tick;
  g.releasePoint = { x: p.x, y: p.y };
  // A check knocks the puck free without a passing motion by the victim.
  if (kind !== "loose") b.action = kind === "shot" ? "shoot" : "pass";
  b.trace = kind + " · " + b.trace;
}
function choose(g: Game, b: Brain) {
  const s = b.side,
    d = dir(g, s),
    u = b.x * d,
    other = opp(s),
    c = g.coaches[s],
    a = info(g, b.i);
  const foes = g.active[other].filter((i) => i % 20 < 18).map((j) => g.players[j]),
    nearest = Math.min(...foes.map((q) => dist(q, b)));
  const pressed = nearest < 9,
    net = { x: 89.125 * d, y: 0 },
    range = dist(net, b),
    opening = lane(b, net, foes);
  const urge =
    (c.strategy === "Attack" ? 0.2 : 0) +
    (g.period >= 3 && g.clock < 180 && g.score[s] < g.score[other] ? 0.3 : 0);
  const shot = u > 27 && u < 87 && Math.abs(b.y) < 34 && g.held > 2;
  const value =
    0.016 +
    0.14 * Number(range < 36) +
    0.08 * Number(opening > 5) +
    0.17 * Number(range < 17) +
    (a.shot - 60) * 0.001 +
    urge * 0.25;
  const rush = b.intent === "breakaway" || b.intent === "deke";
  const deke = b.intent === "deke";
  const oneOnOne = rush && opening > 4 && u < 84 && g.active[other].some((i) => i % 20 >= 18);
  if (oneOnOne && range > (deke ? 14 : 22) + (pressed ? 5 : 0)) return;
  if (shot && (oneOnOne || roll(g, 31, b.i) < value * 0.058 * (pressed ? 1.15 : 1))) {
    const error =
      (roll(g, 32, b.i) - 0.5) *
      (5.3 + (96 - a.shot) * 0.05 + range * 0.023 + Number(pressed) * 1.1);
    const distance = Math.hypot(net.x - g.puck.x, error - g.puck.y);
    const elevation = roll(g, 72, b.i);
    // Pick a spot on the net. A short release can only get so much lift.
    const target =
      elevation < 0.36
        ? 0.09 + elevation * 1.75
        : elevation < 0.75
          ? 0.85 + (elevation - 0.36) * 4.2
          : 2.6 + (elevation - 0.75) * 4.28;
    const speed =
      53 +
      a.shot * 0.42 +
      (roll(g, 710, b.i) - 0.5) * 21 +
      (range > 30 ? 16 + roll(g, 711, b.i) * 17 : 0);
    const time = Math.max(0.04, distance / speed);
    const lift = Math.min(35, target / time + 16 * time);
    launch(g, b, net.x, error, speed, "shot", lift);
    g.shotBy = b.i;
    g.shotQuality = clamp(
      0.019 +
        0.084 * (1 - range / 65) +
        (a.shot - 70) * 0.0014 +
        (b.confidence - 0.5) * 0.06 +
        (g.tick - g.lastPass < 10 ? 0.031 : 0) +
        (oneOnOne ? 0.17 + (deke ? a.creativity * 0.0008 : a.shot * 0.0006) : 0),
      0.022,
      0.41,
    );
    emit(
      g,
      "shot",
      name(g, b.i) +
        (oneOnOne
          ? deke
            ? " dekes and shoots"
            : " shoots on a breakaway"
          : range < 28
            ? " snaps it from the slot"
            : " fires from distance"),
      b.i,
    );
    return;
  }
  if (
    g.held < 3 ||
    (g.held < 24 && roll(g, 33, b.i) > (pressed ? 0.082 : 0.003) + a.creativity * 0.0007)
  )
    return;
  let target: Brain | undefined,
    best = -Infinity;
  for (const i of g.active[s]) {
    const q = g.players[i],
      r = dist(q, b);
    if (
      q.replacement !== undefined ||
      i === b.i ||
      q.slot >= 18 ||
      r < 9 ||
      r > 92 ||
      (u <= 25 && q.x * d > 25)
    )
      continue;
    const ahead = (q.x - b.x) * d;
    const space = lane(b, q, foes);
    const v =
      space * 0.85 +
      ahead * (c.breakout === "Stretch" ? 0.55 : 0.23) +
      roll(g, 34, i) * (6 + a.creativity * 0.065) -
      r * 0.1 +
      (u > 38 && q.intent === "screen" ? 8 : 0) -
      (g.touches[1] === i ? 7 : 0);
    if (v > best) {
      target = q;
      best = v;
    }
  }
  if (
    u < 30 &&
    (c.breakout === "Chip" ||
      (pressed && best < 4) ||
      (g.strength[s] < g.strength[other] && u < -25)) &&
    roll(g, 64) < 0.52
  ) {
    launch(g, b, d * 98, (b.y >= 0 ? 1 : -1) * 27, 82, "dump", roll(g, 39) < 0.035 ? 34 : 12);
    if (g.puck.x * d < 0 && g.strength[s] >= g.strength[other]) g.icing = s;
    emit(g, "dump", name(g, b.i) + " chips it deep", b.i);
    return;
  }
  if (target && (best > 4 || g.held > 15 || u > 83)) {
    const delay = dist(target, g.puck) / 76,
      scatter = (100 - a.passing) * 0.12;
    launch(
      g,
      b,
      target.x + target.vx * delay,
      target.y + target.vy * delay + (roll(g, 35) - 0.5) * scatter,
      70 + a.passing * 0.12,
      "pass",
      roll(g, 68) < 0.012 ? 19 : 2,
    );
    g.intended = target.i;
    g.lastPass = g.tick;
    emit(
      g,
      "pass",
      name(g, b.i) + (u > 34 ? " cycles to " : " looks for ") + name(g, target.i),
      b.i,
      target.i,
    );
  }
}
const shoulder = 3.2;
function clearance(p: Brain) {
  return 28 - Math.hypot(Math.max(0, Math.abs(p.x) - 72), Math.max(0, Math.abs(p.y) - 14.5));
}
function constrainSkater(p: Brain, margin = 1) {
  restrict(p, margin);
  const x = Math.abs(p.x),
    y = Math.abs(p.y);
  if (x <= 88 || x >= 94 || y >= 4) return;
  // Project to the nearest face of the cage, never through to the far side.
  if (4 - y < Math.min(x - 88, 94 - x)) p.y = Math.sign(p.y || 1) * 4;
  else p.x = Math.sign(p.x) * (x < 91 ? 88 : 94);
}

/** Resolve bodies without drawing another hit or penalty. During a carry,
 * contact has already handled normal spacing. Repair only severe overlaps
 * left by an early return, a cluster, or two players entering at one gate. */
function separate(g: Game, all: Brain[], residual = false) {
  const limit = residual ? (shoulder / 2) ** 2 : shoulder * shoulder - 1e-6;
  for (let pass = 0; pass < 5; pass++) {
    let touched = false;
    for (let k = 0; k < all.length; k++) {
      const a = all[k];
      if (a.slot >= 18) continue;
      for (let j = k + 1; j < all.length; j++) {
        const b = all[j];
        if (b.slot >= 18) continue;
        let x = a.x - b.x,
          y = a.y - b.y;
        const d2 = x * x + y * y;
        if (d2 >= limit) continue;
        const gap = Math.sqrt(d2);
        if (gap === 0) {
          // At coincident centers recover the incoming axis, then use
          // attacking direction for an exact stationary tie.
          x = b.vx - a.vx;
          y = b.vy - a.vy;
          if (!x && !y) x = dir(g, a.side) * (a.side === b.side && a.i > b.i ? 1 : -1);
        }
        const scale = gap || Math.hypot(x, y);
        x /= scale;
        y /= scale;
        let offset = (shoulder - gap) / 2;
        let alongWall = false;
        if (residual) {
          // Near the boards, moving along the normal can wedge a player
          // behind the puck carrier. Slide along the local tangent instead.
          const mx = (a.x + b.x) / 2,
            my = (a.y + b.y) / 2,
            nx = Math.sign(mx) * Math.max(0, Math.abs(mx) - 72),
            ny = Math.sign(my) * Math.max(0, Math.abs(my) - 14.5),
            radius = Math.hypot(nx, ny);
          if (radius > 20) {
            alongWall = true;
            const dot = (ny * x - nx * y) / radius,
              sign = Math.sign(dot) || dir(g, a.side),
              along = Math.abs(dot) * gap;
            x = (sign * ny) / radius;
            y = (-sign * nx) / radius;
            offset = (Math.sqrt(shoulder * shoulder - d2 + along * along) - along) / 2;
          }
        }
        // Preserve the puck anchor even if a takeaway changed its owner.
        const pinA = residual && a.i === g.puck.owner,
          pinB = residual && b.i === g.puck.owner;
        if (!pinA) {
          const margin = alongWall ? Math.max(1, clearance(a)) : 1;
          a.x += x * offset * (pinB ? 2 : 1);
          a.y += y * offset * (pinB ? 2 : 1);
          constrainSkater(a, margin);
        }
        if (!pinB) {
          const margin = alongWall ? Math.max(1, clearance(b)) : 1;
          b.x -= x * offset * (pinA ? 2 : 1);
          b.y -= y * offset * (pinA ? 2 : 1);
          constrainSkater(b, margin);
        }
        touched = true;
        if (pinA || pinB) continue;
        // Equal masses shed inward relative speed without adding energy.
        const closing = Math.min(0, (a.vx - b.vx) * x + (a.vy - b.vy) * y) * 0.5;
        a.vx -= x * closing;
        a.vy -= y * closing;
        b.vx += x * closing;
        b.vy += y * closing;
      }
    }
    if (!touched) return;
  }
}
function brokenPass(g: Game) {
  if (g.flight !== "pass") return;
  // The passing model leads a teammate directly. A hard surface breaks
  // that route, including the receiver's reach bonus and line-change lock.
  g.flight = "loose";
  g.intended = -1;
  g.releasePoint = undefined;
  g.lastPass = 0;
}
function deflected(g: Game) {
  if (g.flight === "shot") {
    g.shotBy = -1;
    g.flight = "loose";
  }
  brokenPass(g);
  g.releasePoint = undefined;
}
function contact(g: Game, all: Brain[]) {
  if (creaseInterference(g)) return;
  for (let k = 0; k < all.length; k++) {
    const a = all[k];
    if (a.slot >= 18) continue;
    for (let j = k + 1; j < all.length; j++) {
      const b = all[j];
      if (b.slot >= 18) continue;
      const gap = dist(a, b);
      if (gap < shoulder && gap > 0.01) {
        const n = ((shoulder - gap) / gap) * 0.5,
          dx = (a.x - b.x) * n,
          dy = (a.y - b.y) * n;
        a.x += dx;
        b.x -= dx;
        a.y += dy;
        b.y -= dy;
        a.vx *= 0.82;
        b.vx *= 0.82;
        a.vy *= 0.82;
        b.vy *= 0.82;
      }
      if (a.side === b.side || gap > 5.4) continue;
      const carrier = g.puck.owner === a.i ? a : g.puck.owner === b.i ? b : null;
      if (!carrier) {
        if (gap < 3.3 && awayFromPuck(g, a.i, b.i)) return;
        continue;
      }
      const q = carrier === a ? b : a,
        v = info(g, q.i);
      if (g.held < 4 || roll(g, 45, q.i) > 0.042 + v.defense * 0.00045 + v.aggression * 0.00032)
        continue;
      if (!g.delayed && roll(g, 46, q.i) < 0.011 + (96 - v.discipline) * 0.00046) {
        infraction(g, q.i, carrier.i);
        if (g.phase !== "play") return;
        continue;
      }
      if (g.delayed?.side === q.side) {
        gain(g, q.i);
        return;
      }
      if (gap < 3.3 && roll(g, 47, q.i) < 0.22 + v.aggression * 0.0016) {
        g.stats[q.i].hits++;
        q.action = "check";
        emit(g, "hit", name(g, q.i) + " finishes the check", q.i, carrier.i);
        if (altercation(g, q.i, carrier.i)) return;
        launch(g, carrier, g.puck.x + carrier.vx, g.puck.y + carrier.vy, 17, "loose");
        return;
      }
      const behind = (q.x - carrier.x) * carrier.vx + (q.y - carrier.y) * carrier.vy < 0;
      if (
        gap > (behind ? 2.7 : 4.2) ||
        roll(g, 410, q.i) > (behind ? 0.19 : 0.47) + (v.defense - info(g, carrier.i).skating) / 180
      )
        continue;
      gain(g, q.i);
      return;
    }
  }
}
export function checkBlue(g: Game, oldX: number) {
  for (const s of sides) {
    const d = dir(g, s);
    if (d * g.puck.x <= 25) {
      if (g.offside === s) g.offside = -1;
      continue;
    }
    if (oldX * d <= 25 || g.offside === s) {
      const early = g.active[s].some(
        (i) => i % 20 < 18 && i !== g.puck.owner && g.players[i].x * d > 26,
      );
      if (!early) {
        if (g.offside === s) g.offside = -1;
        continue;
      }
      if (oldX * d <= 25 && g.last >= 0 && side(g.last) === s) {
        g.offside = s;
        if (g.puck.owner >= 0) {
          whistle(g, "Offside · entered ahead of the puck", {
            x: d * 20,
            y: g.puck.y >= 0 ? 22 : -22,
          });
          return;
        }
        emit(g, "delayed", "Delayed offside · clear the zone", -1, -1, s);
      }
    }
  }
}
function atNet(g: Game, sign: number, all: Brain[]) {
  const p = g.puck,
    s: Side = dir(g, 0) === sign ? 0 : 1,
    d = opp(s);
  if (g.icing === s && Math.abs(p.y) > 3 && g.strength[s] >= g.strength[d]) {
    const race = (t: Side) =>
      Math.min(...g.active[t].filter((i) => i % 20 < 18).map((i) => dist(g.players[i], p)));
    if (race(d) <= race(s) + 3) {
      whistle(g, "Icing · defending team cannot change", zone(g, s));
      g.icing = s;
      return;
    }
    g.icing = -1;
  }
  if (Math.abs(p.y) > 3.2 || p.z > 4.2) return "miss";
  if (Math.abs(p.y) > 2.88 || p.z > 3.88) {
    brokenPass(g);
    // The iron redirects part of the incoming motion. A slow puck cannot
    // leave a post faster than it arrived.
    const kick = Math.abs(p.y) > 2.88 ? Math.sign(p.y) * Math.min(18, Math.abs(p.vx) * 0.4) : 0;
    p.vx *= -0.66;
    p.vy = p.vy * 0.8 + kick;
    g.flight = "loose";
    emit(g, "post", "Off the iron!", g.last);
    return;
  }
  const shooter = g.shotBy >= 0 ? g.shotBy : g.last;
  if (shooter < 0 || side(shooter) !== s || (g.flight !== "shot" && g.flight !== "dump")) {
    brokenPass(g);
    p.vx *= -0.58;
    return;
  }
  if (g.offside === s) {
    whistle(g, "No goal · delayed offside", { x: 20 * sign, y: 22 });
    return;
  }
  const j = g.active[d].find((i) => i % 20 >= 18);
  const goalie = j === undefined ? undefined : g.players[j];
  const obstructed =
    goalie && all.some((b) => b.side === s && dist(b, goalie) < 2.6 && b.i !== shooter);
  if (obstructed) {
    whistle(g, "No goal · goaltender interference", { x: 20 * sign, y: -22 });
    return;
  }
  g.shots[s]++;
  g.stats[shooter].shots++;
  if (goalie) {
    const keeper = info(g, goalie.i);
    g.stats[goalie.i].against++;
    const screen = all.some(
      (b) =>
        b.i !== shooter &&
        b.i !== goalie.i &&
        b.slot < 18 &&
        isScreen(goalie, g.releasePoint ?? g.players[shooter], b),
    );
    // A potential save is the closest point on the incoming segment, just
    // in front of the equipment. A goalie beaten laterally cannot teleport.
    const speed = Math.hypot(p.vx, p.vy);
    const rewind = clamp(
      ((p.x - goalie.x) * p.vx + (p.y - goalie.y) * p.vy) / Math.max(1, speed * speed) +
        0.45 / Math.max(1, speed),
      Math.min(0.2, 0.13 / Math.abs(p.vx)),
      Math.min(0.2, Math.max(0, (p.x - (g.releasePoint?.x ?? 0)) / p.vx)),
    );
    const contact = {
      tick: g.tick,
      goalie: goalie.i,
      x: p.x - p.vx * rewind,
      y: p.y - p.vy * rewind,
      z: Math.max(0, p.z - p.vz * rewind - 16 * rewind * rewind),
    };
    const gap = dist(goalie, contact);
    const reach = (contact.z < 1.2 ? 3.95 : 3.7) + (keeper.reflexes - 70) * 0.006;
    const quality =
      g.flight === "dump"
        ? 0.007
        : g.shotQuality +
          (screen ? 0.032 : 0) +
          0.007 * gap +
          (70 - keeper.reflexes) * 0.0019 +
          (1 - goalie.energy) * 0.045;
    if (
      gap <= reach &&
      Math.abs(contact.y - goalie.y) <= (3.36 * keeper.height) / 72 &&
      contact.z <= Math.min(4.5, (4.29 * keeper.height) / 72) &&
      goalie.x * sign <= 89.5 &&
      roll(g, 55, shooter) > clamp(quality * 0.84, 0.005, 1)
    ) {
      g.stats[goalie.i].saves++;
      goalie.action = "save";
      goalie.confidence = clamp(goalie.confidence + 0.01, 0, 1);
      const response = saveResponse(g, goalie, screen, contact);
      g.saveContact = { ...contact, response };
      emit(
        g,
        "save",
        name(g, goalie.i) + (screen ? " finds it through traffic" : " turns it aside"),
        goalie.i,
        shooter,
      );
      g.shotBy = -1;
      g.flight = "rebound";
      g.loose = 0;
      if (response === "freeze") whistle(g, "Covered by " + name(g, goalie.i), zone(g, d));
      else if (response === "outlet") gain(g, goalie.i);
      return;
    }
    goalie.confidence *= 0.78;
  }
  score(g, shooter);
}
const netRestitution = 0.45;
function advanceHeight(p: Puck, dt: number, restitution = 0.23) {
  if (dt === 0 || (p.z === 0 && p.vz === 0)) return;
  const height = p.z + p.vz * dt - 16 * dt * dt;
  if (height > 0) {
    p.z = height;
    p.vz -= 32 * dt;
    return;
  }
  // Solve z + vz*t - 16*t² = 0. Use the conjugate on descent to
  // avoid subtracting nearly equal speeds for a low, fast impact.
  const impact = Math.sqrt(p.vz * p.vz + 64 * p.z);
  const hit = p.vz < 0 ? (2 * p.z) / (impact - p.vz) : (p.vz + impact) / 32;
  let remaining = Math.max(0, dt - hit);
  let lift = impact * restitution;
  // A bounce returns to the ice in lift/16 seconds. The later bounces
  // form a geometric series with a finite settling time.
  if (remaining >= lift / 16 / (1 - restitution)) {
    p.z = p.vz = 0;
    return;
  }
  while (lift > 0 && remaining >= lift / 16) {
    remaining -= lift / 16;
    lift *= restitution;
  }
  p.z = remaining * (lift - 16 * remaining);
  p.vz = lift - 32 * remaining;
}
function travel(p: Puck, dt: number, restitution?: number) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  advanceHeight(p, dt, restitution);
}

// Clip the horizontal path to the existing cage envelope. Its front is
// open. Only the part behind the line can meet the side, back or roof.
function behindNet(g: Game, dt: number) {
  if (dt <= 0) return;
  const p = g.puck,
    x = Math.abs(p.x),
    vx = Math.sign(p.x) * p.vx;
  const y = Math.abs(p.y),
    vy = Math.sign(p.y) * p.vy;
  if ((x >= 94 && vx >= 0) || (y >= 3.2 && vy >= 0)) return travel(p, dt);
  const rear = x >= 94 ? (94 - x) / vx : -1;
  const side = y >= 3.2 ? (3.2 - y) / vy : -1;
  const enter = Math.max(0, rear, side);
  const leave = Math.min(
    dt,
    vx < 0 ? (89.125 - x) / vx : vx > 0 ? (94 - x) / vx : Infinity,
    p.vy ? (3.2 * Math.sign(p.vy) - p.y) / p.vy : Infinity,
  );
  if (enter > leave) return travel(p, dt);
  travel(p, enter);
  let contact = false;
  if (p.z >= 4) {
    if (leave <= enter) return travel(p, dt - enter);
    // Use the same ballistic solver relative to the roof. Resume free
    // flight the instant the puck clears the outer edge.
    const over = leave - enter;
    p.z -= 4;
    contact = p.z + p.vz * over - 16 * over * over <= 0;
    travel(p, over, netRestitution);
    p.z += 4;
    travel(p, dt - leave);
  } else {
    if (rear >= 0 || side >= 0) {
      if (rear >= side) p.vx *= -netRestitution;
      if (side >= rear) p.vy *= -netRestitution;
      contact = true;
    }
    travel(p, dt - enter);
  }
  if (contact) deflected(g);
}
function flight(g: Game, all: Brain[]) {
  const p = g.puck;
  g.loose++;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy)) / 9)),
    dt = 0.2 / steps;
  for (let k = 0; k < steps; k++) {
    const old = p.x,
      next = old + p.vx * dt,
      crossing = Math.abs(old) < 89.125 && Math.abs(next) >= 89.125;
    // Sample the crossing before any later ice impact in this substep.
    const line = Math.sign(next) * 89.125;
    const elapsed = crossing ? Math.min(dt, (line - old) / p.vx) : dt;
    if (Math.abs(old) >= 89.125) behindNet(g, dt);
    else travel(p, elapsed);
    if (crossing) p.x = line;
    checkBlue(g, old);
    if (g.phase !== "play") return;
    if (crossing) {
      if (atNet(g, Math.sign(p.x), all) === "miss") behindNet(g, dt - elapsed);
      else if (g.phase !== "play" || g.flight === "rebound" || p.owner >= 0) return;
    }
    const x = p.x,
      y = p.y;
    restrict(p, 0.13);
    if (x !== p.x || y !== p.y) {
      if (p.z > 9) {
        if (
          g.last >= 0 &&
          g.releasePoint &&
          g.releasePoint.x * dir(g, side(g.last)) < -25 &&
          (g.flight === "dump" || g.flight === "pass")
        )
          assess(g, g.last, "Minor", "Delay of game");
        whistle(g, "Puck over the glass", zone(g, side(g.last), x * dir(g, side(g.last)) > 25));
        return;
      }
      const dx = x - p.x,
        dy = y - p.y,
        kick = (1.77 * (p.vx * dx + p.vy * dy)) / (dx * dx + dy * dy);
      p.vx -= dx * kick;
      p.vy -= dy * kick;
      deflected(g);
      emit(g, "boards", "Around the boards", g.last);
    }
    let candidate = -1,
      top = -1;
    for (const q of all) {
      if (q.slot >= 18) {
        if (Math.abs(p.x) > 76 && keeperCanTrap(g, q)) {
          const control = 1.5 + info(g, q.i).defense * 0.007 - dist(p, q) * 0.15;
          if (control > top) {
            top = control;
            candidate = q.i;
          }
        }
        continue;
      }
      if ((q.i === g.last && g.loose < 3) || p.z > 5.7) continue;
      const gap = dist(p, q);
      if (g.flight === "shot") {
        if (
          gap > 3.5 ||
          g.loose > 5 ||
          p.z > 4 ||
          roll(g, 90, q.i) > 0.37 + info(g, q.i).defense * 0.004
        )
          continue;
        if (side(g.shotBy) !== q.side) {
          g.stats[q.i].blocks++;
          emit(g, "block", name(g, q.i) + " blocks the shot", q.i, g.shotBy);
          g.flight = "loose";
          g.shotBy = -1;
          p.vx *= -0.18;
          p.vy *= 0.5;
          p.vz = 1;
          return;
        }
        if (Math.abs(q.x) > 62 && q.i !== g.shotBy && g.shotBy === g.touches[0]) {
          emit(g, "tip", name(g, q.i) + " gets a touch", q.i, g.shotBy);
          g.shotBy = g.last = q.i;
          g.releasePoint = { x: p.x, y: p.y };
          p.vx *= 0.89;
          p.vy += (roll(g, 92) - 0.5) * 12;
          p.vz = p.vz * 0.72 + (roll(g, 712, q.i) - 0.5) * 12;
          g.shotQuality += 0.1;
        }
        continue;
      }
      const opposing = g.last >= 0 && side(g.last) !== q.side;
      if (gap > (g.intended === q.i ? 5.4 : 4.2)) continue;
      if (opposing && g.flight === "pass" && g.loose < 6) {
        const a = info(g, q.i),
          reaching = (p.x - q.x) * q.vx + (p.y - q.y) * q.vy >= 0;
        if (
          gap > (reaching ? 2.85 : 1.85) ||
          roll(g, 103, q.i) > 0.17 + (a.awareness + a.defense) * 0.0026
        )
          continue;
      }
      const v =
        (g.intended === q.i ? 1 : 0) +
        roll(g, 110 + k, q.i) +
        info(g, q.i).awareness * 0.01 -
        gap * 0.17;
      if (v > top) {
        candidate = q.i;
        top = v;
      }
    }
    if (candidate >= 0) {
      gain(g, candidate);
      if (p.owner === candidate && candidate % 20 >= 18) {
        const b = g.players[candidate];
        b.action = "carry";
        b.intent = "trap puck";
        b.trace = "trap puck · " + (p.x * dir(g, b.side) < -89 ? "in trapezoid" : "in front");
        b.since = g.tick;
        p.vx = p.vy = 0;
      }
      return;
    }
  }
  p.vx *= 0.984;
  p.vy *= 0.984;
  if (g.loose > 90)
    whistle(g, "Puck tied up along the boards", {
      x: Math.sign(p.x || 1) * (Math.abs(p.x) > 25 ? 69 : 20),
      y: Math.sign(p.y || 1) * 22,
    });
}
export function play(g: Game) {
  const p = g.puck,
    all = g.active.flat().map((i) => g.players[i]);
  if (p.owner < 0) {
    separate(g, all);
    // Resolve simultaneous sticks in flight order, including intervening
    // defenders, so the team listed first has no priority on deflections.
    if (g.flight === "shot") all.sort((a, b) => (a.x - b.x) * p.vx + (a.y - b.y) * p.vy);
    flight(g, all);
    return;
  }
  const b = g.players[p.owner],
    old = p.x;
  g.held++;
  if (b.slot >= 18) {
    separate(g, all);
    // Keep the blade on the point of collection during the brief survey.
    const pass = outlet(g, b, lane);
    if (pass) {
      launch(g, b, pass.x, pass.y, pass.speed, pass.receiver < 0 ? "dump" : "pass", 2);
      g.intended = pass.receiver;
      if (pass.receiver < 0) {
        if (g.strength[b.side] >= g.strength[opp(b.side)]) g.icing = b.side;
        emit(g, "dump", name(g, b.i) + " rims it around the boards", b.i);
      } else {
        g.lastPass = g.tick;
        emit(
          g,
          "pass",
          name(g, b.i) + " starts the breakout to " + name(g, pass.receiver),
          b.i,
          pass.receiver,
        );
      }
    }
    return;
  }
  p.x = b.x + dir(g, b.side) * 1.35;
  p.y = b.y + (info(g, b.i).hand === "L" ? -1 : 1) * 1.4 * dir(g, b.side);
  restrict(p, 0.2);
  p.vx = b.vx;
  p.vy = b.vy;
  checkBlue(g, old);
  if (g.phase !== "play") return;
  contact(g, all);
  if (g.phase !== "play") return;
  separate(g, all, true);
  if (p.owner === b.i) choose(g, b);
}
