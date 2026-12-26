// SPDX-License-Identifier: GPL-3.0-only
import type { Game, GameEvent } from "@blipit/engine";
import { createRotation, indexFrom, unitFrom } from "@blipit/sports-core/sound";
import {
  book,
  duration,
  rate,
  renderOrgan,
  type Piece,
  type Tune,
  type Performance,
} from "./organScore";

function stoppage(game: Game, event: GameEvent): Piece | undefined {
  if (
    game.phase !== "faceoff" ||
    game.fight ||
    game.approach ||
    event.clock === game.rules.periodSeconds
  )
    return;
  // Assess the actual manpower after all assessments and releases, including
  // offsetting calls. A delayed signal by itself is still live play.
  if (game.penalties.some((p) => p.assessedAt === event.tick)) {
    if (game.strength[1] > game.strength[0]) return "power";
    if (game.strength[1] < game.strength[0]) return "kill";
    return;
  }
  if (
    game.saveContact?.response === "freeze" &&
    game.saveContact.tick === event.tick &&
    game.saveContact.goalie >= 20
  )
    return "save";
  const [away, home] = event.score;
  if (event.period >= 3 && home <= away && away - home <= 1) return "rally";
  // Sustained pressure in the last 20 seconds, up to the preceding draw.
  let chances = 0;
  for (let i = game.events.length - 1; i >= 0; i--) {
    const e = game.events[i];
    if (event.tick - e.tick > 100 || e.kind === "faceoff") break;
    if (e.side === 1 && e.kind === "shot" && ++chances === 2) return "rally";
  }
  return "bench";
}

function piece(game: Game, event: GameEvent): Piece | undefined {
  switch (event.kind) {
    case "start":
      return "welcome";
    case "intermission":
      return "break";
    case "final":
      return event.side === 1 ? "win" : "exit";
    case "goal":
      if (event.side === 1 && game.phase === "faceoff") return "goal";
      break;
    case "whistle":
      return stoppage(game, event);
  }
}

type Cue = Performance & { piece: Piece; delay: number };
const voices = ["808604030", "788653222", "808764031", "818070002"];
const keys = [0, 2, -1, 1, -2];

export function createOrganist() {
  let last = -Infinity;
  let roll: ReturnType<typeof createRotation<Tune>> | undefined;
  const plays = new Map<string, number>();
  return (event: GameEvent, game: Game, now: number, speed: number): Cue | undefined => {
    if (speed > 2 || speed <= 0) return;
    const choice = piece(game, event);
    if (!choice) return;
    const home = game.teams[1].name;
    const seed = home + "|" + game.seed + "|" + event.tick + "|" + choice;
    if (event.kind === "whistle") {
      if (now - last < 14) return;
      if (choice === "bench" && (now - last < 45 || unitFrom(seed) > 0.48)) return;
      if ((choice === "save" || choice === "rally") && now - last < 28) return;
    }
    // Let the whistle, goal horn or buzzer speak before touching a key.
    const winningHorn =
      event.kind === "final" &&
      event.side === 1 &&
      game.events.some(
        (e) =>
          e.tick === event.tick &&
          (e.kind === "goal" || (e.kind === "shootout" && e.player >= 0 && e.side === 1)),
      );
    const delay =
      choice === "goal" || winningHorn
        ? 2.65
        : choice === "welcome"
          ? 0.07
          : choice === "break" || choice === "win" || choice === "exit"
            ? 1.04
            : 0.475;
    const available = event.kind === "final" ? Infinity : game.wait / (5 * speed) - delay - 0.085;
    const fit = book[choice].filter((t) => duration(t) <= available);
    if (!fit.length) return;
    const long = fit.filter((t) => duration(t) > 2);
    roll ??= createRotation<Tune>(home + "|" + game.seed + "|organ");
    const tune = roll(long.length ? long : fit);
    last = now;
    const count = plays.get(tune.id) ?? 0;
    plays.set(tune.id, count + 1);
    const bright =
      choice === "goal" || choice === "rally" || choice === "power" || choice === "win";
    return {
      tune,
      seed,
      delay,
      piece: choice,
      bright,
      transpose: indexFrom(home + "|key", 5) - 2 + keys[count % keys.length],
      lead: bright ? "888765431" : voices[indexFrom(home + "|registration", voices.length)],
    };
  };
}

// The squeeze of the last chord, the pause before the whistle and every
// cancellation use the audio clock. No delayed JS callback can start a
// phrase in the next shift.
export function createRinkOrgan(ctx: BaseAudioContext, destination: AudioNode) {
  const choose = createOrganist();
  let playing: { source: AudioBufferSourceNode; level: GainNode } | undefined;
  function stop() {
    if (!playing) return;
    const { source, level } = playing;
    playing = undefined;
    const now = ctx.currentTime;
    level.gain.setValueAtTime(level.gain.value, now);
    level.gain.linearRampToValueAtTime(0, now + 0.035);
    source.stop(now + 0.04);
  }
  return {
    stop,
    play(event: GameEvent, game: Game, speed: number, radio: boolean) {
      if (event.kind === "faceoff" || game.phase === "play" || event.kind === "final") stop();
      const origin = ctx.currentTime;
      const cue = choose(event, game, origin, speed);
      if (!cue) return;
      stop();
      const samples = renderOrgan(cue);
      const buffer = ctx.createBuffer(1, samples.length, rate);
      buffer.getChannelData(0).set(samples);
      const source = ctx.createBufferSource(),
        level = ctx.createGain();
      source.buffer = buffer;
      level.gain.value = radio ? 0.63 : 1;
      source.connect(level).connect(destination);
      playing = { source, level };
      source.onended = () => {
        level.disconnect();
        if (playing?.source === source) playing = undefined;
      };
      source.start(origin + cue.delay);
    },
  };
}
