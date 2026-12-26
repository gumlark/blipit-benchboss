import type { Game, GameEvent, Kind } from "@blipit/engine";
import { type Cue, createRotation, indexFrom } from "@blipit/sports-core/sound";
import {
  analysis,
  calls,
  goalieCalls,
  minutes,
  publicAddress,
  seconds,
  surname,
  teamScore,
} from "./lexicon";

type Topic = keyof typeof calls;
type Insight = keyof typeof analysis;
type Pick = (options: readonly string[]) => string;
export type BroadcastMode = "TV" | "Radio" | "Off";

const priority: Record<Kind, number> = {
  start: 3,
  faceoff: 1,
  pass: 1,
  carry: 1,
  dump: 1,
  takeaway: 2,
  hit: 2,
  shot: 2,
  block: 2,
  save: 3,
  goal: 5,
  post: 3,
  tip: 2,
  boards: 0,
  whistle: 2,
  penalty: 4,
  delayed: 3,
  release: 2,
  change: 0,
  coach: 2,
  intermission: 4,
  overtime: 4,
  shootout: 5,
  penaltyShot: 4,
  final: 6,
};
export function clockCall(event: GameEvent) {
  const whole = Math.ceil(event.clock);
  const min = Math.floor(whole / 60);
  const sec = whole % 60;
  return [
    ...(min ? [minutes(min)] : []),
    seconds(sec),
    calls.period[Math.min(event.period, 4) - 1],
  ];
}

export function location(event: GameEvent) {
  const direction = (event.period + event.side) % 2 ? 1 : -1;
  const depth = event.x * direction;
  const width = event.y * direction;
  const zone: Topic =
    Math.abs(event.x) > 89 ? "behind" : depth > 25 ? "attack" : depth < -25 ? "defense" : "neutral";
  const lane: Topic = width > 13 ? "right" : width < -13 ? "left" : "middle";
  return { zone, lane, direction: calls.direction[direction > 0 ? 0 : 1] };
}

function stoppage(text: string): Topic {
  if (/no goal|disallow|wave[sd]? off/i.test(text)) return "disallowed";
  if (/freez|cover|held|frozen|smother/i.test(text)) return "freeze";
  if (/off-?side/i.test(text)) return "offside";
  if (/icing/i.test(text)) return "icing";
  if (/high[- ]?stick/i.test(text)) return "high";
  if (/hand pass/i.test(text)) return "hand";
  if (/interference/i.test(text)) return "interference";
  if (/out of play|over the glass/i.test(text)) return "out";
  return "whistle";
}

function penaltyDetail(text: string) {
  const kind: Topic = /\b10 min/.test(text)
    ? "misconduct"
    : /\b5 min/.test(text)
      ? "major"
      : /\b4 min/.test(text)
        ? "double"
        : /\b2 min/.test(text)
          ? "minor"
          : "penalty";
  const reason = (
    [
      "tripping",
      "hooking",
      "boarding",
      "holding",
      "slashing",
      "roughing",
      "interference",
      "delay",
    ] as const
  ).find((w) => text.toLowerCase().includes(w));
  return { kind, reason };
}

function goalContext(event: GameEvent, game: Game) {
  const { side, score, period, player, clock } = event;
  const against = 1 - side;
  const winning = score[side] - score[against];
  const detail = game.goals.find(
    (g) => g.period === period && g.clock === clock && g.player === player,
  );
  const type = detail?.type;
  const special =
    type === "PP" ? "power" : type === "SH" ? "short" : type === "EN" ? "empty" : undefined;
  const total = game.goals.filter(
    (g) => g.player === player && (g.period < period || (g.period === period && g.clock >= clock)),
  ).length;
  const situation: Topic | undefined =
    period > 3
      ? "winner"
      : total === 3
        ? "hat"
        : (special ??
          (winning === 0
            ? "tie"
            : score[0] + score[1] === 1
              ? "first"
              : winning === 1
                ? "lead"
                : undefined));
  const rally =
    winning === 0 &&
    game.events.some(
      (p) => p.kind === "goal" && p.tick < event.tick && p.score[against] - p.score[side] >= 2,
    );
  const response: Insight =
    total === 3
      ? "hat"
      : total === 2
        ? "second"
        : special === "power" || special === "short"
          ? special
          : rally
            ? "rally"
            : winning === 0
              ? "tie"
              : winning === 1
                ? "lead"
                : "goal";
  return { situation, response };
}

function announce(event: GameEvent) {
  switch (event.kind) {
    case "start":
    case "final":
    case "overtime":
    case "intermission":
      return publicAddress[event.kind];
    case "goal":
      if (event.side === 1) return publicAddress.home;
  }
}

/** Facts are read from the event, not from a future score or the displayed frame. */
function write(
  event: GameEvent,
  game: Game,
  mode: BroadcastMode,
  fast: boolean,
  pick: Pick,
  lastClock: number,
  lastAnalysis: number,
  missed: boolean,
) {
  const { tick, kind, score, side, player, period, text } = event;
  const pa = announce(event);
  const lines: Cue[] = [];
  const radio = mode === "Radio";
  const full = !fast;
  const rank = priority[kind];
  if (mode === "Off")
    return pa && full ? [{ speaker: "pa", parts: [pick(pa)], priority: rank } satisfies Cue] : [];
  if (fast && rank < 4) return [];
  const shortName = (i: number) =>
    i < 0 ? "" : surname(game.teams[i >= 20 ? 1 : 0].players[i % 20].name);
  const name = shortName(player);
  const club = (i: number) => game.teams[i].name + ".";
  const team = side >= 0 ? club(side) : "";
  const totals = [teamScore(0, score[0]), teamScore(1, score[1])];
  const label = (key: Topic) => pick(calls[key]);
  const facts: string[] = [];
  let comment: Insight | undefined;
  let importance = rank;
  const { zone, lane, direction } = location(event);
  const due = radio && tick - lastClock >= 300;
  const late = period === 3 && event.clock < 100 && Math.abs(score[0] - score[1]) === 1;
  const explain = full && tick - lastAnalysis > 90;
  const chance = (oneIn: number) => indexFrom(game.seed + "|" + tick + "|" + kind, oneIn) === 0;
  switch (kind) {
    case "start":
      // Two seconds until the opening draw. The first draw establishes possession.
      facts.push(label("start"));
      importance = 1;
      break;
    case "final":
      facts.push(label("final"), team, ...totals);
      comment = Math.min(...score) === 0 ? "shutout" : "final";
      break;
    case "intermission":
      facts.push(label("intermission"), ...totals);
      comment =
        Math.abs(game.shots[0] - game.shots[1]) >= 10
          ? "pressure"
          : score[0] === score[1]
            ? "even"
            : "intermission";
      break;
    case "overtime":
      facts.push(label("overtime"));
      comment = game.rules.playoff
        ? "playoff"
        : game.strength.some((n) => n !== 3)
          ? "sudden"
          : "overtime";
      break;
    case "penaltyShot":
    case "shootout":
      if (player < 0) {
        facts.push(label(kind));
        comment = "shootout";
      } else {
        // A converted penalty shot also produces a goal. Let that goal have the air.
        if (kind === "penaltyShot" && /scores!/i.test(text)) return [];
        facts.push(name, label(/scores!/i.test(text) ? "scored" : "miss"));
      }
      break;
    case "goal": {
      const result = goalContext(event, game);
      facts.push(name, label("goal"));
      if (result.situation && full) facts.push(label(result.situation));
      if (full) facts.push(team);
      if (radio) facts.push(...totals);
      comment = result.response;
      break;
    }
    case "faceoff": {
      const opening = period === 1 && tick <= 12;
      if (due || opening) importance = 3;
      facts.push(name, label(kind));
      if (radio) {
        facts.push(team, direction);
        if (due && !opening) facts.push(...clockCall(event));
      }
      break;
    }
    case "penalty": {
      if (/fighting/i.test(text)) {
        facts.push(name, label("fighting"));
        comment = "fight";
        break;
      }
      const detail = penaltyDetail(text);
      facts.push(name, label(detail.kind));
      if (detail.reason) facts.push(label(detail.reason));
      else if (/high sticking/i.test(text)) facts.push(label("high"));
      if (radio) facts.push(team);
      if (explain)
        comment = game.strength[1 - side] > game.strength[side] ? "advantage" : "penalty";
      break;
    }
    case "coach": {
      const move = /pull true/.test(text)
        ? "pull"
        : /timeout true/.test(text)
          ? "timeout"
          : /goalie |pull false/.test(text)
            ? "goalie"
            : "coach";
      facts.push(team, label(move));
      if (move === "pull") importance = 4;
      break;
    }
    case "whistle": {
      if (/Start of period/i.test(text)) return [];
      const reason = stoppage(text);
      if (reason === "disallowed") importance = 5;
      else if (reason !== "whistle" && reason !== "freeze") importance = 3;
      facts.push(label(reason));
      if (reason === "disallowed")
        facts.push(label(/interference/i.test(text) ? "interference" : "offside"));
      if (due) {
        facts.push(...clockCall(event), ...totals);
        importance = Math.max(importance, 3);
      } else if (late && event.clock > 0 && event.clock < 10) facts.push(label("lastTen"));
      else if (late && event.clock > 0 && event.clock < 60 && chance(3))
        facts.push(label("lastMinute"));
      if (explain && (reason === "icing" || reason === "offside" || reason === "freeze"))
        comment = reason;
      else if (explain && late) comment = "late";
      break;
    }
    case "shot": {
      const close = Math.abs(event.x) > 72 && Math.abs(event.y) < 13;
      facts.push(name, label(close ? "close" : "shot"));
      break;
    }
    case "save":
    case "block": {
      importance = 3;
      facts.push(name, label(kind));
      if (kind === "save" && game.stats[player]?.saves === 30) comment = "wall";
      else if (kind === "save" && explain && /traffic/i.test(text)) comment = "traffic";
      else if (explain && chance(3))
        comment =
          kind === "save" &&
          game.events.some(
            (p) =>
              p.kind === "shot" &&
              p.tick <= tick &&
              p.tick >= tick - 2 &&
              Math.abs(p.x) > 72 &&
              Math.abs(p.y) < 13,
          )
            ? "close"
            : kind;
      break;
    }
    case "change":
      if (!radio || !chance(6)) return [];
      facts.push(team, label(kind));
      break;
    case "release":
    case "delayed":
      if (/offside|first minor/i.test(text)) return [];
      facts.push(team, label(kind));
      break;
    case "post":
    case "boards":
      if (missed) {
        importance = 3;
        facts.push(name, label("wide"));
        break;
      }
      if (kind === "boards" && !radio) return [];
      facts.push(label(kind));
      break;
    default:
      // The keeper either releases after a brief survey or a whistle follows.
      // Let the outlet tell the story, without talking over the preceding save.
      if (player % 20 >= 18 && (kind === "carry" || kind === "takeaway")) return [];
      if (player % 20 >= 18 && (kind === "pass" || kind === "dump")) {
        const behind = zone === "behind";
        const topic = kind === "pass" ? (behind ? "behind" : "outlet") : behind ? "rim" : "bank";
        facts.push(name, pick(goalieCalls[topic]));
        importance = 2;
        if (radio && side >= 0 && !behind) facts.push(label("defense"));
        if (explain) comment = "keeper";
        break;
      }
      if ((kind === "pass" || kind === "carry") && explain && side >= 0) {
        const tired = game.active[side].some(
          (i) =>
            game.players[i].slot < 18 &&
            game.players[i].shift > 300 &&
            game.players[i].energy < 0.4,
        );
        const detail: Insight = tired
          ? "tired"
          : game.strength[side] > game.strength[1 - side]
            ? "advantage"
            : zone === "attack"
              ? "attack"
              : zone === "defense"
                ? "defending"
                : zone === "behind"
                  ? "behind"
                  : "neutral";
        return [
          {
            speaker: "color",
            parts: [pick(analysis[detail])],
            priority: 1,
            energy: "calm",
          } satisfies Cue,
        ];
      }
      if (!radio && kind === "carry" && !chance(3)) return [];
      if (!radio && kind === "pass" && !chance(2)) return [];
      if (radio && side >= 0) facts.push(team);
      if (kind === "carry" && /settles the pass/i.test(text) && chance(2))
        facts.push(label("receiver"), name);
      else facts.push(name, label(kind));
      if (radio && side >= 0) {
        facts.push(label(zone));
        if (zone !== "behind") facts.push(label(lane));
      }
  }
  const parts = facts.filter(Boolean);
  if (parts.length) {
    const fallback = parts.flatMap((piece) =>
      piece === name
        ? []
        : calls.receiver.includes(piece)
          ? [label("carry")]
          : piece === club(0)
            ? calls.visitors
            : piece === club(1)
              ? calls.hosts
              : [piece],
    );
    lines.push({
      speaker: "play_by_play",
      parts,
      fallback,
      priority: importance,
      energy: importance >= 5 ? "electric" : importance >= 3 ? "excited" : "engaged",
    });
  }
  if (comment && full)
    lines.push({ speaker: "color", parts: [pick(analysis[comment])], priority: 1, energy: "calm" });
  if (pa && full && kind !== "start") lines.push({ speaker: "pa", parts: [pick(pa)], priority: 0 });
  return lines;
}

/** Rotation is presentation-only. An unplayed line does not reserve airtime. */
export function createWriter(offer: (cues: Cue[]) => boolean = () => true) {
  const rotate = createRotation<{ id: string }>("BlipIt Hockey Dynasty");
  const pick: Pick = (options) => rotate(options.map((id) => ({ id }))).id;
  let lastClock = -Infinity,
    lastAnalysis = 0;
  let shot: GameEvent | undefined;
  let namedShot: { mode: BroadcastMode; name: string } | undefined;
  return (event: GameEvent, game: Game, mode: BroadcastMode, fast = false): Cue[] => {
    // A deflection to the boards can follow a save, block, post or a genuine
    // miss. Only call the miss while the original shot is still unresolved.
    const missed = !!(
      event.kind === "boards" &&
      shot &&
      event.tick - shot.tick < 10 &&
      event.player === shot.player
    );
    // A close shot often resolves before the surname finishes. Let the
    // recorded name land, then go straight to the result. Never drop a
    // deflector's name, the goalie's credit or an unplayed scoring call.
    const recent = shot && event.tick >= shot.tick && event.tick - shot.tick < 10;
    const opening = recent && namedShot?.mode === mode ? namedShot.name : undefined;
    const outcome =
      missed ||
      event.kind === "goal" ||
      event.kind === "save" ||
      event.kind === "block" ||
      event.kind === "post";
    const sameShooter = shot?.player === event.player;
    if (event.kind === "shot" || event.kind === "tip") {
      shot = event;
      namedShot = undefined;
    } else if (event.kind !== "coach" && event.kind !== "change" && event.kind !== "delayed")
      shot = undefined;
    const lines = write(event, game, mode, fast, pick, lastClock, lastAnalysis, missed);
    const lead = lines[0];
    if (opening && outcome && lead?.speaker === "play_by_play" && game.phase !== "final") {
      const named = sameShooter && lead.parts[0] === opening && lead.parts.length > 1;
      if (missed && named) {
        lead.continueAfter = opening;
        lead.parts = lead.parts.slice(1);
      } else {
        lead.afterClip = {
          fragment: opening,
          parts: named && event.kind === "goal" ? lead.parts.slice(1) : lead.parts,
        };
      }
    }
    if (event === shot && lead?.speaker === "play_by_play" && event.player >= 0) {
      const { players } = game.teams[event.player >= 20 ? 1 : 0];
      if (lead.parts[0] === surname(players[event.player % 20].name))
        lead.captionOpening = lead.parts[0];
    }
    if (!offer(lines)) return [];
    if (lead?.captionOpening) namedShot = { mode, name: lead.captionOpening };
    if (event.kind === "faceoff" && event.period === 1 && event.tick <= 12) lastClock = event.tick;
    if (lines.some((line) => line.speaker === "color")) lastAnalysis = event.tick;
    if (lines.some((line) => line.parts.some((part) => /seconds? left\./.test(part))))
      lastClock = event.tick;
    return lines;
  };
}
