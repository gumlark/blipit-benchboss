import { it, expect } from "vitest";
import { makeTeam, lock, signature, faceOptions } from "@blipit/league";
import { plan, token, differs, copyPart, remix } from "./appearance";

const generated = makeTeam("wardrobe");
const players = generated.players;

it("leaves saved players and previously picked parts alone unless explicitly included", () => {
  const guards = [token(players[0].id, "Face"), players[1].id];
  const choices = plan(players, guards, "Forwards", ["Face", "Gear"], false);
  expect(choices).toHaveLength(11);
  expect(choices[0]).toEqual({ id: players[0].id, parts: ["Gear"] });
  expect(choices[1]).toEqual({ id: players[2].id, parts: ["Face", "Gear"] });
  expect(plan(players, guards, "Forwards", ["Face", "Gear"], true)).toHaveLength(12);
  const locked = lock(generated);
  expect(plan(locked.players, [], "Everyone", ["Face"], false)).toEqual([]);
  expect(plan(locked.players, [], "Everyone", ["Face"], true)).toHaveLength(23);
});
it("distributes new faces among the least used while preserving the original roster", () => {
  const identical = players.map((p) => ({ ...p, face: 0 }));
  const targets = plan(identical, [], "Everyone", ["Face"], false);
  const result = remix(identical, targets, undefined, () => 0);
  expect(new Set(result.map((p) => p.face)).size).toBe(23);
  expect(result.every((p) => p.face > 0 && p.face < faceOptions.length)).toBe(true);
  expect(identical.every((p) => p.face === 0)).toBe(true);
  expect(identical.map(signature)).toEqual(result.map(signature));
  expect(identical.map((p) => p.id)).toEqual(result.map((p) => p.id));
});
it("transfers matching equipment without copying an inappropriate visor, pads or ratings", () => {
  const skater = {
    ...players[0],
    helmet: "#a77121",
    gloves: "#ff3344",
    stick: "#000000",
    skateLaces: "#aabdee",
    tape: "#aaaaaa",
    visor: true,
  };
  const goalie = { ...players[18], pads: "#eebb00", visor: false };
  const edited = copyPart(goalie, skater, "Gear");
  expect(edited).toMatchObject({
    pads: goalie.pads,
    visor: false,
    helmet: skater.helmet,
    gloves: skater.gloves,
    tape: skater.tape,
  });
  expect(signature(edited)).toBe(signature(goalie));
  const other = copyPart(skater, goalie, "Gear");
  expect(other.pads).toBeUndefined();
  expect(other.visor).toBe(true);
  expect(other.gloves).toBeUndefined();
  expect(differs(skater, other, "Face")).toBe(false);
  const squad = players.map((p, i) => (i === 0 ? skater : i === 18 ? goalie : p));
  const targets = plan(squad, [], "Goalies", ["Gear"], false, skater);
  const copied = remix(squad, targets, skater);
  expect(copied[18]).toEqual(edited);
  expect(plan(copied, [], "Goalies", ["Gear"], false, skater)).toHaveLength(0);
});
it("targets scratched players without changing dressed units, body or skills", () => {
  const targets = plan(players, [], "Scratches", ["Gear"], false);
  const changed = remix(players, targets, undefined, () => 0.32);
  expect(changed.slice(0, 20)).toEqual(players.slice(0, 20));
  expect(targets).toHaveLength(3);
  for (let i = 20; i < 23; i++) {
    expect(differs(changed[i], players[i], "Body")).toBe(false);
    expect(differs(changed[i], players[i], "Gear")).toBe(true);
    expect(signature(changed[i])).toBe(signature(players[i]));
  }
});
it("generates legal body sizes for both goalies and restores the original by part", () => {
  const targets = plan(players, [], "Goalies", ["Body"], false);
  const next = remix(players, targets, undefined, () => 0.999);
  expect(next[18]).toMatchObject({ height: 80, muscle: 5 });
  expect(next[19].muscle).toBe(5);
  expect(next[17]).toEqual(players[17]);
  expect(copyPart(next[18], players[18], "Body")).toEqual(players[18]);
  expect(lock({ ...generated, players: next }).players).toHaveLength(23);
});
