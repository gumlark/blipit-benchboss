import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { networkAllows, verifyAudio } from "./offlineBroadcast";
declare const __ICE_AUDIO__: { path: string; bytes: number; digest: string }[];
it("only starts automatic downloads on allowed connections and respects data saver", () => {
  expect(networkAllows(false)).toBe(true);
  expect(networkAllows(true, { type: "wifi", saveData: true })).toBe(false);
  expect(networkAllows(true, { type: "cellular" })).toBe(false);
  expect(networkAllows(true, { type: "ethernet" })).toBe(true);
  expect(networkAllows(true, { type: "wifi" })).toBe(true);
  expect(networkAllows(false, { type: "none" })).toBe(false);
});
it("verifies each saved voice, crowd file and cue sheet against the actual release", async () => {
  const files = __ICE_AUDIO__;
  const manifest = JSON.parse(readFileSync("public/voices/manifest.json", "utf8"));
  for (const name of [...manifest.banks, "manifest.json", "bed_low.mp3", "bed_high.mp3"]) {
    expect(files.map((a) => a.path)).toContain("/voices/" + name);
  }
  for (const file of files) {
    const body = readFileSync("public" + file.path);
    const r = await verifyAudio(file, new Response(body));
    expect(r.headers.get("X-Ice-File")).toBe(file.digest);
    expect((await r.blob()).size).toBe(body.length);
  }
  const file = files[0];
  await expect(verifyAudio(file, new Response("retry", { status: 503 }))).rejects.toThrow(
    "unavailable",
  );
  await expect(verifyAudio(file, new Response("<html/>"))).rejects.toThrow("Incomplete");
  await expect(verifyAudio(file, new Response(new Uint8Array(file.bytes)))).rejects.toThrow(
    "Wrong",
  );
});
