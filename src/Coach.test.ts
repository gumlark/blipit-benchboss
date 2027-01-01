import { expect, it, vi } from "vitest";
import { coach, type Coach, type Game } from "@blipit/engine";
import { answerDecision, applyAIRisk, gamePlan, planChange, promptPatch } from "./Coach";

vi.mock(
  "@blipit/engine",
  () => ({ coach: vi.fn<typeof coach>() }) satisfies Pick<typeof import("@blipit/engine"), "coach">,
);
const staff = (): Coach => ({
  strategy: "Balanced",
  forecheck: 2,
  pressure: 50,
  breakout: "Carry",
  special: "Umbrella",
  line: -1,
  pair: -1,
  match: false,
  goalie: 18,
  pull: false,
  timeout: false,
  order: [0, 1, 2, 3, 4],
  risk: 50,
});
function fresh(managed: number): Game {
  const context = {
    managed,
    coaches: [staff(), staff()],
    prompt: "",
    tick: 4,
    phase: "play",
  } satisfies Pick<Game, "managed" | "coaches" | "prompt" | "tick" | "phase">;
  const players = [51, 82, 67, 24, 91].map(
    (shot) => ({ shot }) satisfies Pick<Game["teams"][number]["players"][number], "shot">,
  );
  const teams = [{ players }, { players }] as Game["teams"];
  return { ...context, teams } as Game;
}
it("delegates only current decisions and delegates risk only to the unmanaged bench", () => {
  const g = fresh(0);
  g.prompt = "Opening strategy";
  const send = vi.mocked(coach).mockReturnValue(true);
  expect(answerDecision(g, 0, g.prompt, g.tick - 1, true)).toBe(false);
  expect(send).not.toHaveBeenCalled();
  expect(answerDecision(g, 0, g.prompt, g.tick, true)).toBe(true);
  expect(send).toHaveBeenCalledWith(g, 0, { forecheck: 3, pressure: 75 });
  applyAIRisk(g, 85);
  expect(send).toHaveBeenLastCalledWith(g, 1, { risk: 85 });
  expect(send).toHaveBeenCalledTimes(2);
});
it("clears a press when returning to ordinary attack", () => {
  const press = { ...staff(), ...planChange(staff(), "Press") };
  expect(gamePlan(press)).toBe("Press");
  expect(planChange(press, "Attack")).toEqual({
    strategy: "Attack",
    forecheck: 2,
    pressure: 65,
    breakout: "Carry",
  });
});
it("proposes the best shot first without reordering a saved shootout unit", () => {
  const g = fresh(0);
  g.prompt = "Shootout order";
  const unit = [...g.coaches[0].order];
  const proposed = promptPatch(g, 0).order!;
  const rating = (slot: number) => g.teams[0].players[slot].shot;
  expect(proposed).toEqual([...unit].sort((a, b) => rating(b) - rating(a)));
  expect(g.coaches[0].order).toEqual(unit);
});
