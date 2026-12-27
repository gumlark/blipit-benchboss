import { describe, expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { start, coach, assess, dist, roll, step, runPenalties } from "./index";
import { lineUp, drop, decide, skate, units } from "./brains";
import { play } from "./play";

const [a, b] = makeLeague();
function situation() {
  const g = start(a, b, "read-the-ice");
  lineUp(g);
  drop(g);
  const read = (i: number, chaser = -1) => {
    const player = g.players[i];
    const mates = g.active[player.side].map((j) => g.players[j]);
    const foes = g.active[1 - player.side].map((j) => g.players[j]);
    decide(g, player, mates, foes, chaser);
    return player;
  };
  return { g, read };
}

describe("individual decisions", () => {
  it.each(["pass", "hit"] as const)(
    "varies the %s decision given the same 5,000 opportunities",
    (event) => {
      const [away, home] = makeLeague("bounded", 2, "Mix", 80);
      const read = (rating: number) => {
        const base = start(away, home, "decision-read");
        lineUp(base);
        drop(base);
        Object.assign(base.teams[0].players[0], {
          aggression: event === "hit" ? rating : 65,
          creativity: event === "pass" ? rating : 65,
          defense: 65,
          discipline: 95,
          passing: 65,
          awareness: 65,
          skating: 65,
        });
        // Keep the other players spread away from the decision. The carrier
        // sees an open teammate. The checker is just outside body contact.
        for (const i of base.active.flat()) {
          const p = base.players[i];
          if (p.slot < 18)
            Object.assign(p, {
              x: p.side ? 45 : -48,
              y: ((p.slot % 10) - 2) * 9 + (p.slot >= 10 ? 18 : 0),
            });
          Object.assign(p, { vx: 0, vy: 0, energy: 1, confidence: 0.5 });
        }
        Object.assign(base.players[0], { x: -10, y: 0 });
        Object.assign(base.players[1], { x: 12, y: 10 });
        Object.assign(base.players[20], { x: event === "hit" ? -6.75 : 40, y: 0 });
        base.puck.owner = base.last = event === "hit" ? 20 : 0;
        base.touches = [base.last];
        base.held = 5;
        Object.assign(base.puck, { x: base.players[base.last].x, y: 0 });
        let count = 0;
        for (let tick = 100; tick < 5100; tick++) {
          const g: typeof base = {
            ...base,
            tick,
            puck: { ...base.puck },
            events: [],
            players: base.players.map((p) => ({ ...p })),
            stats: base.stats.map((s) => ({ ...s })),
            active: structuredClone(base.active),
            penalties: [],
            ejected: [],
            pendingDiscipline: [],
            strength: [...base.strength],
            chances: [...base.chances],
          };
          play(g);
          if (g.events.some((e) => e.player === 0 && e.kind === event)) count++;
        }
        return count;
      };
      const low = read(38),
        high = read(95);
      expect(low).toBeGreaterThan(0);
      expect(high).toBeGreaterThan(low);
      expect(high).toBeLessThan(5000);
    },
  );
  it.each([0, 1] as const)(
    "reads the same gap before either club glides on a mirrored rush (%i)",
    (s) => {
      const { g } = situation();
      const d = s === 0 ? 1 : -1;
      const carrier = g.players[s * 20];
      Object.assign(carrier, { x: 41 * d, y: 2, vx: 20 * d, next: g.tick });
      Object.assign(g.puck, { x: 41 * d, y: 2, vx: 20 * d, owner: carrier.i });
      g.held = 4;
      for (const i of g.active[1 - s])
        if (i % 20 < 18)
          Object.assign(g.players[i], {
            x: 32 * d,
            y: 4,
            vx: 20 * d,
            target: { x: 64 * d, y: 4 },
            next: g.tick + 3,
          });
      skate(g);
      expect(["deke", "breakaway"]).toContain(carrier.intent);
      expect(g.players[(1 - s) * 20].x * d).toBeGreaterThan(33);
    },
  );
  it("retreats early on a rush, then recovers inside when beaten", () => {
    const { g, read } = situation();
    const back = g.players[12];
    Object.assign(g.puck, { owner: 20, x: 1, y: 5, vx: -20 });
    Object.assign(back, { x: -13, y: 1 });
    expect(read(12, 12).intent).toBe("hold gap");
    expect(back.target.x).toBeLessThan(-24);
    Object.assign(back, { x: 5, y: 3 });
    expect(read(12).intent).toBe("recover inside");
    expect(Math.abs(back.target.y)).toBeLessThan(7);
    expect(back.target.x).toBeLessThan(-24);
    Object.assign(g.puck, { x: 3 });
    expect(read(12, 12).intent).toBe("pressure");
  });

  it("can carry a clean breakaway but abandons the deke when a backchecker catches up", () => {
    const { g, read } = situation();
    const carrier = g.players[0];
    Object.assign(carrier, { x: 42, y: 4, vx: 20 });
    Object.assign(g.puck, { x: 43, y: 3, vx: 20, owner: 0 });
    for (const i of g.active[1]) if (i % 20 < 18) g.players[i].x = 30;
    g.held = 5;
    expect(["deke", "breakaway"]).toContain(read(0).intent);
    expect(carrier.target.x).toBe(83);
    carrier.intent = "deke";
    expect(read(0).intent).toBe("deke");
    const side = Math.sign(carrier.target.y);
    carrier.x = g.puck.x = 63;
    expect(read(0).intent).toBe("deke");
    expect(Math.sign(carrier.target.y)).toBe(-side);
    Object.assign(g.players[32], { x: 65, y: 4 });
    expect(read(0).intent).toBe("evade");
  });
  it("waits at the blue line then finds space on the open flank", () => {
    const { g, read } = situation();
    const wing = g.players[1];
    Object.assign(wing, { x: 15, y: -7 });
    Object.assign(g.puck, { owner: 0, x: 22, y: 1 });
    expect(read(1).intent).toBe("create space");
    expect(wing.target.x).toBeLessThan(25);
    expect(wing.target.y).toBeLessThan(-6);
    wing.x = 28;
    expect(read(1).intent).toBe("tag up");
    expect(read(0).intent).toBe("regroup");
    g.offside = 0;
    g.puck.owner = -1;
    g.puck.x = 34;
    expect(read(1, 1).intent).toBe("tag up");
    expect(wing.memory).toBe("create space");
  });
  it("weighs late risk, sends a defender down the wall and rotates the center to cover", () => {
    const { g, read } = situation();
    g.period = 3;
    g.clock = 90;
    Object.assign(g.puck, { x: 64, y: -14, owner: 1 });
    Object.assign(g.players[12], { x: 51, y: -17 });
    Object.assign(g.players[0], { x: 55, y: -4 });
    g.teams[0].players[12].aggression = 52;
    expect(read(12).intent).toBe("hold point");
    g.score = [1, 2];
    const back = read(12);
    expect(back.intent).toBe("pinch");
    expect(back.trace).toContain("late risk");
    const cover = read(0);
    expect(cover.intent).toBe("cover pinch");
    expect(cover.target.x).toBeLessThan(back.target.x);
    coach(g, 0, { strategy: "Protect" });
    expect(read(12).intent).toBe("hold point");
  });
  it("assigns the penalty kill to the two sides of the slot and a single challenger", () => {
    const { g, read } = situation();
    assess(g, 1, "Minor", "Trip");
    lineUp(g);
    Object.assign(g.puck, { owner: 21, x: -61, y: 3 });
    const unit = g.active[0].slice(0, 4);
    for (const i of unit) Object.assign(g.players[i], { x: -60, y: 6 });
    const decisions = unit.map((i) => read(i, unit[0]));
    expect(decisions.filter((p) => p.intent === "pressure")).toHaveLength(1);
    expect(decisions.filter((p) => p.intent === "protect slot")).toHaveLength(3);
    expect(decisions[2].target.y * decisions[3].target.y).toBeLessThan(0);
    expect(decisions[2].target.x).toBeLessThan(-65);
  });
  it("tracks through a screen without acquiring an unseen new trajectory and seals a post", () => {
    const { g, read } = situation();
    const goalie = g.players[18];
    Object.assign(g.puck, { owner: 20, x: -48, y: 0, vx: -82, vy: 18 });
    Object.assign(g.players[21], { x: -74, y: 0 });
    goalie.lastSeen = { x: -64, y: -11 };
    goalie.sight = { vx: -6, vy: -3, side: 1 };
    while (roll(g, 24, 18) < 0.85) g.tick++;
    expect(read(18).intent).toBe("track screen");
    expect(goalie.trace).toContain("last sighting");
    expect(goalie.sight.vy).toEqual(-3);
    expect(goalie.target.y).toBeLessThan(0);
    g.puck.x = -94;
    g.puck.y = 6;
    expect(read(18).intent).toBe("seal post");
    expect(goalie.target.y).toBeGreaterThan(0);
    expect(goalie.target.x).toBeLessThan(-87);
  });
  it("different reaction clocks and fatigue alter the next opportunity to read play", () => {
    const { g, read } = situation();
    g.players[1].reaction = 1;
    g.players[2].reaction = 3;
    g.players[2].energy = 0.25;
    g.puck.owner = 0;
    expect(read(1).next).toBeLessThan(read(2).next);
    g.players[4].energy = 0.4;
    skate(g);
    expect(g.players[4].intent).toBe("recover");
    expect(g.players[4].energy).toBeGreaterThan(0.4);
    expect(g.players[1].energy).toBeLessThan(1);
  });
});

describe("legal line changes", () => {
  it("sends a tired pair off one at a time through the gate while protecting the carrier", () => {
    const { g } = situation();
    g.tick = 230;
    g.puck.owner = 0;
    g.puck.x = -62;
    for (const i of [12, 13]) {
      g.players[i].energy = 0.25;
      g.players[i].shift = 220;
    }
    units(g, 0);
    expect(g.pair[0]).toBe(0);
    expect(g.players[12].replacement).toBeUndefined();
    g.puck.x = 55;
    units(g, 0);
    expect(g.pair[0]).toBe(1);
    const leaving = [12, 13].filter((i) => g.players[i].replacement !== undefined);
    expect(leaving).toHaveLength(1);
    const p = g.players[leaving[0]],
      j = p.replacement!;
    expect(g.players[j].intent).toBe("prepare");
    expect(g.active[0]).not.toContain(j);
    expect(g.players[0].replacement).toBeUndefined();
    expect(p.target).toEqual({ x: -18, y: -40 });
    Object.assign(p, p.target);
    units(g, 0);
    expect(g.active[0]).toContain(j);
    expect(g.active[0]).not.toContain(p.i);
    expect(dist(g.players[j], p)).toBeLessThan(5);
    expect(g.stats[j].shifts).toBe(1);
  });
  it("keeps a requested change queued through both faceoff positions after icing", () => {
    const { g } = situation();
    const old = g.active[0].slice();
    g.tick = 330;
    g.icing = 0;
    g.phase = "faceoff";
    coach(g, 0, { line: 2, pair: 2 });
    lineUp(g);
    lineUp(g);
    expect(g.active[0]).toEqual(old);
    drop(g);
    expect(g.icing).toBe(-1);
    g.puck.owner = 0;
    g.puck.x = 66;
    units(g, 0);
    expect(g.line[0]).toBe(2);
  });
  it("sends the goalie to the gate before adding an extra attacker", () => {
    const { g } = situation();
    coach(g, 0, { pull: true });
    units(g, 0);
    const goalie = g.players[18],
      entrant = goalie.replacement!;
    expect(entrant).toBeLessThan(18);
    expect(g.active[0]).toContain(18);
    expect(g.active[0]).not.toContain(entrant);
    Object.assign(goalie, goalie.target);
    units(g, 0);
    expect(g.active[0]).toContain(entrant);
    expect(g.active[0]).not.toContain(18);
    coach(g, 0, { pull: false });
    units(g, 0);
    const leaving = g.players[entrant];
    expect(leaving.replacement).toBe(18);
    Object.assign(leaving, leaving.target);
    units(g, 0);
    expect(g.active[0]).toContain(18);
    expect(g.players[18].y).toBe(-40);
  });
  it("returns a skater through the penalty box without swapping either entire unit", () => {
    const { g } = situation();
    assess(g, 1, "Minor", "Trip");
    lineUp(g);
    drop(g);
    const before = g.active[0].slice();
    g.penalties[0].remaining = 0.2;
    runPenalties(g);
    units(g, 0);
    expect(g.active[0]).toEqual([...before, 1]);
    expect(g.players[1].y).toBe(40);
  });
  it("does not churn special units across a fatigue threshold or abandon a puck carrier", () => {
    const { g } = situation();
    assess(g, 20, "Double", "High stick");
    lineUp(g);
    drop(g);
    const initial = g.stats.reduce((n, p) => n + p.shifts, 0);
    for (let i = 0; i < 60; i++) {
      g.players[0].energy = i % 2 === 0 ? 0.31 : 0.33;
      units(g, 0);
      units(g, 1);
    }
    expect(g.stats.reduce((n, p) => n + p.shifts, 0)).toBe(initial);
    let invalid = 0;
    for (let i = 0; i < 1150; i++) {
      step(g);
      if (g.phase !== "play") continue;
      for (const s of [0, 1] as const) {
        const players = g.active[s];
        if (
          new Set(players).size !== g.strength[s] + 1 ||
          players.some((i) => g.penalties.some((p) => p.i === i))
        )
          invalid++;
      }
      if (g.puck.owner >= 0 && !g.active[g.players[g.puck.owner].side].includes(g.puck.owner))
        invalid++;
    }
    expect(invalid).toBe(0);
  });
});

describe("long-shift relief", () => {
  it("commits one overdue change with cover, then recalls the skater against a dangerous entry", () => {
    const { g } = situation();
    g.line[0] = 1;
    Object.assign(g.puck, { x: -6, owner: 20 });
    for (const i of [0, 1])
      Object.assign(g.players[i], { x: 5, y: 3, shift: 600, replacement: i + 3 });
    for (const i of [12, 13]) g.players[i].x = -22;
    units(g, 0);
    expect(g.players[0].replacement).toBe(3);
    expect(g.players[1].replacement).toBeUndefined();
    g.puck.x = -30;
    for (const i of [12, 13]) g.players[i].x = -51;
    units(g, 0);
    expect(g.players[0].replacement).toBeUndefined();
    g.players[0].replacement = 3;
    Object.assign(g.puck, { owner: -1 });
    g.last = 1;
    g.intended = 12;
    g.flight = "pass";
    units(g, 0);
    expect(g.players[0].replacement).toBe(3);
    g.intended = 0;
    units(g, 0);
    expect(g.players[0].replacement).toBeUndefined();
  });
  it("sends a fresh penalty-killing group at the first draw if a named defender is overdue", () => {
    const { g } = situation();
    g.teams[0].units.pk = [3, 4, 12, 13];
    g.players[12].shift = 610;
    assess(g, 1, "Minor", "Tripping");
    lineUp(g);
    expect(g.active[0]).not.toContain(12);
    expect(g.active[0]).not.toContain(1);
    expect(g.active[0]).toHaveLength(5);
    expect(g.alternate?.[0]).toBe(true);
  });
  it.each([
    [93, 1, 15],
    [481, 0, 15],
    [881, 1, 23],
  ])("relieves the former four-minute shift in clubs-%i, flip %i, slot %i", (pair, flip, slot) => {
    const teams = makeLeague("clubs-" + pair, 2, "Mix", 80);
    const g = start(teams[flip], teams[1 - flip], "realism-" + pair);
    let longest = 0;
    while (g.phase !== "final" && g.tick < 26000) {
      step(g);
      longest = Math.max(longest, g.players[slot].shift);
    }
    expect(g.phase).toBe("final");
    expect(longest).toBeGreaterThan(0);
    expect(longest / 5).toBeLessThan(180);
  });
  it("finishes an overdue OT relief call through the gate with the coach's line and pair", () => {
    const { g } = situation();
    g.period = 4;
    g.strength = [3, 3];
    g.active[0] = [0, 1, 12, 18];
    g.alternate = [true, false];
    g.tick = 520;
    g.line[0] = 2;
    g.pair[0] = 1;
    coach(g, 0, { line: 2, pair: 1 });
    for (const i of [0, 1, 12]) g.players[i].shift = 510;
    Object.assign(g.puck, { owner: 0, x: -14 });
    g.intended = 1;
    units(g, 0);
    expect(g.alternate[0]).toBe(true);
    expect(g.line[0]).toBe(2);
    expect(g.pair[0]).toBe(1);
    expect(g.players[0].replacement).toBeUndefined();
    expect(g.players[1].replacement).toBeUndefined();
    expect(g.players[12].replacement).toBe(14);
    expect(g.active[0]).toEqual([0, 1, 12, 18]);
    Object.assign(g.players[12], { x: -18, y: -40 });
    units(g, 0);
    expect(g.active[0]).toEqual([0, 1, 14, 18]);
    expect(g.stats[14].shifts).toBe(1);
  });
  it("protects icing and explicit even-strength choices despite a long shift", () => {
    const { g } = situation();
    const old = g.active[0].slice();
    for (const i of old) g.players[i].shift = 610;
    g.tick = 612;
    coach(g, 0, { line: 0, pair: 0 });
    units(g, 0, true);
    expect(g.active[0]).toEqual(old);
    coach(g, 0, { line: 3, pair: 2 });
    g.icing = 0;
    units(g, 0, true);
    expect(g.active[0]).toEqual(old);
    expect(g.line[0]).toBe(0);
    expect(g.pair[0]).toBe(0);
  });
  it("relieves all three original overtime skaters in clubs-959 before 150 seconds", () => {
    const [away, home] = makeLeague("clubs-959", 2, "Mix", 80);
    // With continuous flight on misses the old 43 s setup changes lines early.
    // With cage rebounds, 62-second periods and an attacking home team
    // keep the trio under pressure for a long three-on-three shift.
    const g = start(away, home, "realism-959", { periodSeconds: 62 });
    coach(g, 1, { strategy: "Attack" });
    let peak = 0;
    const reachedBench = new Set<number>();
    while (g.phase !== "final" && g.tick < 22000) {
      step(g);
      if (g.period !== 4 || g.phase !== "play") continue;
      for (const i of [0, 1, 12]) {
        peak = Math.max(peak, g.players[i].shift);
        if (!g.active[0].includes(i)) reachedBench.add(i);
      }
    }
    expect(g.phase).toBe("final");
    expect(peak).toBeGreaterThan(450);
    expect(peak).toBeLessThan(750);
    expect(reachedBench).toEqual(new Set([0, 1, 12]));
  });
});
