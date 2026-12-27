import { expect, it, vi } from "vitest";
import { start, type GameEvent } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { createOrganist, createRinkOrgan } from "./organ";
import { book, duration, renderOrgan, rate } from "./organScore";

const [away, home] = makeLeague();
const fixture = (kind: GameEvent["kind"] = "whistle") => {
  const game = start(away, home, "cold-night");
  const event = {
    ...game.events[0],
    kind,
    tick: 1040,
    period: 3,
    clock: 45,
    side: 1,
    score: [2, 2],
  };
  game.tick = event.tick;
  game.clock = event.clock;
  game.wait = 8;
  game.events.push(event);
  return { game, event };
};

it("renders every tag at an unclipped level with a clean release and repeatable attack", () => {
  const ids = new Set<string>();
  for (const tune of Object.values(book).flat()) {
    expect(ids.has(tune.id)).toBe(false);
    ids.add(tune.id);
    const take = { tune, lead: "688654224", bright: false, transpose: 0, seed: "bench" };
    const samples = renderOrgan(take);
    expect(samples.length).toBe(Math.ceil(duration(tune) * rate));
    const peak = samples.reduce((p, x) => Math.max(p, Math.abs(x)), 0);
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThan(1);
    expect(samples[0]).toBe(0);
    expect(samples.at(-1)).toBeCloseTo(0);
    expect(
      samples.every((v, i) => Number.isFinite(v) && Math.abs(v - (samples[i - 1] ?? 0)) < 0.4),
    ).toBe(true);
  }
  const take = {
    tune: book.welcome[0],
    lead: "888868668",
    bright: true,
    transpose: 0,
    seed: "house",
  };
  const a = renderOrgan(take);
  const b = renderOrgan(take);
  expect(a.every((v, i) => v === b[i])).toBe(true);
});

it("uses actual manpower and home saves, skipping offsetting penalties, live whistles, fights and fresh periods", () => {
  const { event, game } = fixture();
  const play = () => createOrganist()(event, game, 0, 1)?.piece;
  expect(play()).toBe("rally");
  game.saveContact = { response: "freeze", x: 85, y: -1, z: 0.5, tick: event.tick, goalie: 38 };
  expect(play()).toBe("save");
  game.saveContact.goalie = 18;
  expect(play()).toBe("rally");
  game.penalties = [
    {
      i: 3,
      kind: "Minor",
      reason: "Tripping",
      side: 0,
      remaining: 120,
      queued: false,
      offset: false,
      assessedAt: event.tick,
    },
  ];
  game.strength = [4, 5];
  expect(play()).toBe("power");
  game.strength = [5, 4];
  expect(play()).toBe("kill");
  game.strength = [5, 5];
  expect(play()).toBeUndefined();
  game.penalties = [];
  game.fight = { a: 2, b: 32, until: game.tick + 20 };
  expect(play()).toBeUndefined();
  game.fight = undefined;
  game.phase = "play";
  expect(play()).toBeUndefined();
  game.phase = "faceoff";
  event.clock = game.rules.periodSeconds;
  expect(play()).toBeUndefined();
});

it("counts nearby chances since the last faceoff to rally the home section, never during live play", () => {
  const { event, game } = fixture();
  event.period = 1;
  const shot = { ...event, kind: "shot" as const };
  game.events.splice(1, 0, { ...shot, tick: event.tick - 57 }, { ...shot, tick: event.tick - 21 });
  const choose = createOrganist();
  for (const kind of [
    "delayed",
    "penalty",
    "shot",
    "post",
    "save",
    "carry",
    "faceoff",
    "pass",
    "change",
    "shootout",
    "penaltyShot",
  ] as const) {
    expect(choose({ ...event, kind }, game, 0, 1)).toBeUndefined();
  }
  expect(choose(event, game, 0, 1)?.piece).toBe("rally");
  game.events.splice(2, 0, { ...event, tick: event.tick - 30, kind: "faceoff" });
  expect(choose(event, game, 75, 1)?.piece).not.toBe("rally");
});

it("leaves whistle and horn room, omits unfittable phrases, and rotates notes then keys", () => {
  const { game, event } = fixture();
  const choose = createOrganist();
  expect(choose(event, game, 0, 2)).toBeUndefined();
  expect(choose(event, game, 0, 6)).toBeUndefined();
  const a = choose(event, game, 0, 1)!;
  expect(a.delay).toBeGreaterThan(0.46);
  expect(a.delay + duration(a.tune)).toBeLessThan(1.6);
  expect(choose(event, game, 26, 1)).toBeUndefined();
  const turns = [
    a,
    ...Array.from({ length: 5 }, (_, i) =>
      choose({ ...event, tick: event.tick + (i + 1) * 300 }, game, (i + 1) * 60, 1)!,
    ),
  ];
  expect(new Set(turns.slice(0, 3).map((t) => t.tune.id)).size).toBe(3);
  expect(new Set(turns.map((t) => t.tune.id + "|" + t.transpose)).size).toBe(6);
  const score = { ...event, kind: "goal" as const };
  game.wait = 20;
  expect(choose({ ...score, side: 0 }, game, 360, 1)).toBeUndefined();
  expect(choose(score, game, 360, 2)).toBeUndefined();
  const goal = choose(score, game, 360, 1)!;
  expect(goal.delay).toBeGreaterThan(2.6);
  expect(goal.delay + duration(goal.tune)).toBeLessThan(4);
  game.wait = 35;
  const rest = { ...event, kind: "intermission" as const };
  const full = choose(rest, game, 400, 1)!;
  const brief = choose(rest, game, 460, 2)!;
  expect(duration(full.tune)).toBeGreaterThan(4);
  expect(brief.delay + duration(brief.tune)).toBeLessThan(3.5);
});

it("fades a pending phrase on puck drop, disposes the ended graph and lowers the radio feed", () => {
  const { event, game } = fixture();
  const stop = vi.fn(),
    start = vi.fn(),
    disconnect = vi.fn(),
    fade = vi.fn();
  const source = { start, stop, connect: vi.fn().mockReturnThis(), onended: () => {} };
  const gain = { value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: fade };
  const ctx = {
    currentTime: 1,
    createGain: () => ({ gain, disconnect, connect: vi.fn() }),
    createBufferSource: () => source,
    createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  };
  const organ = createRinkOrgan(ctx as unknown as BaseAudioContext, {} as AudioNode);
  organ.play(event, game, 1, false);
  expect(start).toHaveBeenCalledWith(1.475);
  const tv = gain.value;
  ctx.currentTime = 1.1;
  organ.play({ ...event, kind: "faceoff" }, game, 1, false);
  expect(fade).toHaveBeenCalledWith(0, 1.135);
  expect(stop).toHaveBeenCalledOnce();
  source.onended();
  expect(disconnect).toHaveBeenCalledOnce();
  ctx.currentTime = 75;
  organ.play({ ...event, tick: 1400 }, game, 1, true);
  expect(gain.value).toBeLessThan(tv);
  organ.stop();
  organ.stop();
  expect(stop).toHaveBeenCalledTimes(2);
});
