import { expect, it } from "vitest";
import { playerFile, readPlayerFile } from "./playerFile";
import type { Player } from "@blipit/league";
const p: Player = {
  name: "Lou North",
  id: "old",
  position: "G",
  number: 0,
  hand: "R",
  skin: "#eabb88",
  hair: "#112233",
  height: 68,
  build: 3,
  face: 2,
  visor: false,
  tape: "#ffffff",
  pads: "#776655",
  locked: true,
  aggression: 0,
  creativity: 100,
  skating: 80,
  passing: 80,
  awareness: 80,
  reflexes: 80,
  shot: 96,
  defense: 70,
  stamina: 95,
  discipline: 60,
};
it("imports only editable fields and never reuses career identity", () => {
  const file = JSON.parse(playerFile(p));
  expect(file.player).not.toHaveProperty("id");
  Object.assign(file.player, { locked: true, id: "old", history: 42 });
  expect(readPlayerFile(JSON.stringify(file), "fresh")).toEqual({
    ...p,
    id: "fresh",
    locked: false,
  });
});
it.each([
  { reflexes: 81 },
  { position: "C" },
  { height: 82.1 },
  { number: 100 },
  { hand: "both" },
  { name: " " },
  { face: 30 },
  { pads: "red" },
  { skating: 0 },
  { creativity: 101 },
  { muscle: null },
])("rejects invalid data %j", (patch) => {
  const file = JSON.parse(playerFile(p));
  Object.assign(file.player, patch);
  expect(() => readPlayerFile(JSON.stringify(file), "fresh")).toThrow();
});
