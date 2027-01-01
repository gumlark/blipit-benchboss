import { describe, expect, it, vi } from "vitest";
import { Box3, Mesh, SkinnedMesh, Vector3 } from "three";
import { makeLeague } from "@blipit/league";
import { frame, start } from "@blipit/engine";
import { Faces } from "@blipit/sports-core/stage";
import { benchStaff } from "./benchStaff";

describe("The two benches", () => {
  it("fits six rigged officials behind the seats and uses the arena face cache", async () => {
    const clubs = makeLeague("coaches", 2);
    const cache = new Faces();
    const load = vi.spyOn(cache, "make").mockImplementation(async () => new Mesh());
    const refresh = vi.fn();
    const staff = benchStaff(clubs, cache, refresh);
    const f = frame(start(clubs[0], clubs[1], "sideline"));
    const original = JSON.stringify(f);
    staff.update(f);
    staff.group.updateMatrixWorld(true);
    expect(JSON.stringify(f)).toBe(original);
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(6));
    expect(new Set(load.mock.calls.map(([s]) => s)).size).toBe(6);
    expect(staff.group.children).toHaveLength(6);
    for (const [i, coach] of staff.group.children.entries()) {
      expect(coach.name).toContain(clubs[+(i >= 3)].abbr);
      const body = coach.children[0] as SkinnedMesh;
      expect(body).toBeInstanceOf(SkinnedMesh);
      expect(body.getObjectByName("Head fallback")?.visible).toBe(false);
      expect(body.skeleton.getBoneByName("hand_l")).toBeDefined();
      expect(body.geometry.getAttribute("position").count).toBeGreaterThan(1200);
      const reach = new Box3().setFromObject(body, true).getSize(new Vector3());
      expect(reach.y).toBeGreaterThan(5.1);
      expect(reach.y).toBeLessThan(6.55);
      expect(reach.x).toBeLessThan(3.9);
    }
    cache.dispose();
  });
  it("tracks either end through deterministic animation with a missing face pack", async () => {
    const clubs = makeLeague("coaches", 2);
    const cache = new Faces();
    vi.spyOn(cache, "make").mockRejectedValue(new Error("offline"));
    const staff = benchStaff(clubs, cache, () => {});
    const f = frame(start(clubs[0], clubs[1], "sightline"));
    const coach = staff.group.children[1],
      head = coach.getObjectByName("head")!;
    f.puck.x = -85;
    staff.update(f);
    const q = head.quaternion.clone();
    expect(head.rotation.y).toBeLessThan(0);
    f.puck.x = 85;
    staff.update(f);
    expect(head.rotation.y).toBeGreaterThan(0);
    f.puck.x = -85;
    staff.update(f);
    expect(head.quaternion.equals(q)).toBe(true);
    await Promise.resolve();
    expect(head.getObjectByName("Head fallback")?.visible).toBe(true);
    cache.dispose();
  });
});
