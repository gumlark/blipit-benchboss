import { info, type Frame, type Game, type GameEvent } from "@blipit/engine";

// A penalty determines permitted skaters, but replacing the goalie changes
// the number actually attacking. Replay the lineup from this frame only.
export function scoreContext(f: Frame, g: Game, final: boolean, tv = false) {
  if (f.attempts || f.approach?.kind === "shootout") {
    if (final) return "SO";
    const round = f.approach?.round ?? Math.min(...(f.attempts ?? [0, 0])) + 1;
    return round > 3 ? "Sudden death" : "Round " + round;
  }
  if (final) return "";
  if (f.approach?.kind === "penaltyShot") return tv ? "" : "Penalty shot";
  if (f.phase === "intermission") return "Break";
  const counts = [...(f.strength ?? g.strength)],
    empty: string[] = [];
  for (const side of [0, 1] as const) {
    const unit = f.players.filter((p) => p.side === side);
    if (unit.length >= 3 && !unit.some((p) => p.slot >= 18)) {
      counts[side] = unit.length;
      empty.push(g.teams[side].abbr);
    }
  }
  return counts.join(tv ? " ON " : " v ") + (empty.length ? " · " + empty.join("/") + " EN" : "");
}

export function eventLabel(g: Game, e: GameEvent) {
  if (e.kind !== "coach" || e.side < 0) return e.text;
  // Old saves store the ordered roster slots. Keep the deterministic event
  // history intact while displaying the corresponding names to the viewer.
  return e.text.replace(/\border (\d+(?:,\d+)*)/, (raw, ids: string) => {
    const slots = ids.split(",").map(Number);
    if (slots.some((n) => n < 0 || n >= 18)) return raw;
    return "Shootout order · " + slots.map((i) => info(g, 20 * e.side + i).name).join(", ");
  });
}
