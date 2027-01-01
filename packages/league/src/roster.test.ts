import { it, expect } from "vitest";
import { makeLeague, swap, fill, lock, signature, fingerprint, validate, makeTeam } from "./roster";
it("preserves every custom identity when filling or swapping", () => {
  const [team] = makeLeague();
  const before = team.players.filter((_, i) => i % 3);
  const full = fill({ ...team, players: before });
  expect(full.players).toEqual(expect.arrayContaining(before));
  expect(validate(full)).toEqual([]);
  expect(fill(full).players.map((p) => p.id)).toEqual(full.players.map((p) => p.id));
  const traded = swap(full, 0, 21);
  expect(traded.players[0].id).toBe(full.players[21].id);
  expect(validate(traded)).toEqual([]);
  expect(() => swap(full, 12, 18)).toThrow();
  expect(lock(swap(full, 18, 19), full).players[18].id).toBe(full.players[19].id);
});
it("locks ratings across renames and transfers while allowing uniform edits", () => {
  const team = lock(makeTeam("draft")),
    next = structuredClone(team);
  next.players[0].number = 98;
  expect(signature(next.players[0])).toBe(signature(team.players[0]));
  expect(fingerprint(next)).toBe(fingerprint(team));
  expect(lock(next, team).revision).not.toBe(team.revision);
  next.players[0].shot--;
  expect(() => lock(next, team)).toThrow(/locked/);
});
it("replaces a missing goalie and scratches without inheriting their locked ratings or history", () => {
  const [previous] = makeLeague("custom", 8);
  const kept = previous.players.slice(0, 19);
  const short = { ...previous, players: kept };
  const filled = fill(short);
  expect(filled.players.slice(0, 19)).toEqual(kept);
  expect(filled.players[19].position).toBe("G");
  expect(filled.playerSerial).toBe(4);
  const old = new Set(previous.players.map((p) => p.id));
  for (const p of filled.players.slice(19)) expect(old.has(p.id)).toBe(false);
  expect(fill(short)).toEqual(filled);
  expect(lock(filled, previous).players.every((p) => p.locked)).toBe(true);
  expect(previous.playerSerial).toBeUndefined();
  expect(short.players).toHaveLength(19);
});

it("does not recycle IDs after saving and reloading the same 20-player roster repeatedly", () => {
  let [team] = makeLeague("custom", 8);
  const dressed = team.players.slice(0, 20);
  const seen = new Set(team.players.map((p) => p.id));
  for (let i = 1; i <= 12; i++) {
    const cut = lock({ ...team, players: dressed }, team);
    const restored = JSON.parse(JSON.stringify(cut));
    team = lock(fill(restored), restored);
    expect(team.players.slice(0, 20)).toEqual(dressed);
    expect(team.playerSerial).toBe(i * 3);
    for (const p of team.players.slice(20)) {
      expect(seen.has(p.id)).toBe(false);
      seen.add(p.id);
    }
    expect(fill(team)).toEqual(team);
  }
});

it("preserves new-club seed identities and refuses unsafe replacement counters", () => {
  const club = makeTeam("draft");
  const generated = fill({ ...club, players: [] });
  expect(generated.players.map((p) => p.id)).toEqual(club.players.map((p) => p.id));
  expect(generated.playerSerial).toBeUndefined();
  const next = lock(club);
  for (const n of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    expect(() => fill({ ...next, playerSerial: n })).toThrow(/serial/);
  expect(() =>
    fill({ ...next, players: next.players.slice(0, 22), playerSerial: Number.MAX_SAFE_INTEGER }),
  ).toThrow(/serial/);
});

it("rejects ambiguous identity, rating, starter and lineup edits before lock", () => {
  const team = makeTeam("contract");
  const other = { ...team, id: "other", name: " " + team.name.toUpperCase() + " " };
  expect(validate(team, [other])).toContain("Choose a unique team name.");
  expect(validate(team, [team])).toEqual([]);
  expect(() => swap(team, 0, 999)).toThrow("Choose two players.");
  expect(() => swap(team, 12, 0)).toThrow();
  team.players[1].id = team.players[0].id;
  team.players[1].number = team.players[0].number;
  team.players[2].number = 100;
  team.players[3].shot = 0;
  team.starter = 17;
  const unit = Object.values(team.units)[0];
  unit[1] = unit[0];
  const errors = validate(team);
  expect(errors).toEqual(
    expect.arrayContaining([
      "Shirt numbers must be unique.",
      "A player cannot occupy two slots.",
      "Give each player a name and number from 0 to 99.",
      "Select a starting goalie.",
      expect.stringContaining("rating budget"),
      expect.stringContaining("distinct dressed skaters"),
    ]),
  );
  expect(() => lock(team)).toThrow("Shirt numbers must be unique.");
});
