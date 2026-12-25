import { describe, expect, it } from "vitest";
import { demoClubs, newClub, openingClubs, rosterProblem } from "./clubs";
import { dress } from "./roster";

describe("opening clubs", () => {
  it("starts a new install with the two demo clubs and nobody else", () => {
    const clubs = openingClubs(null);
    expect(clubs.map((club) => club.id)).toEqual(["demo-redhook", "demo-marrow"]);
    expect(clubs.every((club) => club.demo)).toBe(true);
    for (const club of clubs) {
      expect(rosterProblem(club.players)).toBeNull();
      const night = dress(club.players);
      expect(night.forwards).toHaveLength(12);
      expect(night.defense).toHaveLength(6);
      expect(night.goalies).toHaveLength(2);
    }
    const names = clubs.flatMap((club) => club.players.map((player) => `${player.first} ${player.last}`));
    expect(new Set(names).size).toBe(names.length);
  });

  it("keeps a saved list instead of putting the demos back", () => {
    const made = newClub({ city: "Quilt", nickname: "Quills", abbrev: "QUI" });
    expect(openingClubs([made]).map((club) => club.id)).toEqual([made.id]);
  });

  it("makes the same club from the same name", () => {
    const a = newClub({ city: "Quilt", nickname: "Quills", abbrev: "qui" });
    const b = newClub({ city: "Quilt", nickname: "Quills", abbrev: "QUI" });
    expect(b.players.map((player) => player.last)).toEqual(a.players.map((player) => player.last));
    expect(a.abbrev).toBe("QUI");
    expect(rosterProblem(a.players)).toBeNull();
  });
});
