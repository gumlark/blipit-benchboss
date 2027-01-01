import { afterEach, expect, it, vi } from "vitest";
import { arena, three, crowd, files, list, openTab } from "../fixtures/arenaCache";
import { arenaFiles, inspectArena, saveArena } from "./arenaOffline";
import { readFileSync } from "node:fs";
const response = (path: string) =>
  new Response(
    path.endsWith(".js") ? "export const rink = 1" : new Uint8Array(readFileSync("public" + path)),
    {
      headers: {
        "content-type": path.endsWith(".js") ? "text/javascript" : "application/octet-stream",
        vary: "Origin",
      },
    },
  );

afterEach(() => vi.unstubAllGlobals());

it("requires local hashed bundles alongside the public people inventory", () => {
  const inventory = JSON.parse(readFileSync("public/arena-files.json", "utf8")) as string[];
  expect(() => arenaFiles(inventory)).toThrow();
  expect(() => arenaFiles([arena, ...inventory])).toThrow();
  expect(() => arenaFiles([three, ...inventory])).toThrow();
  expect(arenaFiles([...inventory, arena, three])).toEqual([arena, three, ...inventory].sort());
  for (const path of [arena, "//example.test/file.bin", "/people/../data.glb", "/assets/menu.js"])
    expect(() => arenaFiles([...files, path])).toThrow();
});

it("validates the complete people inventory and replaces damaged binary responses", async () => {
  const { data, site, network } = openTab(response);
  const inventory = JSON.parse(readFileSync("public/arena-files.json", "utf8")) as string[];
  site.paths = [arena, three, ...inventory];
  await saveArena();
  expect(await inspectArena()).toEqual({
    files: site.paths.length,
    cached: site.paths.length,
    ready: true,
  });
  const damaged = [crowd, "/people/fans/crowd.bin", files[3], files[4]];
  for (const path of damaged) data.set(path, new Response("Bad cache entry"));
  expect((await inspectArena()).cached).toBe(site.paths.length - damaged.length);
  network.mockClear();
  await saveArena();
  expect(network.mock.calls.map(([path]) => path)).toEqual([
    list + "?current=1",
    ...damaged.sort(),
  ]);
});
