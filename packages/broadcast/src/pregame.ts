import { frame, info, type Game } from "@blipit/engine";
import type { Player } from "@blipit/league";
import { indexFrom, type Cue } from "@blipit/sports-core/sound";
import { analysis, calls, publicAddress, surname } from "./lexicon";

export type PregameStep = "welcome" | "goalies" | "away" | "home" | "handoff" | "cancel";

/** At tick zero the actual starters live in the engine's preview, not game.active. */
export function pregameLineup(game: Game): [Player[], Player[]] {
  const teams: [Player[], Player[]] = [[], []];
  for (const p of frame(game).players) teams[p.side].push(info(game, p.i));
  return teams;
}

const lead = (parts: string[], fallback?: string[]): Cue => ({
  speaker: "play_by_play",
  parts,
  fallback,
  priority: 2,
  energy: "engaged",
});
const analyst = (text: string): Cue => ({
  speaker: "color",
  parts: [text],
  priority: 1,
  energy: "calm",
});

export function pregameCues(game: Game, step: PregameStep, changed = false, brief = false): Cue[] {
  if (game.tick !== 0 || game.period !== 1 || game.phase !== "faceoff" || step === "cancel")
    return [];
  const club = (side: number) => game.teams[side].name + ".";
  if (step === "welcome") {
    const greeting = calls.start[indexFrom(game.seed, calls.start.length)];
    if (brief) return [lead([greeting, club(0), club(1)], [greeting])];
    return [
      { speaker: "pa", parts: publicAddress.start, priority: 1 },
      lead([greeting, calls.away[0], club(0), calls.home[0], club(1)], [greeting]),
    ];
  }
  if (step === "handoff") {
    return brief ? [] : [analyst(analysis.start[indexFrom(game.seed, analysis.start.length)])];
  }
  const lineup = pregameLineup(game);
  if (step === "goalies") {
    const starters = lineup.flatMap((unit, side) => {
      const goalie = unit.find((p) => p.position === "G");
      return [side ? calls.home[0] : calls.away[1], goalie ? surname(goalie.name) : calls.pull[1]];
    });
    const cue = lead(changed ? [...calls.goalie, ...starters] : starters);
    return brief || changed ? [cue] : [cue, analyst(analysis.keeper[0])];
  }

  const side = step === "away" ? 0 : 1;
  const skaters = lineup[side].filter((p) => p.position !== "G");
  if (!skaters.length) return [];
  const names = skaters.map((p) => surname(p.name));
  const unit: string[] = [];
  if (brief || changed) unit.push(...names);
  else {
    for (const [i, player] of skaters.entries()) {
      if (player.position === "C") unit.push(calls.middle[0]);
      if (player.position === "LW") unit.push(calls.left[0]);
      if (player.position === "RW") unit.push(calls.right[0]);
      if (player.position === "D" && skaters[i - 1]?.position !== "D") unit.push(calls.defense[1]);
      unit.push(names[i]);
    }
  }
  const prefix = changed ? [calls.change[1]] : [];
  // With a custom club and no device voice, keep the named unit whenever
  // possible. Never announce a subset of the five as the entire lineup.
  return [
    lead(
      [...prefix, club(side), ...unit],
      [...prefix, ...(side ? calls.hosts : calls.visitors), ...unit],
    ),
  ];
}
