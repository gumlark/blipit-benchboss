import {expect,it} from "vitest";
import {makeLeague} from "@blipit/league";
import {start,coach,step} from "./index";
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
