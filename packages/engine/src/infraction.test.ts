import { afterEach, expect, it, vi } from "vitest";
import { makeLeague } from "@blipit/league";
import { roll, start } from "./base";
import { infraction } from "./discipline";

vi.mock(import("./base"), async (original) => ({
  ...(await original()),
  roll: vi.fn<typeof roll>(),
}));
afterEach(() => {
  vi.mocked(roll).mockReset();
});

const [away, home] = makeLeague("discipline");
function ruling(
  foul: number,
  body: number,
  severity: number,
  wall = false,
  fromBehind = false,
  intent = 0,
) {
  const g = start(away, home, "rules");
  g.phase = "play";
  g.active = [
    [0, 1, 2, 12, 13, 18],
    [20, 21, 22, 32, 33, 38],
  ];
  g.puck.owner = 20;
  Object.assign(g.players[0], { x: 0, y: 0, vx: 18, vy: 0 });
  Object.assign(g.players[20], { x: wall ? 98 : 0, y: 0, vx: fromBehind ? 10 : 0, vy: 0 });
  const draws: Record<string, number> = { 48: foul, "body foul": body, severity, intent };
  vi.mocked(roll).mockImplementation((_, key) => draws[key] ?? 0.95);
  infraction(g, 0, 20);
  expect(g.delayed?.i).toBe(0);
  expect(g.penalties).toHaveLength(0);
  return g;
}
it.each([
  [0.1, "Hooking"],
  [0.3, "Tripping"],
  [0.53, "Holding"],
  [0.62, "Holding the stick"],
  [0.7, "Slashing"],
  [0.8, "High sticking"],
] as const)("classifies a %s restraining draw as %s", (draw, reason) => {
  expect(ruling(draw, 0, 0.95).delayed).toMatchObject({ reason, kind: "Minor" });
});
it.each([
  [0.1, "Charging"],
  [0.25, "Cross-checking"],
  [0.45, "Elbowing"],
  [0.6, "Roughing"],
  [0.8, "Kneeing"],
  [0.9, "Illegal check to the head"],
  [0.94, "Clipping"],
] as const)("distinguishes open-ice contact %s as %s", (draw, reason) => {
  expect(ruling(0.9, draw, 0.95).delayed).toMatchObject({ reason, kind: "Minor" });
});
it("uses impact direction at the wall and distinguishes a match penalty from a double minor", () => {
  expect(ruling(0.9, 0.02, 0.95, true).delayed?.reason).toBe("Boarding");
  expect(ruling(0.9, 0.02, 0.95, true, true).delayed).toMatchObject({
    reason: "Checking from behind",
    kind: "Major",
  });
  expect(ruling(0.8, 0, 0.1).delayed?.kind).toBe("Double");
  expect(ruling(0.8, 0, 0).delayed).toMatchObject({
    reason: "Match penalty · High sticking",
    kind: "Major",
  });
});
it.each(["Spearing", "Butt-ending", "Slew-footing", "Head-butting", "Kicking"])(
  "preserves the intentional contact reason for %s",
  (reason) => {
    const index = ["Spearing", "Butt-ending", "Slew-footing", "Head-butting", "Kicking"].indexOf(
      reason,
    );
    expect(ruling(0.9, 0.99, 0.95, false, false, (index + 0.5) / 5).delayed?.reason).toContain(
      reason,
    );
  },
);
