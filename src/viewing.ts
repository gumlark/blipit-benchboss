import { cameras, seatChoice } from "@blipit/scene3d/cameras";
import type { Prefs } from "./store";

type Picture = "tv" | "seat" | "eyes";
type Source = Picture | "radio";
type Voice = Prefs["audio"]["mode"];
export type Viewing = {
  picture: Picture;
  tv: string;
  seat: string;
  eyes: string;
  announcers: Partial<Record<Source, Voice>>;
};
const usual: Record<Source, Voice> = { tv: "TV", radio: "Radio", seat: "Off", eyes: "Off" };
const camerasOnly = cameras.filter(
  (camera) => !camera.startsWith("Seat ") && !camera.endsWith("goalie") && camera !== "Referee",
);
function isSeat(name: unknown): name is string {
  return typeof name === "string" && name.length < 64 && !!seatChoice(name);
}
function isEyes(name: unknown): name is string {
  return (
    typeof name === "string" &&
    (name === "Referee" ||
      name === "Home goalie" ||
      name === "Away goalie" ||
      /^[A-Z]{2,3} #\d{1,2} · [^\r\n]{1,128}$/u.test(name))
  );
}
function fields(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}
export function readViewing(raw: unknown): Viewing {
  const v = fields(raw);
  const voices = fields(v.announcers);
  const announcers: Viewing["announcers"] = {};
  for (const source of ["tv", "seat", "eyes", "radio"] as const) {
    const mode = voices[source];
    if (mode === "TV" || mode === "Off" || mode === "Radio") announcers[source] = mode;
  }
  return {
    picture: v.picture === "seat" || v.picture === "eyes" ? v.picture : "tv",
    seat: isSeat(v.seat) ? v.seat : "Seat · center",
    eyes: isEyes(v.eyes) ? v.eyes : "Home goalie",
    tv: typeof v.tv === "string" && camerasOnly.includes(v.tv) ? v.tv : "Director",
    announcers,
  };
}

/** Named cameras belong to the current lineup. A missing player must never point to a different skater. */
export function remembered(p: Prefs, picture: Picture, choices: readonly string[]) {
  const saved = p.viewing[picture];
  if (picture === "seat") return isSeat(saved) ? saved : "Seat · center";
  return choices.includes(saved) ? saved : picture === "eyes" ? "Home goalie" : "Director";
}

export function restoreCamera(p: Prefs, choices: readonly string[]) {
  return remembered(p, p.viewing.picture, choices);
}

// A replay from the stands or a participant always starts on TV. Keep the
// seat and the person's identity untouched so returning to live restores them.
export const replayView = (live: string) => (isSeat(live) || isEyes(live) ? "Director" : live);

function source(view: Prefs["view"], memory: Viewing): Source {
  return view === "Radio" ? "radio" : view === "3D" ? memory.picture : "tv";
}

function transition(p: Prefs, view: Prefs["view"], viewing: Viewing): Partial<Prefs> {
  const from = source(p.view, p.viewing);
  const to = source(view, viewing);
  if (from === to) return { view, viewing };
  const announcers = { ...viewing.announcers, [from]: p.audio.mode };
  // Carry the mixer across views, including intentional zero levels.
  return {
    view,
    viewing: { ...viewing, announcers },
    audio: { ...p.audio, mode: announcers[to] ?? usual[to] },
  };
}

export function switchView(p: Prefs, view: Prefs["view"]) {
  return transition(p, view, p.viewing);
}

export function switchCamera(p: Prefs, camera: string): Partial<Prefs> {
  const picture = isSeat(camera) ? "seat" : isEyes(camera) ? "eyes" : "tv";
  if (picture === "tv" && !camerasOnly.includes(camera)) return {};
  return transition(p, p.view, { ...p.viewing, picture, [picture]: camera });
}
