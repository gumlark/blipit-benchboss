import { it, expect } from "vitest";
import { networkAllows, verifyAudio } from "./offlineBroadcast";
it("only starts automatic downloads on allowed connections and respects data saver", () => {
  expect(networkAllows(false)).toBe(true);
  expect(networkAllows(true, { type: "wifi", saveData: true })).toBe(false);
  expect(networkAllows(true, { type: "cellular" })).toBe(false);
  expect(networkAllows(true, { type: "ethernet" })).toBe(true);
  expect(networkAllows(true, { type: "wifi" })).toBe(true);
  expect(networkAllows(false, { type: "none" })).toBe(false);
});

it("checks response status, payload size, digest and playback type before caching", async () => {
  const file = {
    path: "/clip.mp3",
    bytes: 3,
    digest: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
  };
  for (const [path, mime] of [
    ["/pack.json", "application/json"],
    ["/clip.mp3", "audio/mpeg"],
  ]) {
    const verified = await verifyAudio({ ...file, path }, new Response("abc"));
    expect(verified.headers.get("Content-Type")).toBe(mime);
    expect(verified.headers.get("X-Ice-File")).toBe(file.digest);
  }
  await expect(verifyAudio(file, new Response("abc", { status: 503 }))).rejects.toThrow(
    "unavailable",
  );
  await expect(verifyAudio(file, new Response("ab"))).rejects.toThrow("Incomplete");
  await expect(verifyAudio(file, new Response("abd"))).rejects.toThrow("Wrong");
});
