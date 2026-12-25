import type { Side, TapeEvent } from "../../engine/src/types";

export type NameBook = {
  player: (id?: number) => { first: string; last: string } | undefined;
  team: (side?: Side) => string;
  abbrev: (side?: Side) => string;
};

export const slug = (last: string) =>
  last
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");

const words = (pen?: string) => (pen ? pen.replace(/-/g, " ") : "");

/** What Leo says, as text. Sal's asides are separate clips, not part of this line. */
export const callLine = (event: TapeEvent, book: NameBook): string => {
  const team = book.team(event.side);
  const who = book.player(event.pid);
  const name = who ? who.last : "";
  if (event.k === "period-start") {
    if (event.pt === "OT") return "Overtime.";
    if (event.p === 5 || event.pt === "SO") return "The shootout.";
    return event.p === 1 ? "The puck is dropped." : `Period ${event.p}.`;
  }
  if (event.k === "period-end") return "That's the end of the period.";
  if (event.k === "game-end") {
    const home = event.hs ?? 0;
    const away = event.as ?? 0;
    return `That's the game. ${away} to ${home}.`;
  }
  if (event.k === "goal") {
    const a1 = book.player(event.a1)?.last;
    const a2 = book.player(event.a2)?.last;
    const help = a1 ? `from ${a1}${a2 ? ` and ${a2}` : ""}` : "unassisted";
    const tag =
      event.pen === "power-play"
        ? " Power play."
        : event.pen === "shorthanded"
          ? " Shorthanded."
          : event.pen === "overtime"
            ? " Overtime."
            : event.pen === "shootout"
              ? " Shootout."
              : event.en
                ? " Empty net."
                : "";
    return `Goal, ${team}. ${name}, ${help}.${tag}`;
  }
  if (event.k === "shot-on-goal") {
    return event.pen === "shootout"
      ? `${name} shoots. Save.`
      : `${name}, ${words(event.shot) || "shot"}. Save.`;
  }
  if (event.k === "missed-shot") return `${name} fires it wide.`;
  if (event.k === "blocked-shot") return `Blocked. ${name}'s shot.`;
  if (event.k === "hit") return `Hit by ${name}.`;
  if (event.k === "penalty") {
    const mins = event.dur === 4 ? "four minutes" : event.dur === 5 ? "five minutes" : "two minutes";
    return `Penalty, ${team}. ${name}, ${mins} for ${words(event.pen) || "the minor"}.`;
  }
  if (event.k === "faceoff") return `Faceoff, won by ${team}.`;
  if (event.k === "line-change") return `${team} changes.`;
  if (event.k === "goalie-pull") return `${team} pulls the goalie. Extra attacker.`;
  if (event.k === "fight") return `Fight. ${name || team}. Five minutes each.`;
  if (event.k === "injury") return `${name || "A player"} is hurt and does not return.`;
  return event.k;
};

/** Clip ids under public/voices, without the .mp3. Missing files are skipped. */
export const clipIds = (event: TapeEvent, book: NameBook): string[] => {
  const ids: string[] = [];
  const team = book.abbrev(event.side);
  const who = book.player(event.pid);
  const sayName = (id?: number) => {
    const last = book.player(id)?.last;
    if (last) ids.push(`names/${slug(last)}`);
  };
  if (event.k === "period-start") {
    ids.push(event.pt === "OT" ? "pbp/overtime" : event.p === 1 ? "pbp/drop" : `pbp/period-${event.p}`);
    return ids;
  }
  if (event.k === "period-end") return ["pbp/period-end"];
  if (event.k === "game-end") return ["pbp/final"];
  if (event.k === "goal") {
    ids.push("pbp/goal");
    if (team) ids.push(`teams/${team}`);
    sayName(event.pid);
    if (event.a1) {
      ids.push("pbp/from");
      sayName(event.a1);
      if (event.a2) {
        ids.push("pbp/and");
        sayName(event.a2);
      }
    } else if (event.pen !== "shootout") ids.push("pbp/unassisted");
    if (event.pen === "power-play") ids.push("pbp/power-play");
    if (event.pen === "shorthanded") ids.push("pbp/shorthanded");
    if (event.pen === "overtime") ids.push("pbp/overtime");
    if (event.en) ids.push("pbp/empty-net");
    return ids;
  }
  if (event.k === "shot-on-goal") {
    sayName(event.pid);
    ids.push(event.shot ? `pbp/shot-${event.shot}` : "pbp/shoots");
    ids.push("pbp/save");
    return ids;
  }
  if (event.k === "penalty") {
    ids.push("pbp/penalty");
    if (team) ids.push(`teams/${team}`);
    sayName(event.pid);
    ids.push(event.dur === 4 ? "pbp/four" : "pbp/two");
    if (event.pen) ids.push(`pbp/pen-${event.pen}`);
    return ids;
  }
  if (event.k === "faceoff" && event.tr === "20:00") {
    ids.push("pbp/faceoff");
    if (team) ids.push(`teams/${team}`);
  }
  return ids;
};

export const VOICED = new Set(["goal", "penalty", "period-start", "period-end", "game-end", "shot-on-goal"]);

export const COLOR_LINES = [
  "The goaltender is the story so far.",
  "They need a cleaner exit.",
  "Special teams can flip this.",
  "That was a grade-A chance.",
  "The bench is getting it done.",
  "Not much room through the neutral zone.",
  "They have had the better of the shots.",
  "Big save. That keeps it a game.",
];
