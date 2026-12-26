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
