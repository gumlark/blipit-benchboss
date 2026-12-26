import * as React from "react";
import { type createBooth } from "@blipit/broadcast";
import { info, type Frame, type Game } from "@blipit/engine";
import { Crest } from "@blipit/sports-core/ui";
import { eligible, introPoint, introShot, warmupFrame, keeper } from "./warmup";
import "./opening.css";

type StartOptions = {
  game: Game;
  frame: Frame;
  view: string;
  camera: string;
  speed: string;
  blocked: boolean;
  quiet: boolean;
  reduced: boolean;
  booth: ReturnType<typeof createBooth>;
  screen: React.RefObject<HTMLDivElement | null>;
};

export function useOpening({
  game: g,
  frame,
  view,
  camera,
  speed,
  blocked,
  quiet,
  reduced,
  booth,
  screen,
}: StartOptions) {
  const allowed = eligible(g, view, speed);
  const [show, setShow] = React.useState(allowed);
  const [ready, mark] = React.useState(false);
  const [beat, advance] = React.useState(0);
  const brief = speed === "Brisk" || (view === "3D" && camera.startsWith("Seat "));
  const tempo = speed === "Fast" ? "quick" : brief ? "brief" : "real";
  const point = introPoint(beat, tempo);
  const active = show && allowed && !!point;
  const step = active ? point?.step : undefined;
  const tv = view === "3D";
  const starterKey = frame.players
    .filter((a) =>
      step === "goalies"
        ? keeper(a)
        : (step === "away" || step === "home") && !keeper(a) && a.side === Number(step === "home"),
    )
    .map((a) => a.i)
    .join(",");
  const spoken = React.useRef<{ starters: string; step: string } | undefined>(undefined);
  const panel = React.useRef<HTMLDivElement>(null);
  const focusLive = React.useCallback(() => {
    requestAnimationFrame(() => {
      const region = screen.current?.closest(".watch")?.parentElement;
      region
        ?.querySelector<HTMLButtonElement>('button[aria-label="Pause"],button[aria-label="Resume"]')
        ?.focus({ preventScroll: true });
    });
  }, [screen]);
  const skip = React.useCallback(() => {
    if (panel.current?.contains(document.activeElement)) focusLive();
    booth.pregame(g, "cancel");
    setShow(false);
  }, [booth, g, focusLive]);
  React.useEffect(() => {
    if (!active || ready) return;
    if (!tv) {
      mark(true);
      return;
    }
    // Start narration only once the broadcast has actually rendered the rink.
    const id = setInterval(() => {
      if (screen.current?.querySelector("canvas[data-shot]")) mark(true);
    }, 80);
    return () => clearInterval(id);
  }, [active, ready, tv, screen]);
  React.useEffect(() => {
    if (!show) return;
    if (!active) {
      skip();
      return;
    }
    if (!ready || blocked) return;
    const id = setInterval(() => advance((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [show, active, ready, blocked, skip]);
  React.useEffect(() => {
    if (!step || !ready || blocked) return;
    const previous = spoken.current;
    const replacement = previous?.step === step && previous.starters !== starterKey;
    if (quiet || tempo === "quick") {
      booth.pregame(g, "cancel");
      return;
    }
    // Pausing resumes the current call. Only a new segment or changed unit
    // needs a fresh read.
    if (!replacement && previous?.step === step) return;
    booth.pregame(g, step, replacement, brief);
    spoken.current = { starters: starterKey, step };
  }, [step, ready, blocked, g, booth, quiet, brief, tempo, starterKey]);

  if (!active || !point || !step)
    return { active: false, skip, frame, card: null, warmup: undefined };
  // End the skating circuit on a clean cut to the actual opening lines.
  const opening = tv && step !== "handoff" ? warmupFrame(frame, beat, reduced) : frame;
  const warmup =
    tv && camera === "Director" && !reduced ? introShot(opening, step, point.fraction) : undefined;
  const which = step === "home" ? 1 : 0;
  const team = g.teams[which];
  const lineup = frame.players.filter((p) =>
    step === "goalies" ? keeper(p) : p.side === which && !keeper(p),
  );
  const title =
    step === "welcome"
      ? "Warmup"
      : step === "goalies"
        ? "Starting goalies"
        : step === "handoff"
          ? "Opening faceoff"
          : team.name + " starters";
  const card = (
    <div className="pregame-card" data-chapter={step} ref={panel}>
      <div className="opening-slate" role="status" aria-atomic="true">
        <strong>{title}</strong>
        {step === "welcome" || step === "handoff"
          ? g.teams.map((t) => (
              <span key={t.id}>
                <Crest name={t.crest} primary={t.primary} secondary={t.secondary} size={22} />
                {t.name}
              </span>
            ))
          : lineup.map((a) => {
              const player = info(g, a.i);
              return (
                <span key={a.i} data-showing={warmup?.cut === step + "-" + a.i || undefined}>
                  <b>{step === "goalies" ? g.teams[a.side].abbr : player.position}</b>
                  <small>#{player.number}</small> {player.name}
                </span>
              );
            })}
      </div>
      <button onClick={skip} type="button">
        Skip intro
      </button>
    </div>
  );
  return { active, skip, frame: opening, card, warmup };
}
