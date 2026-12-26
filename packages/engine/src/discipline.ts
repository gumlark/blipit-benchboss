import type { Game, Penalty, Side } from "./types";
import { clamp, dir, dist, emit, info, name, opp, roll, side, sides } from "./base";
import { assess, count, overtime, startPenaltyShot, score, whistle } from "./rules";

// On-ice calls. Outcome codes distinguish on-clock minutes, personal minutes and removal.
// See docs/discipline.md for the table sources, context gates and omitted league actions.
type Sanction = "minor" | "double" | "major" | "majorGame" | "match" | "misconduct" | "game";
type Entry = { rule: number; outcomes: Sanction[] };
export const calls = {
  "Abuse of officials": { rule: 39, outcomes: ["minor", "misconduct", "game"] },
  "Physical abuse of officials": { rule: 40, outcomes: ["game"] },
  Boarding: { rule: 41, outcomes: ["minor", "major", "majorGame", "match"] },
  Charging: { rule: 42, outcomes: ["minor", "major", "majorGame", "match"] },
  "Checking from behind": { rule: 43, outcomes: ["majorGame", "match"] },
  Clipping: { rule: 44, outcomes: ["minor", "majorGame", "match"] },
  Elbowing: { rule: 45, outcomes: ["minor", "major", "majorGame", "match"] },
  "Head-butting": { rule: 47, outcomes: ["double", "majorGame", "match"] },
  "Illegal check to the head": { rule: 48, outcomes: ["minor", "match"] },
  Kicking: { rule: 49, outcomes: ["match"] },
  Kneeing: { rule: 50, outcomes: ["minor", "majorGame", "match"] },
  Roughing: { rule: 51, outcomes: ["minor"] },
  "Slew-footing": { rule: 52, outcomes: ["match"] },
  "Throwing equipment": { rule: 53, outcomes: ["minor", "misconduct"] },
  Holding: { rule: 54, outcomes: ["minor"] },
  "Holding the stick": { rule: 54, outcomes: ["minor"] },
  Hooking: { rule: 55, outcomes: ["minor", "majorGame"] },
  Interference: { rule: 56, outcomes: ["minor", "major", "majorGame", "match"] },
  Tripping: { rule: 57, outcomes: ["minor"] },
  "Butt-ending": { rule: 58, outcomes: ["double", "majorGame", "match"] },
  "Cross-checking": { rule: 59, outcomes: ["minor", "majorGame", "match"] },
  "High sticking": { rule: 60, outcomes: ["minor", "double", "match"] },
  Slashing: { rule: 61, outcomes: ["minor", "majorGame", "match"] },
  Spearing: { rule: 62, outcomes: ["double", "majorGame", "match"] },
  "Delay of game": { rule: 63, outcomes: ["minor"] },
  Embellishment: { rule: 64, outcomes: ["minor"] },
  "Closing hand on puck": { rule: 67, outcomes: ["minor"] },
  "Goaltender interference": { rule: 69, outcomes: ["minor"] },
  "Too many men": { rule: 74, outcomes: ["minor"] },
  "Unsportsmanlike conduct": { rule: 75, outcomes: ["minor", "misconduct", "game"] },
} satisfies Record<string, Entry>;
type Foul = keyof typeof calls;
type FightRuling = {
  instigator?: number;
  aggressor?: number;
  thirdMan?: number;
  continuing?: number;
  secondary?: [number, number];
};
export const isEjected = (g: Game, i: number) => g.ejected.includes(i);
const active = (g: Game, i: number) =>
  i >= 0 &&
  i % 20 < 18 &&
  g.active[side(i)].includes(i) &&
  !isEjected(g, i) &&
  !g.penalties.some((p) => p.i === i);
const prior = (g: Game, i: number, test: (t: string) => boolean) =>
  g.events.reduce((n, e) => n + Number(e.kind === "penalty" && e.player === i && test(e.text)), 0);
const thirdMajor = (g: Game, i: number) => prior(g, i, (t) => t.endsWith(" · 5 min")) >= 2;
const late = (g: Game) => g.period > 3 || (g.period === 3 && g.clock <= 300);
const endSpot = (g: Game, s: Side) => ({ x: -dir(g, s) * 69, y: g.puck.y < 0 ? -22 : 22 });
function localSpot(g: Game) {
  const x = g.puck.x;
  return { x: Math.sign(x || 1) * (Math.abs(x) > 25 ? 69 : 20), y: g.puck.y < 0 ? -22 : 22 };
}
function eject(g: Game, i: number, why: string) {
  if (isEjected(g, i)) return;
  g.ejected.push(i);
  g.stats[i].pim += 10;
  emit(g, "penalty", name(g, i) + " · Game misconduct · " + why + " · 10 min", i);
}
function conduct(g: Game, i: number, why: string) {
  if (prior(g, i, (t) => t.includes(" · Misconduct · "))) eject(g, i, "Second misconduct");
  else assess(g, i, "Misconduct", "Misconduct · " + why, true);
}
function majors(g: Game, i: number, j: number, ruling: FightRuling, secondary = false) {
  for (const k of [i, j]) {
    const instigator = k === ruling.instigator;
    const repeat = instigator && prior(g, k, (t) => t.includes(" · Instigating · ")) > 0;
    const third = thirdMajor(g, k);
    if (instigator) assess(g, k, "Minor", "Instigating");
    assess(g, k, "Major", "Fighting", true);
    if (instigator && !repeat && !late(g)) conduct(g, k, "Instigating a fight");
    if (k === ruling.aggressor) eject(g, k, "Aggressor");
    else if (secondary) eject(g, k, "Secondary fight");
    else if (repeat) eject(g, k, "Second instigator");
    else if (instigator && late(g)) eject(g, k, "Late instigator");
    else if (third) eject(g, k, "Third major");
    else if (k === ruling.continuing) conduct(g, k, "Continuing after the whistle");
  }
}
// Shared by live play and deterministic rule scenarios. Only two willing combatants
// earn offsetting majors. Additional misconduct never costs a second skater.
export function adjudicateFight(g: Game, a: number, b: number, ruling: FightRuling = {}) {
  if (g.phase !== "play" || g.delayed || side(a) === side(b) || !active(g, a) || !active(g, b))
    return false;
  const involved = [a, b];
  if (ruling.secondary) {
    const [c, d] = ruling.secondary;
    if (side(c) === side(d) || [c, d].some((i) => involved.includes(i) || !active(g, i)))
      return false;
    involved.push(c, d);
  }
  if (
    [ruling.instigator, ruling.aggressor, ruling.continuing].some(
      (i) => i !== undefined && i !== a && i !== b,
    )
  )
    return false;
  if (
    ruling.thirdMan !== undefined &&
    (!active(g, ruling.thirdMan) || involved.includes(ruling.thirdMan))
  )
    return false;
  const inst = ruling.instigator;
  g.fight = { a, b, until: g.tick + 20 };
  majors(g, a, b, ruling);
  if (ruling.secondary) majors(g, ...ruling.secondary, {}, true);
  if (ruling.thirdMan !== undefined) eject(g, ruling.thirdMan, "Third player in");
  const why =
    "Fighting · " +
    name(g, a) +
    " and " +
    name(g, b) +
    (inst === undefined ? "" : " · " + name(g, inst) + " instigated");
  whistle(g, why, inst === undefined ? localSpot(g) : endSpot(g, side(inst)));
  g.wait = 25;
  return true;
}
// Read recent physical play from the durable transcript so a resumed game has
// exactly the same escalation state. No rolls are conditional on the renderer.
function tension(g: Game, a: number, b: number) {
  let heat = 0;
  for (let j = g.events.length - 2; j >= 0 && g.tick - g.events[j].tick < 450; j--) {
    const e = g.events[j];
    if (e.kind === "hit") heat += e.player === b && e.other === a ? 2 : 0.12;
    if (e.kind === "penalty" && e.text.includes("Fighting")) heat += 0.45;
  }
  return Math.min(2.5, heat);
}
function temper(g: Game, i: number) {
  const p = info(g, i);
  return clamp(
    ((p.aggression * 1.35 + 100 - p.discipline) / 115) * (0.55 + 0.55 * g.players[i].energy),
    0.12,
    2.1,
  );
}
function nearestTeammate(g: Game, i: number) {
  const p = g.players[i];
  return g.active[side(i)]
    .filter((j) => j !== i && active(g, j) && dist(g.players[j], p) < 10)
    .sort((a, b) => dist(p, g.players[a]) - dist(p, g.players[b]))[0];
}
export function altercation(g: Game, checker: number, victim: number) {
  if (g.delayed || g.phase !== "play" || g.clock <= 0 || g.strength[0] !== g.strength[1])
    return false;
  const tA = temper(g, checker),
    tB = temper(g, victim);
  const a = g.players[checker],
    b = g.players[victim];
  const impact = Math.hypot(a.vx - b.vx, a.vy - b.vy);
  const intensity = 0.66 + Math.min(1, impact / 36) + tension(g, checker, victim) * 0.35;
  const context =
    (g.rules.playoff ? 0.52 : 1) *
    (Math.abs(g.score[0] - g.score[1]) >= 3 ? 1.5 : 1) *
    (late(g) ? 0.64 : 1);
  if (roll(g, "scrum", checker) >= 0.009 * tA * tB * context * intensity) return false;
  const challenge = roll(g, "challenge", checker) < tA / (tA + tB) ? checker : victim;
  const rival = challenge === checker ? victim : checker;
  const ruling: FightRuling = {};
  if (roll(g, "instigate", challenge) < 0.15 * temper(g, challenge)) ruling.instigator = challenge;
  if (roll(g, "aggressor", challenge) < 0.055 * temper(g, challenge)) ruling.aggressor = challenge;
  else if (roll(g, "persist", rival) < 0.035 * temper(g, rival)) ruling.continuing = rival;
  const extra = nearestTeammate(g, rival);
  if (extra !== undefined && roll(g, "intervene", extra) < 0.09 * temper(g, extra)) {
    const opponent = nearestTeammate(g, challenge);
    if (
      opponent !== undefined &&
      dist(g.players[extra], g.players[opponent]) < 6 &&
      roll(g, "second fight", extra) < 0.34
    )
      ruling.secondary = [extra, opponent];
    else ruling.thirdMan = extra;
  }
  return adjudicateFight(g, challenge, rival, ruling);
}
function coincidental(g: Game, a: number, b: number, reason: Foul, answer: Foul) {
  const offset = count(g, 0) + count(g, 1) > 0 || overtime(g);
  assess(g, a, "Minor", reason, offset);
  assess(g, b, "Minor", answer, offset);
  whistle(
    g,
    "Coincidental minors · " + reason + (reason === answer ? "" : " and " + answer),
    localSpot(g),
  );
}
// A queued ejection takes effect on the whistle. A scoring play can wash out
// a delayed minor, but cannot erase a major, a match, or discipline for abuse.
export function callInfraction(g: Game, offender: number, reason: Foul, sanction: Sanction) {
  if (g.phase !== "play" || g.delayed || !active(g, offender)) return false;
  const rule: Entry = calls[reason];
  if (!rule.outcomes.includes(sanction)) return false;
  const s = side(offender);
  const isMatch = sanction === "match";
  const major = isMatch || sanction === "major" || sanction === "majorGame";
  const second =
    sanction === "misconduct" && prior(g, offender, (t) => t.includes(" · Misconduct · ")) > 0;
  const dismissal =
    major && thirdMajor(g, offender)
      ? "Third major"
      : isMatch
        ? "Match penalty · " + reason
        : sanction === "majorGame" || sanction === "game"
          ? reason
          : second
            ? "Second misconduct"
            : undefined;
  const label = isMatch
    ? "Match penalty · " + reason
    : sanction === "misconduct"
      ? "Misconduct · " + reason
      : reason === "Too many men"
        ? "Bench minor · " + reason
        : reason;
  const kind: Penalty["kind"] = major
    ? "Major"
    : sanction === "double"
      ? "Double"
      : sanction === "misconduct"
        ? "Misconduct"
        : "Minor";
  if (dismissal && (sanction === "game" || second)) {
    eject(g, offender, dismissal);
    whistle(g, reason, endSpot(g, s));
    return true;
  }
  if (dismissal)
    g.pendingDiscipline = [
      {
        i: offender,
        kind: "Misconduct",
        offset: true,
        eject: true,
        reason: "Game misconduct · " + dismissal,
      },
    ];
  g.delayed = {
    i: offender,
    side: s,
    reason: label,
    kind,
    remaining: 0,
    queued: false,
    offset: false,
  };
  emit(g, "delayed", "Arm up · " + label + " against " + name(g, offender), offender);
  if (g.puck.owner < 0 || side(g.puck.owner) === s) whistle(g, label, endSpot(g, s));
  return true;
}
// A breakaway requires control, no remaining defender in the path, and a
// restraining foul from behind which removes the player's shooting opportunity.
function breakaway(g: Game, offender: number, victim: number) {
  const v = g.players[victim],
    q = g.players[offender],
    s = v.side,
    d = dir(g, s),
    def = side(offender);
  if (
    g.puck.owner !== victim ||
    v.x * d < 25 ||
    v.x * d >= 88 ||
    Math.abs(v.y) > 20 ||
    d * v.vx < 8 ||
    d * (v.x - q.x) <= 0
  )
    return false;
  if (
    g.active[def].some(
      (i) =>
        i % 20 < 18 && g.players[i].x * d > v.x * d && Math.abs(g.players[i].y) < Math.abs(v.y) + 8,
    )
  )
    return false;
  if (!g.active[def].some((i) => i % 20 >= 18)) {
    emit(g, "penaltyShot", "Breakaway foul · goal awarded against the empty net", victim, offender);
    g.stats[victim].shots++;
    g.shots[s]++;
    score(g, victim);
  } else startPenaltyShot(g, victim);
  return true;
}
function violentContact(g: Game, a: number, b: number): Foul {
  const p = g.players[b],
    c = g.players[a],
    r = roll(g, "body foul", a);
  const wall = Math.hypot(Math.max(0, Math.abs(p.x) - 72), Math.max(0, Math.abs(p.y) - 14.5)) > 22;
  if (wall && r < 0.58) {
    const behind = p.vx * (p.x - c.x) + p.vy * (p.y - c.y) > 0;
    return behind && r < 0.038 ? "Checking from behind" : "Boarding";
  }
  if (r < 0.2 && Math.hypot(c.vx, c.vy) > 14) return "Charging";
  if (r < 0.37) return "Cross-checking";
  if (r < 0.55) return "Elbowing";
  if (r < 0.72) return "Roughing";
  if (r < 0.85) return "Kneeing";
  if (r < 0.93) return "Illegal check to the head";
  if (r < 0.98) return "Clipping";
  return (["Spearing", "Butt-ending", "Slew-footing", "Head-butting", "Kicking"] as const)[
    Math.floor(roll(g, "intent", a) * 5)
  ];
}
function severity(g: Game, i: number, foul: Foul) {
  const { outcomes }: Entry = calls[foul],
    r = roll(g, "severity", i);
  if (r < 0.003 * temper(g, i) && outcomes.includes("match")) return "match";
  if (foul === "High sticking" && r < 0.29) return "double";
  if (
    outcomes.includes("majorGame") &&
    r < (outcomes[0] === "double" ? 0.45 : foul === "Hooking" ? 0.003 : 0.065) * temper(g, i)
  )
    return outcomes.includes("major") && roll(g, "injury", i) > 0.28 ? "major" : "majorGame";
  return outcomes[0];
}
export function infraction(g: Game, offender: number, victim: number) {
  if (g.delayed || !active(g, offender) || !active(g, victim)) return;
  const r = roll(g, 48, offender);
  if (r < 0.045) {
    coincidental(g, offender, victim, "Roughing", "Roughing");
    return;
  }
  const reason: Foul =
    r < 0.24
      ? "Hooking"
      : r < 0.49
        ? "Tripping"
        : r < 0.6
          ? "Holding"
          : r < 0.64
            ? "Holding the stick"
            : r < 0.75
              ? "Slashing"
              : r < 0.87
                ? "High sticking"
                : violentContact(g, offender, victim);
  const outcome = severity(g, offender, reason);
  if (outcome === "minor" && r < 0.64) {
    if (roll(g, "dive", victim) < 0.016) {
      coincidental(g, offender, victim, reason, "Embellishment");
      return;
    }
    if (breakaway(g, offender, victim)) return;
  }
  callInfraction(g, offender, reason, outcome);
}
export function awayFromPuck(g: Game, a: number, b: number) {
  if (g.delayed || g.puck.owner < 0 || g.players[a].side === g.players[b].side) return false;
  const q = g.players[a],
    p = g.players[b],
    r = Math.hypot(q.vx - p.vx, q.vy - p.vy);
  if (r < 10 || dist(g.puck, p) < 6 || roll(g, "screen", a * 40 + b) > 0.00055) return false;
  const impulse = (q.vx - p.vx) * (p.x - q.x) + (q.vy - p.vy) * (p.y - q.y);
  if (impulse < 0) return false;
  const foul =
    q.vx * (p.x - q.x) + q.vy * (p.y - q.y) > p.vx * (q.x - p.x) + p.vy * (q.y - p.y) ? a : b;
  return callInfraction(g, foul, "Interference", severity(g, foul, "Interference"));
}
export function creaseInterference(g: Game) {
  if (g.delayed || g.puck.owner < 0) return false;
  const attacking = side(g.puck.owner),
    defending = opp(attacking),
    d = dir(g, attacking);
  if (g.puck.x * d > 55) {
    const goalie = g.active[defending].find((i) => i % 20 >= 18);
    if (goalie !== undefined) {
      const keeper = g.players[goalie];
      for (const i of g.active[attacking]) {
        const p = g.players[i];
        if (
          i % 20 < 18 &&
          p.x * d > 79 &&
          Math.abs(p.y) < 7 &&
          dist(keeper, p) < 3.25 &&
          d * p.vx > 4 &&
          roll(g, "crease", i) < 0.018
        )
          return callInfraction(g, i, "Goaltender interference", "minor");
      }
    }
  }
  // A premature change can be caught before the outgoing skater is within
  // five feet. The server must be another skater actually on the ice.
  for (const s of sides)
    for (const i of g.active[s]) {
      const p = g.players[i];
      if (p.replacement === undefined || p.replacement % 20 >= 18 || p.y > -30) continue;
      const gap = Math.hypot(p.x - (s === 0 ? -18 : 18), p.y + 40);
      if (gap <= 5 || gap > 9 || roll(g, "early change", i) > 0.00029) continue;
      const server = g.active[s]
        .filter((k) => k !== i && k !== g.puck.owner && active(g, k))
        .sort((a, b) => g.players[a].energy - g.players[b].energy)[0];
      if (server !== undefined) return callInfraction(g, server, "Too many men", "minor");
    }
  return false;
}
