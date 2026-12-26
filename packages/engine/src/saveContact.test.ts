import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { frame, start, step } from "./index";

it("presents save impact even if the same tick ends at a whistle, and expires stale contacts", () => {
  const [a, b] = makeLeague();
  const g = start(a, b, "winter0");
  const kinds = new Set<string>();
  let freezes = 0;
  for (let i = 0; i < 2800; i++) {
    step(g);
    if (!g.saveContact) continue;
    const c = g.saveContact;
    if (g.tick - c.tick === 5) expect(frame(g).saveContact).toBeUndefined();
    if (c.tick !== g.tick) continue;
    expect(g.players[c.goalie].action).toBe("save");
    expect(Math.abs(c.x)).toBeLessThan(89);
    expect(c.z).toBeGreaterThanOrEqual(0);
    expect(c.z).toBeLessThanOrEqual(4.5);
    const rendered = frame(g);
    expect(rendered.saveContact).toEqual(c);
    expect(rendered.saveContact).not.toBe(c);
    if (c.response === "freeze" && rendered.event === "whistle" && c.z > 0) freezes++;
    kinds.add(c.response);
    const copy = structuredClone(g);
    step(copy);
    expect(frame(copy).saveContact?.tick).toBeGreaterThanOrEqual(c.tick);
  }
  expect(freezes).toBeGreaterThan(0);
  expect(kinds.has("rebound")).toBe(true);
});
