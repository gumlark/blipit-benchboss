import type { Game, Brain, Side, XY } from "./types";
import { clamp, dir, dist, emit, info, opp, roll, side, sides, name, newPuck } from "./base";
import { overtime } from "./rules";
import { aroundCage, retrieval } from "./goalie";

const gate = (s: Side) => ({ x: s === 0 ? -18 : 18, y: -40 });
const isSkater = (i: number) => i % 20 < 18;
const extendedShift = 90 * 5;
export function restrict(p: XY, limit = 0) {
  const a = Math.max(0, Math.abs(p.x) - 72),
    b = Math.max(0, Math.abs(p.y) - 14.5),
    r = Math.sqrt(a * a + b * b);
  if (r > 28 - limit) {
    p.x = Math.sign(p.x) * Math.min(Math.abs(p.x), 72 + (a * (28 - limit)) / r);
    p.y = Math.sign(p.y) * Math.min(Math.abs(p.y), 14.5 + (b * (28 - limit)) / r);
  }
}

// Keep a named special unit together for its entire shift. An energy threshold on
// every tick makes the exhausted skater jump in and out as soon as they recover.
function targetUnit(g: Game, s: Side, n: number, alternate = g.alternate?.[s]) {
  const f = g.line[s] * 3,
    b = 12 + g.pair[s] * 2,
    even = [f, f + 1, f + 2, b, b + 1];
  const units = g.teams[s].units,
    delta = g.strength[s] - g.strength[opp(s)];
  const special = delta > 0 ? units.pp : delta < 0 ? units.pk : overtime(g) ? units.ot : null;
  const desired: number[] = [];
  function offer(slot: number) {
    const i = 20 * s + slot;
    if (!desired.includes(i) && !g.ejected.includes(i) && !g.penalties.some((p) => p.i === i))
      desired.push(i);
  }
  if (special && !alternate) for (const j of special) offer(j);
  // The relief unit keeps at least one defender in OT and two when shorthanded.
  const relief =
    delta < 0 ? [f, f + 1, b, b + 1, f + 2] : overtime(g) ? [f, f + 1, b, f + 2, b + 1] : even;
  for (const j of relief) if (!special || !alternate || !special.includes(j)) offer(j);
  // Rotate emergency replacements with the line. Starting at slot zero
  // every time would keep the same forward out across successive shifts.
  if (desired.length < n) {
    const start = (g.line[s] * 3 + g.pair[s] * 5 + (alternate ? 9 : 0)) % 18;
    for (let k = 0; k < 18 && desired.length < n; k++) {
      const j = (start + k) % 18;
      if (!special || !alternate || !special.includes(j)) offer(j);
    }
    for (let k = 0; k < 18 && desired.length < n; k++) offer((start + k) % 18);
  }
  return desired.slice(0, n);
}

// A called unit can still be on the ice if a turnover interrupted the
// previous change. Prefer the special unit that keeps fewer overdue skaters.
function chooseSpecial(g: Game, s: Side, n: number, skaters: number[], relief: boolean) {
  const overdue = skaters.filter((i) => g.players[i].shift >= extendedShift);
  if (!overdue.length) return relief;
  const overlap = (alternate: boolean) =>
    targetUnit(g, s, n, alternate).filter((i) => overdue.includes(i));
  const planned = overlap(relief);
  const other = overlap(!relief);
  if (planned.length !== other.length) return planned.length < other.length ? relief : !relief;
  // For equal counts, relieve the greater accumulated time past 90 seconds.
  // Earlier games keep the planned unit on every count tie.
  if (g.rules.reliefTiebreak === true) {
    const excess = (unit: number[]) =>
      unit.reduce((total, i) => total + (g.players[i].shift - extendedShift), 0);
    if (excess(other) < excess(planned)) return !relief;
  }
  return relief;
}
function enter(g: Game, i: number, box = false) {
  const p = g.players[i],
    point = box ? { x: p.side === 0 ? -7 : 7, y: 40 } : gate(p.side);
  g.stats[i].shifts++;
  p.shift = 0;
  p.next = g.tick;
  p.action = "change";
  p.intent = "enter";
  p.since = g.tick;
  p.x = point.x;
  p.y = point.y;
  p.vx = 0;
  p.vy = 0;
  p.replacement = undefined;
  p.sight = undefined;
  p.lastSeen = { x: g.puck.x, y: g.puck.y };
}
function startChange(g: Game, p: Brain, replacement: number) {
  p.replacement = replacement;
  p.intent = "change";
  p.action = "change";
  p.since = g.tick;
  p.target = gate(p.side);
  p.trace = "change · bench gate · replaced by " + name(g, replacement);
  const next = g.players[replacement];
  next.intent = "prepare";
  next.trace = "prepare · relieve " + name(g, p.i) + " at the gate";
}
export function units(g: Game, s: Side, draw = false) {
  const c = g.coaches[s],
    old = g.active[s],
    team = g.teams[s],
    d = dir(g, s);
  const carrier = g.puck.owner,
    owned = carrier >= 0 && side(carrier) === s;
  const offensive = owned && g.puck.x * d > 5 && g.offside < 0;
  const reliefWindow =
    g.offside < 0 &&
    ((owned && g.puck.x * d > -22) || g.puck.x * d > 33) &&
    old.some((i) => isSkater(i) && g.players[i].shift > 360);
  const chip =
    g.flight === "dump" && g.last >= 0 && side(g.last) === s && g.puck.x * d > 40 && g.icing < 0;
  const protectedDraw = draw && g.icing === s && old.length > 0;
  const pulled = c.pull || g.delayed?.side === opp(s);
  const n = g.strength[s] + Number(pulled),
    goalie = s * 20 + c.goalie;
  const skaters = old.filter(isSkater);
  const age = (g.tick - g.changed[s]) / 5;
  const exhausted = skaters.some((i) => g.players[i].shift >= 130 && g.players[i].energy < 0.42);
  const requested = (c.line >= 0 && c.line !== g.line[s]) || (c.pair >= 0 && c.pair !== g.pair[s]);
  const special = g.strength[s] !== g.strength[opp(s)] || overtime(g);
  const newSituation = draw && special && (!old.length || old.length !== n + Number(!pulled));
  if (newSituation) {
    g.alternate ??= [false, false];
    g.alternate[s] =
      !protectedDraw &&
      g.strength[s] < g.strength[opp(s)] &&
      chooseSpecial(g, s, n, skaters, false);
    g.changed[s] = g.tick;
  }
  const rotate =
    !protectedDraw &&
    !newSituation &&
    (draw || offensive || chip || reliefWindow) &&
    (age >= (draw ? 30 : 43) || (exhausted && age >= 27) || requested);
  if (rotate) {
    // An aborted change can leave a member of the next unit in a long
    // shift. Avoid calling them straight back for another entire cycle.
    const tired = (base: number, size: number) =>
      skaters.some((i) => g.players[i].shift >= 305 && i % 20 >= base && i % 20 < base + size);
    let line = c.line >= 0 ? c.line : c.match ? 3 - g.line[opp(s)] : (g.line[s] + 1) % 4;
    let pair = c.pair >= 0 ? c.pair : (g.pair[s] + 1) % 3;
    if (c.line < 0) for (let k = 0; k < 3 && tired(line * 3, 3); k++) line = (line + 1) % 4;
    if (c.pair < 0) for (let k = 0; k < 2 && tired(12 + pair * 2, 2); k++) pair = (pair + 1) % 3;
    g.alternate ??= [false, false];
    const callChanged = line !== g.line[s] || pair !== g.pair[s];
    g.line[s] = line;
    g.pair[s] = pair;
    const alternate = special && chooseSpecial(g, s, n, skaters, !g.alternate[s]);
    const unitChanged = alternate !== g.alternate[s];
    g.alternate[s] = alternate;
    if (special ? unitChanged || (alternate && callChanged) : callChanged) {
      emit(
        g,
        "change",
        team.abbr +
          " · " +
          (special
            ? g.alternate[s]
              ? "relief unit"
              : "first unit"
            : "line " + (line + 1) + ", pair " + (pair + 1)),
        -1,
        -1,
        s,
      );
    }
    g.changed[s] = g.tick;
  }
  // Most ticks use the same five skaters. Avoid building a change plan
  // when the unit and the selected goalie are already in position.
  if (
    !draw &&
    !special &&
    !pulled &&
    !g.penalties.length &&
    !g.ejected.length &&
    old.length === 6 &&
    old.includes(goalie) &&
    old.every((i) => g.players[i].replacement === undefined) &&
    skaters.every((i) =>
      i % 20 < 12
        ? Math.floor((i % 20) / 3) === g.line[s]
        : Math.floor(((i % 20) - 12) / 2) === g.pair[s],
    )
  )
    return;
  const desired = targetUnit(g, s, n);
  if (draw) {
    const next = protectedDraw
      ? skaters
          .filter((i) => !g.ejected.includes(i) && !g.penalties.some((p) => p.i === i))
          .slice(0, n)
      : desired;
    if (protectedDraw)
      for (const i of desired) if (next.length < n && !next.includes(i)) next.push(i);
    if (!pulled) next.push(goalie);
    for (const i of old) g.players[i].replacement = undefined;
    for (const i of next) if (!old.includes(i)) enter(g, i);
    g.active[s] = next;
    return;
  }
  // An assessed penalty changes manpower immediately. Its expiry sends a player
  // from the box, and never re-forms an entire unit in the middle of play.
  const next = old.filter((i) => !g.ejected.includes(i) && !g.penalties.some((p) => p.i === i));
  let count = next.filter(isSkater).length;
  let net = next.find((i) => !isSkater(i));
  if (count < n - Number(pulled && net !== undefined)) {
    for (let k = g.events.length - 1; k >= 0 && g.events[k].tick === g.tick; k--) {
      const { kind, side: released, player } = g.events[k];
      if (
        kind !== "release" ||
        released !== s ||
        next.includes(player) ||
        g.ejected.includes(player) ||
        g.penalties.some((q) => q.i === player)
      )
        continue;
      next.push(player);
      enter(g, player, true);
      if (++count >= n - Number(pulled && net !== undefined)) break;
    }
  }
  // A coach can recall the goalie while the replacement skater is still on
  // the ice. Send the extra player to the gate and keep goal protection honest.
  const outgoing = next.filter((i) => !desired.includes(i) && isSkater(i));
  const missing = desired.filter((i) => !next.includes(i));
  const inTransit = new Set<number>();
  let committed = false;
  for (let k = 0; k < next.length; k++) {
    const p = g.players[next[k]],
      j = p.replacement;
    if (j === undefined) continue;
    const stays = p.i === carrier || (p.i === g.intended && g.flight === "pass");
    const valid = isSkater(p.i)
      ? isSkater(j)
        ? outgoing.includes(p.i) && missing.includes(j)
        : !pulled && net === undefined && count > n
      : pulled
        ? isSkater(j) && missing.includes(j)
        : j === goalie && p.i !== goalie;
    if (stays || !valid || next.includes(j) || inTransit.has(j)) {
      p.replacement = undefined;
      p.next = g.tick;
      continue;
    }
    // Scrub an exposed change if the attackers have turned it over before
    // reaching our gate. A committed skater close to the boards finishes.
    const distance = dist(p, gate(s));
    if (isSkater(p.i) && isSkater(j) && !owned && g.puck.x * d < 0 && distance > 14) {
      // Let one overdue player finish a covered change through neutral ice
      // or a teammate's loose pass. Turning back on every pass can trap a
      // skater for several shifts. A dangerous rush still takes precedence.
      const depth = g.puck.x * d;
      const safe =
        depth >= -25 || (carrier < 0 && g.last >= 0 && side(g.last) === s && g.flight === "pass");
      const covered =
        !committed &&
        p.shift >= extendedShift &&
        safe &&
        g.flight !== "shot" &&
        g.flight !== "rebound" &&
        next.filter(
          (id) =>
            isSkater(id) &&
            g.players[id].replacement === undefined &&
            g.players[id].x * d <= depth + 5,
        ).length >= 2;
      if (!covered) {
        p.replacement = undefined;
        p.next = g.tick;
        continue;
      }
      committed = true;
    }
    inTransit.add(j);
    if (distance > 4.8) continue;
    next[k] = j;
    p.replacement = undefined;
    enter(g, j);
    if (!isSkater(j)) {
      net = j;
      if (isSkater(p.i)) count--;
    } else if (!isSkater(p.i)) {
      net = undefined;
      count++;
    }
  }
  if (net !== undefined) {
    const keeper = g.players[net];
    if (keeper.replacement === undefined && keeper.i !== carrier) {
      if (pulled && count < n) {
        const j = missing.find((i) => !next.includes(i) && !inTransit.has(i));
        if (j !== undefined) {
          startChange(g, keeper, j);
          inTransit.add(j);
        }
      } else if (!pulled && net !== goalie) startChange(g, keeper, goalie);
    }
  }
  // The initial draw positions the goalie directly. During play a returning
  // goalie enters at the gate, not in the crease.
  if (!pulled && net === undefined && !inTransit.has(goalie)) {
    if (count > n) {
      const i = [...outgoing, ...next].find(
        (i) =>
          isSkater(i) &&
          i !== carrier &&
          next.includes(i) &&
          g.players[i].replacement === undefined,
      );
      if (i !== undefined) startChange(g, g.players[i], goalie);
    } else {
      next.push(goalie);
      enter(g, goalie);
    }
  }
  for (const i of missing) {
    if (count >= n - Number(pulled && net !== undefined)) break;
    if (!next.includes(i) && !inTransit.has(i)) {
      next.push(i);
      enter(g, i, true);
      count++;
    }
  }
  // Stage changes in waves. Do not release the puck carrier or the intended
  // receiver. Keep at least one defender back when changing a pair in play.
  if (offensive || chip || reliefWindow) {
    const gatePoint = gate(s);
    const candidates = outgoing.filter(
      (i) =>
        next.includes(i) &&
        (offensive || chip || g.players[i].shift > 360) &&
        g.players[i].replacement === undefined &&
        i !== carrier &&
        i !== g.intended,
    );
    const changeCost = (p: Brain) => dist(p, gatePoint) - Math.max(0, p.shift - 240) * 0.26;
    candidates.sort((a, b) => changeCost(g.players[a]) - changeCost(g.players[b]));
    let leaving = next.filter((i) => g.players[i].replacement !== undefined);
    for (const i of candidates) {
      if (leaving.length >= (offensive || chip ? 2 : 1)) break;
      if (i % 20 >= 12 && leaving.some((j) => j % 20 >= 12)) continue;
      const available = missing.filter((j) => !next.includes(j) && !inTransit.has(j));
      const j =
        available.find((j) => j % 20 === ((i % 20) % 3) + g.line[s] * 3 && i % 20 < 12) ??
        available.find((j) => j % 20 >= 12 === i % 20 >= 12) ??
        available[0];
      if (j === undefined) break;
      startChange(g, g.players[i], j);
      inTransit.add(j);
      leaving = [...leaving, i];
    }
  }
  g.active[s] = next;
}

export function lineUp(g: Game) {
  g.puck = { ...newPuck(), ...g.spot };
  g.last = -1;
  g.touches = [];
  g.offside = -1;
  g.loose = 0;
  for (const s of sides) {
    units(g, s, true);
    const d = dir(g, s);
    g.active[s].forEach((i, k) => {
      const p = g.players[i],
        goal = p.slot >= 18;
      p.x = goal ? -86 * d : g.spot.x - d * (k === 0 ? 2 : k > 2 ? 20 : 7);
      p.y = goal ? 0 : g.spot.y + (k === 0 ? 0 : (k % 2 ? -1 : 1) * (k < 3 ? 12 : 17));
      p.vx = p.vy = 0;
      p.next = g.tick;
      p.action = "faceoff";
      p.lastSeen = { ...g.spot };
      p.intent = "draw";
      p.replacement = undefined;
      p.sight = undefined;
      restrict(p, 2);
    });
  }
}
export function drop(g: Game) {
  g.icing = -1;
  const [a, b] = g.active.map((u) => u[0]),
    s = roll(g, 17) < 0.5 + (info(g, a).awareness - info(g, b).awareness) * 0.005 ? 0 : 1;
  g.stats[a].draws++;
  g.stats[b].draws++;
  const i = g.active[s][0];
  g.stats[i].fo++;
  g.puck.owner = g.last = i;
  g.touches = [i];
  g.held = 0;
  g.phase = "play";
  g.stoppage = "";
  emit(g, "faceoff", name(g, i) + " wins the draw", i, s ? a : b);
}
export function lane(a: XY, b: XY, foes: Brain[]) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    den = dx * dx + dy * dy || 1;
  let clearance = 24;
  for (const f of foes) {
    const t = clamp(((f.x - a.x) * dx + (f.y - a.y) * dy) / den, 0, 1);
    if (t > 0.09) clearance = Math.min(clearance, dist(f, { x: a.x + t * dx, y: a.y + t * dy }));
  }
  return clearance;
}

// A body beyond the puck (or behind the netminder) cannot block the view.
export function isScreen(keeper: XY, target: XY, body: XY) {
  const dx = target.x - keeper.x,
    dy = target.y - keeper.y,
    rx = body.x - keeper.x,
    ry = body.y - keeper.y;
  const length = Math.hypot(dx, dy);
  if (length < 4) return false;
  const depth = (rx * dx + ry * dy) / length;
  return (
    depth > 1 && depth < Math.min(24, length - 1.5) && Math.abs(rx * dy - ry * dx) < length * 1.55
  );
}

// One observation per player's reaction interval. Screening and a puck behind
// the skater make misses more likely. A missed read cannot reveal new velocity,
// possession or the direction of the next pass.
export function decide(g: Game, p: Brain, mates: Brain[], foes: Brain[], chaser: number) {
  if (p.replacement !== undefined) return;
  const s = p.side,
    d = dir(g, s),
    c = g.coaches[s],
    a = info(g, p.i),
    goal = p.slot >= 18;
  const now = g.tick,
    puck = g.puck,
    carrier = p.i === puck.owner;
  const separation = dist(p, puck);
  const traffic =
    goal &&
    [...mates, ...foes].some(
      (q) => q.i !== p.i && q.i !== puck.owner && q.i !== g.shotBy && isScreen(p, puck, q),
    );
  const behind = !goal && p.vx * (puck.x - p.x) + p.vy * (puck.y - p.y) < -7 * separation;
  const vision = clamp(
    0.72 +
      a.awareness * 0.0027 +
      (p.confidence - 0.5) * 0.08 -
      Number(behind) * 0.16 -
      Number(traffic) * 0.43,
    0.2,
    0.99,
  );
  const seen = carrier || separation < (traffic ? 5 : 19) || roll(g, 24, p.i) < vision;
  if (seen) {
    p.lastSeen = { x: puck.x, y: puck.y };
    p.sight = { vx: puck.vx, vy: puck.vy, side: puck.owner >= 0 ? side(puck.owner) : -1 };
  }
  const sight = p.sight ?? { vx: 0, vy: 0, side: -1 };
  const { x, y } = p.lastSeen,
    u = x * d,
    own = sight.side === s;
  const attack = own || (sight.side < 0 && g.last >= 0 && side(g.last) === s && seen);
  const danger = u < -42 && Math.abs(y) < 25;
  const trailing = g.score[s] < g.score[opp(s)] && g.period >= 3 && g.clock < 300;
  const protecting = g.score[s] > g.score[opp(s)] && g.period >= 3 && g.clock < 300;
  const pk = g.strength[s] < g.strength[opp(s)],
    pp = g.strength[s] > g.strength[opp(s)];
  const risk = clamp(
    (c.strategy === "Attack" ? 0.24 : c.strategy === "Protect" ? -0.25 : 0) +
      (trailing ? 0.23 : protecting ? -0.13 : 0) +
      (a.aggression + c.risk - 100) * 0.003 +
      (p.confidence - 0.5) * 0.09 -
      0.12 * (1 - p.energy) +
      0.4,
    0.08,
    0.95,
  );
  const defender = a.position === "D",
    wing = a.position === "LW" ? -1 : a.position === "RW" ? 1 : p.slot % 2 ? 1 : -1;
  const rank = mates.indexOf(p);
  let intent = "support",
    tx = u - 15,
    ty = wing * 18;
  if (goal) {
    // Project only as far ahead as the latest observed trajectory allows.
    // Hug the near post on a wraparound and challenge shots in the slot.
    const closing = sight.vx * d < -8;
    const lead = closing ? Math.min(0.22, (a.reflexes / 100) * 0.23) : 0;
    const sideY = y + clamp(sight.vy * lead, -5, 5);
    const wrap = u < -87,
      angle = sideY / Math.max(4, 89 + u);
    const depth = wrap
      ? 1.5
      : clamp(3 + (u + 85) * 0.09 + risk - (traffic ? 0.6 : 0) - Math.abs(angle), 1.6, 6);
    intent = traffic
      ? "track screen"
      : wrap
        ? "seal post"
        : closing
          ? "challenge shot"
          : "square up";
    tx = -89 + depth;
    ty = clamp(angle * depth, -2.9, 2.9);
    if (traffic) ty = clamp(ty + (p.y >= ty ? 0.55 : -0.55), -3.1, 3.1);
    p.action = "track";
    const intercept = seen && !carrier && u < -77 ? retrieval(g, p, risk) : undefined;
    if (carrier) {
      intent = "survey outlets";
      tx = p.x * d;
      ty = p.y;
      p.action = "carry";
    } else if (intercept) {
      intent = "collect puck";
      tx = intercept.x;
      ty = intercept.y;
      p.action = "retrieve";
    }
    if (!carrier && (p.x * d < -88 || tx < -88)) {
      const route = aroundCage(p, d, tx, ty);
      tx = route.x;
      ty = route.y;
    }
  } else if (carrier) {
    const needTag = u <= 25 && u > 3 && mates.some((q) => q !== p && q.slot < 18 && q.x * d > 25.4);
    const pressure = foes.some((q) => dist(p, q) < 11 && d * (q.x - p.x) > 0);
    intent = needTag ? "regroup" : pressure ? "evade" : "carry";
    tx = needTag ? 14 : u > 81 ? 64 : Math.min(80, u + 26);
    ty = needTag
      ? (p.y < 0 ? -1 : 1) * 28
      : u < -5 && c.breakout === "Chip"
        ? wing * 32
        : u < 25
          ? wing * 14
          : wing * 6;
    if (pressure) ty += (p.y > 0 ? -1 : 1) * 12;
    // Commit only after actually beating the last defender at speed.
    // A backchecker recovering shoulder-to-shoulder cancels the move.
    const committed = g.held > 0 && (p.intent === "breakaway" || p.intent === "deke");
    const clean =
      !needTag &&
      u >= 30 &&
      u < (committed ? 84 : 62) &&
      p.vx * d > (committed ? 5 : 16) &&
      Math.abs(y) < 20 &&
      foes.some((q) => q.slot >= 18) &&
      !foes.some((q) => q.slot < 18 && Math.abs(q.y) < 25 && q.x * d > u - (committed ? 1 : 8));
    if (clean) {
      const deke = committed
        ? p.intent === "deke"
        : roll(g, 716, p.i) < (a.creativity * 0.006 + a.skating * 0.002 + risk * 0.17) * p.energy;
      intent = deke ? "deke" : "breakaway";
      const stick = d * (a.hand === "L" ? -1 : 1);
      tx = 83;
      // Show the puck on the forehand, then cut across the goalie.
      ty = deke ? (u < 61 ? 7 : -5) * stick : (p.y > 0 ? 1 : -1) * 3;
    }
    if (u > 87) {
      intent = "cycle";
      tx = 72;
      ty = (y > 0 ? 1 : -1) * 15;
    }
  } else if (g.offside === s || (own && u <= 25 && p.x * d > 24)) {
    intent = "tag up";
    tx = 16;
    ty = p.y;
  } else if (
    defender &&
    !attack &&
    !pk &&
    u > -54 &&
    u < 60 &&
    (sight.vx * d < -6 || u < 30) &&
    !(separation < 8 && chaser === p.i)
  ) {
    // Start the pivot while a rush is still in neutral ice. Close the
    // middle on a recovery instead of racing the puck to the boards.
    const beaten = p.x * d > u - 4;
    const retreat = clamp(-sight.vx * d, 0, 26);
    const cushion = 15 + (1 - risk) * 8 + retreat * 0.58;
    intent = beaten ? "recover inside" : "hold gap";
    tx = clamp(u - cushion, -76, 20);
    ty = wing * (beaten ? 4 : 8) + y * 0.29;
  } else if (!own && chaser === p.i && (!pk || u < -29 || sight.side < 0)) {
    intent = sight.side < 0 ? "retrieve" : "pressure";
    const look = 0.11 + (a.awareness / 100) * 0.12;
    tx = u + clamp(sight.vx * d * look, -6, 6);
    ty = y + clamp(sight.vy * look, -6, 6);
  } else if (attack) {
    if (defender) {
      const pinch =
        u > 48 && Math.sign(y) === wing && risk > 0.51 && p.energy > 0.42 && p.shift < 245 && !pk;
      intent = pinch ? "pinch" : "hold point";
      tx = pinch ? 58 : clamp(u - 26, -79, 32);
      ty = wing * 21;
      // The weak-side defender stays goal-side of a turnover while the
      // partner supports the puck. Close the middle against a stretch pass.
      if (!pinch && Math.sign(y || 1) !== wing) {
        tx = Math.min(tx, clamp(u - 41 + risk * 9, -79, 25));
        ty = wing * 12;
      }
    } else if (
      a.position === "C" &&
      mates.some((q) => q.slot >= 12 && q.slot < 18 && q.intent === "pinch")
    ) {
      intent = "cover pinch";
      tx = 30;
      ty = Math.sign(y || 1) * 13;
    } else if (
      u > 32 &&
      (a.position === "C" || rank === 0 || (pp && c.special === "Crash" && rank === 1))
    ) {
      intent = "screen";
      tx = 80;
      ty = wing * 3.7;
    } else {
      // Select the most useful open lane rather than following the carrier.
      intent = "create space";
      tx =
        u <= 25
          ? Math.min(20, u + 10 + 10 * risk + (c.breakout === "Stretch" ? 7 : 0))
          : Math.min(74, u + 10);
      const wide = wing * (pp && c.special === "Umbrella" ? 28 : 22),
        cut = wing * (8 + a.creativity * 0.042);
      const cost = (yy: number) => {
        const point = { x: d * tx, y: yy };
        const open = lane(p.lastSeen, point, foes);
        const crowded = mates.some((q) => q !== p && dist(q, point) < 8);
        return (
          open - Math.max(0, 12 - Math.abs(yy - y)) - Number(crowded) * 7 - dist(p, point) * 0.09
        );
      };
      ty = cost(cut) > cost(wide) + 2 ? cut : wide;
    }
  } else if (pk) {
    intent = "protect slot";
    tx = (defender || rank > 1 ? -75 : -54) + clamp((u + 60) * 0.21, -5, 14);
    ty = (rank % 2 ? 1 : -1) * 10 + y * 0.16;
  } else if (defender || danger || rank >= c.forecheck) {
    intent = "guard slot";
    tx = clamp(u - 20 + c.pressure * 0.14, -79, 24) + (defender ? 0 : 12);
    ty = wing * (danger ? 7 : 13) + y * 0.26;
  } else {
    intent = "cut lane";
    tx = u - 8 - 12 * (1 - risk);
    ty = y * 0.46 + wing * 14;
  }
  if (intent !== p.intent) {
    p.memory = p.intent;
    p.since = now;
  }
  p.intent = intent;
  p.target = { x: tx * d, y: ty };
  restrict(p.target, 1.7);
  p.next = now + (goal ? 1 : p.reaction) + Number(!seen) + Number(p.energy < 0.32);
  p.trace =
    intent +
    " · " +
    (seen ? "puck seen" : "last sighting") +
    " · " +
    (pk ? "PK" : pp ? "PP" : trailing ? "late risk" : "even") +
    " · risk " +
    Math.round(risk * 100);
}
function glide(g: Game, p: Brain) {
  const a = info(g, p.i),
    goal = p.slot >= 18,
    s = p.side,
    d = dir(g, s);
  const dx = p.target.x - p.x,
    dy = p.target.y - p.y,
    range = Math.sqrt(dx * dx + dy * dy) || 0.01;
  const speed = goal
    ? (9 + a.skating * 0.075 + a.reflexes * 0.016) * (0.78 + 0.22 * p.energy)
    : (13 + a.skating * 0.16 - a.build * 0.3) *
      (0.72 + 0.28 * p.energy) *
      (p.intent === "pressure" ? 0.83 + g.coaches[s].pressure * 0.002 : 1);
  const mult = Math.min(2.3, speed / range);
  let ax = dx * mult - p.vx;
  const ay = dy * mult - p.vy;
  // Brake before crossing the blue line, including between reaction cycles.
  // A skater can still arrive early on a turnover or a poorly timed entry.
  if (
    !goal &&
    p.replacement === undefined &&
    p.i !== g.puck.owner &&
    p.sight?.side === s &&
    p.lastSeen.x * d <= 25 &&
    p.x * d > 11
  ) {
    const maxForward = Math.max(-18, Math.min(12, (21.5 - p.x * d) * 2));
    if ((ax + p.vx) * d > maxForward) ax = maxForward * d - p.vx;
  }
  const brake = ax * p.vx + ay * p.vy < 0,
    bite = goal ? (0.61 + a.skating * 0.006) * (0.8 + 0.2 * p.energy) : 1,
    traction = Math.min(
      1,
      (bite * (brake ? 7 : 5.3)) / Math.max(0.1, Math.sqrt(ax * ax + ay * ay)),
    );
  p.vx += ax * traction;
  p.vy += ay * traction;
  const prevX = p.x * d;
  p.x += p.vx * 0.2;
  p.y += p.vy * 0.2;
  if (goal && Math.abs(p.y) < 4 && p.x * d < -88 && p.x * d > -94.5) {
    // A hard cut can carry the goalie beyond the way point.
    if (prevX <= -88 && prevX >= -94.5) {
      p.y = Math.sign(p.y - p.vy * 0.2 || 1) * 4;
      p.vy = 0;
    } else {
      p.x = (prevX > -88 ? -88 : -94.5) * d;
      p.vx = 0;
    }
  }
  if (!goal && Math.abs(p.y) < 3.9 && Math.abs(p.x) > 88 && Math.abs(p.x) < 94)
    p.y = p.y < 0 ? -4 : 4;
  restrict(p, 1);
  if (p.replacement !== undefined) p.action = "change";
  else if (!goal) p.action = brake ? "glide" : "skate";
  p.shift++;
  g.stats[p.i].toi = (Math.round(g.stats[p.i].toi * 5) + 1) / 5;
  p.energy = clamp(
    p.energy -
      (goal
        ? (0.0000128 - 0.000000092 * a.stamina) * (1 + Math.min(range, 10) * 0.04)
        : (0.0028 - 0.000016 * a.stamina) * (0.65 + range * 0.007)),
    0.1,
    1,
  );
}
export function skate(g: Game) {
  for (const s of sides) {
    const mates = g.active[s].map((i) => g.players[i]),
      foes = g.active[opp(s)].map((i) => g.players[i]);
    let chaser = -1,
      best = Infinity;
    // Prefer a nearby forward, but never leave a free puck beside a defender.
    for (const p of mates)
      if (p.slot < 18 && p.replacement === undefined) {
        const cost =
          dist(p, p.lastSeen) +
          (p.slot >= 12 ? 5 : 0) +
          (1 - p.energy) * 5 -
          (p.intent === "pressure" ? 1.5 : 0);
        if (cost < best) {
          best = cost;
          chaser = p.i;
        }
      }
    for (const p of mates) {
      if (
        g.tick >= p.next ||
        (p.i === g.puck.owner && g.held === 0) ||
        (p.i !== chaser && p.intent === "pressure")
      )
        decide(g, p, mates, foes, chaser);
    }
  }
  // Both clubs read the same positions. Advancing one team before the other
  // gave the first team's pursuers a full skating step on every breakaway.
  for (const s of sides) for (const i of g.active[s]) glide(g, g.players[i]);
  for (const p of g.players)
    if (!g.active[p.side].includes(p.i)) {
      p.energy = Math.min(1, p.energy + 0.0013);
      if (g.penalties.some((q) => q.i === p.i)) {
        p.intent = "serve";
        p.trace = "serve · penalty box";
      } else if (g.active[p.side].some((i) => g.players[i].replacement === p.i)) {
        p.intent = "prepare";
        p.trace = "prepare · bench gate";
      } else {
        p.intent = p.energy > 0.79 ? "ready" : "recover";
        p.trace = p.intent + " · bench";
      }
      p.shift = 0;
    }
}
