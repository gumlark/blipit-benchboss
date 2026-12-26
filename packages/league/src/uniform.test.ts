import { it, expect } from "vitest";
import { faceOptions, makeLeague, fill, matchUniforms } from "./index";
it("keeps original sweaters when readable and changes only the away color for clashes", () => {
  const t = makeLeague();
  expect(matchUniforms(t)[0]).toBe(t[0]);
  for (const home of ["#222222", "#ffffff", "#f3c4a8", "#543791"]) {
    const a = { ...t[0], away: home, home, primary: home, secondary: home },
      b = { ...t[1], home };
    const [away, host] = matchUniforms([a, b]);
    expect(away.away).not.toBe(home);
    expect(a.away).toBe(home);
    expect(away.players).toBe(a.players);
    expect(host).toBe(b);
  }
});
it("assigns the whole face catalog deterministically and preserves edited faces during fill", () => {
  const all = new Set<number>();
  for (const t of makeLeague("portraits", 16)) {
    const s = t.players.map((p) => p.face);
    expect(new Set(s).size).toBe(23);
    for (const face of s) all.add(face);
    const players = t.players.slice(0, 17);
    const more = fill({ ...t, players });
    expect(new Set(more.players.map((p) => p.face)).size).toBe(23);
    expect(more.players).toEqual(expect.arrayContaining(players));
  }
  expect(all.size).toBe(30);
  expect(new Set(faceOptions.map((v) => v.position)).size).toBe(30);
});
