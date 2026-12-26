import * as React from "react";
import { Info, Maximize2, Minimize2, PictureInPicture2, SlidersHorizontal } from "lucide-react";
import { clock, useIdleControls } from "@blipit/sports-core/playback";
import { Crest, inkOn } from "@blipit/sports-core/ui";
import { info, sides, type Game, type Frame } from "@blipit/engine";
import { period } from "./Records";
import "./tv.css";

export function Attempt({ g, f }: { g: Game; f: Frame }) {
  const a = f.approach;
  if (!a) return null;
  const shooter = info(g, a.shooter),
    keeper = info(g, a.goalie);
  return (
    <div className="attempt" role="status">
      <b>
        {a.kind === "shootout"
          ? a.round > 3
            ? "Sudden death"
            : "Round " + a.round
          : "Penalty shot"}
      </b>
      <span>
        {shooter.name} vs {keeper.name}
      </span>
      {a.kind === "shootout" && <strong>{f.shootout?.join(" – ")}</strong>}
      {a.stage === "goal" ? <b>Goal</b> : a.stage === "save" ? <b>Saved</b> : null}
    </div>
  );
}
function CornerScore({
  g,
  f,
  replay,
  over,
}: {
  g: Game;
  f: Frame;
  replay: boolean;
  over: boolean;
}) {
  const pen = !replay
    ? g.penalties
        .filter((p) => !p.queued && !p.offset && p.remaining > 0)
        .sort((a, b) => a.remaining - b.remaining)[0]
    : null;
  const strength = f.strength ?? g.strength;
  const status = f.attempts ? "SO" : period(f.period);
  const [details, toggle] = React.useState(false);
  return (
    <div className="network-score">
      <button
        className="score-dial"
        aria-label="Scoreboard"
        aria-expanded={details}
        onClick={() => toggle((v) => !v)}
      >
        <span className="bug-teams">
          {sides.map((s) => {
            const t = g.teams[s];
            return (
              <span
                className="tv-team"
                key={s}
                style={{ background: t.primary, color: inkOn(t.primary) }}
              >
                <Crest name={t.crest} primary={t.primary} secondary={t.secondary} size={24} />
                <b>{t.abbr}</b>
                <small>{(f.shots ?? g.shots)[s]} SOG</small>
                <strong>{f.score[s]}</strong>
              </span>
            );
          })}
        </span>
        <span className="bug-clock">
          <span>
            {replay ? "Replay" : over ? "Final" : status}
            <Info size={12} />
          </span>
          <b>{f.attempts ? f.shootout?.join("–") : clock(f.clock)}</b>
          <small>{strength.join(" ON ")}</small>
        </span>
      </button>
      {!details && (
        <div className="linestrip">
          {f.approach ? (
            <>
              <b>{f.approach.kind === "shootout" ? "SO" : "PS"}</b>
              {info(g, f.approach.shooter).name}
            </>
          ) : f.puck.owner >= 0 ? (
            <>
              <b>PUCK</b>
              {info(g, f.puck.owner).name}
            </>
          ) : (
            <>
              <b>{f.signal ? "STOP" : "LIVE"}</b>
              {f.signal || "Loose puck"}
            </>
          )}
        </div>
      )}
      {pen && (
        <div className="power-strip">
          {g.teams[pen.side].abbr} · {pen.reason} {clock(pen.remaining)}
        </div>
      )}
      {details && (
        <div className="score-extra">
          <span>Shots on goal</span>
          {sides.map((s) => (
            <b key={s}>
              {g.teams[s].name} · {(f.shots ?? g.shots)[s]}
            </b>
          ))}
          <span>{f.signal || "Play in progress"}</span>
        </div>
      )}
    </div>
  );
}
type Props = {
  g: Game;
  f: Frame;
  camera: string;
  tools: React.ReactNode;
  decision: React.ReactNode;
  playback: React.ReactNode;
  paused: boolean;
  replay: boolean;
  over: boolean;
  captions: string;
  settings: () => void;
  full: () => void;
  float: () => void;
  live: () => void;
  pip: boolean;
  locked: boolean;
  automatic: boolean;
  backToDirector: () => void;
};
export function Telecast({
  g,
  f,
  camera,
  tools,
  decision,
  playback,
  paused,
  replay,
  over,
  captions,
  settings,
  full,
  float,
  live,
  pip,
  locked,
  automatic,
  backToDirector,
}: Props) {
  const overlay = React.useRef<HTMLDivElement>(null);
  const [focus, keep] = React.useState(false);
  const [expanded, expand] = React.useState(false);
  const { idle } = useIdleControls(overlay, {
    held: paused || over || replay || focus,
    locked: locked || !!decision,
    tapEndsReplay: automatic,
  });
  React.useEffect(() => {
    const update = () => expand(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  React.useEffect(() => {
    const canvas = overlay.current?.parentElement;
    if (!automatic || !canvas) return;
    const exit = (event: MouseEvent) => {
      if (event.target instanceof HTMLCanvasElement) live();
    };
    canvas.addEventListener("click", exit);
    return () => canvas.removeEventListener("click", exit);
  }, [automatic, live]);
  const goal = g.goals.at(-1);
  const rinkside =
    camera.startsWith("Seat ") ||
    camera === "Free" ||
    camera.includes(" #") ||
    camera.includes("goalie") ||
    camera === "Referee";
  const note =
    !f.approach &&
    (replay
      ? "Replay · " + period(f.period)
      : over
        ? "Final · " + g.teams[Number(g.score[1] > g.score[0])].name + " win"
        : paused
          ? "Paused"
          : g.phase === "intermission"
            ? "Intermission"
            : g.phase === "faceoff" && g.stoppage.startsWith("Goal") && goal
              ? "Goal · " + info(g, goal.player).name
              : f.signal);
  return (
    <div
      className="telecast"
      ref={overlay}
      data-idle={idle && !focus}
      data-testid="broadcast-overlay"
      onFocusCapture={(e) => {
        if (e.target.matches(":focus-visible")) keep(true);
      }}
      onBlurCapture={() => keep(false)}
    >
      {!rinkside || !idle ? <CornerScore g={g} f={f} over={over} replay={replay} /> : null}
      <img className="watermark" src="/images/logo-mark-white.svg" alt="" draggable={false} />
      <div className="view-actions">
        <button
          title="Picture in Picture"
          aria-label="Picture in Picture"
          aria-pressed={pip}
          onClick={float}
        >
          <PictureInPicture2 />
          <span>Pop out</span>
        </button>
        <button aria-label={expanded ? "Exit full screen" : "Full screen"} onClick={full}>
          {expanded ? <Minimize2 /> : <Maximize2 />}
          <span>{expanded ? "Exit" : "Full screen"}</span>
        </button>
      </div>
      {decision && <div className="bench-choice">{decision}</div>}
      <div className="tv-lower">
        {!decision && <Attempt g={g} f={f} />}
        {!decision && note && <div className="call-card">{note}</div>}
        {!decision && captions && (
          <div className="tv-subtitles" aria-live="polite">
            {captions}
          </div>
        )}
      </div>
      <div className="broadcast-controls" role="group" aria-label="Broadcast controls">
        {playback}
        {rinkside && !replay && (
          <button className="return-director" onClick={backToDirector}>
            Return to Director
          </button>
        )}
        <div className="transport">
          {tools}
          <button aria-label="Broadcast settings" title="Settings" onClick={settings}>
            <SlidersHorizontal size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
