import * as React from "react";
import { Info } from "lucide-react";
import { TvMenu, type TvControls } from "./TvMenu";
import { clock, useIdleControls } from "@blipit/sports-core/playback";
import { Crest, inkOn } from "@blipit/sports-core/ui";
import { info, sides, type Game, type Frame } from "@blipit/engine";
import { period } from "./Records";
import { scoreContext } from "./scoreContext";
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
      <span className="attempt-pair">
        <span>{shooter.name}</span> <span>vs {keeper.name}</span>
      </span>
      {a.kind === "shootout" && (
        <strong className="attempt-tally">{f.shootout?.join(" – ")}</strong>
      )}
      {a.stage === "goal" || a.stage === "save" ? (
        <b className="attempt-result">{a.stage === "goal" ? "Goal" : "Saved"}</b>
      ) : null}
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
  const pen =
    !replay && !over && !f.attempts
      ? g.penalties
          .filter((p) => !p.queued && !p.offset && p.remaining > 0)
          .sort((a, b) => a.remaining - b.remaining)[0]
      : null;
  const strength = scoreContext(f, g, over && !replay, true);
  const status = f.attempts ? "SO" : period(f.period);
  const [details, toggle] = React.useState(false);
  return (
    <div className="network-score">
      <button
        className="score-dial"
        title="Scoreboard details"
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
          {strength && <small>{strength}</small>}
        </span>
      </button>
      {!details && !f.approach && (
        <div className="linestrip">
          {f.puck.owner >= 0 ? (
            <>
              <b>PUCK</b>
              {info(g, f.puck.owner).name}
            </>
          ) : (
            <>
              <b>{replay ? status : f.signal ? "STOP" : "LIVE"}</b>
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
          {f.approach && (
            <>
              <span>Shooter · {info(g, f.approach.shooter).name}</span>
              <span>Goalie · {info(g, f.approach.goalie).name}</span>
            </>
          )}
          <span>{f.signal || "Play in progress"}</span>
        </div>
      )}
    </div>
  );
}
function OpeningOverlay({ children, captions }: { children: React.ReactNode; captions: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [scrollable, allow] = React.useState(false);
  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const resize = () => allow(node.clientHeight > 0 && node.scrollHeight > node.clientHeight + 1);
    const watcher = new ResizeObserver(resize);
    watcher.observe(node);
    for (const item of Array.from(node.children)) watcher.observe(item);
    resize();
    return () => watcher.disconnect();
  }, [captions]);
  return (
    <div
      className="opening-stage"
      role="region"
      aria-label="Pregame coverage"
      ref={ref}
      tabIndex={scrollable ? 0 : undefined}
    >
      {children}
      {captions && (
        <div className="tv-lower">
          <div className="tv-subtitles" aria-live="polite">
            {captions}
          </div>
        </div>
      )}
    </div>
  );
}

type Props = {
  g: Game;
  f: Frame;
  camera: string;
  menu: Omit<TvControls, "fullscreen">;
  decision: React.ReactNode;
  paused: boolean;
  replay: boolean;
  over: boolean;
  captions: string;
  live: () => void;
  locked: boolean;
  automatic: boolean;
  opening?: React.ReactNode;
};
export function Telecast({
  g,
  f,
  camera,
  menu,
  decision,
  paused,
  replay,
  over,
  captions,
  live,
  locked,
  automatic,
  opening,
}: Props) {
  const overlay = React.useRef<HTMLDivElement>(null);
  const [focus, keep] = React.useState(false);
  const [expanded, expand] = React.useState(false);
  const { idle, dismissed } = useIdleControls(overlay, {
    held: paused || over || replay || focus,
    locked: locked || !!decision || !!menu.panel,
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
            : f.phase === "faceoff" && g.stoppage.startsWith("Goal") && goal
              ? "Goal · " + info(g, goal.player).name
              : f.signal);
  return (
    <div
      className="telecast"
      ref={overlay}
      data-attempt={f.approach?.kind}
      data-idle={idle && !focus}
      data-dismissed={dismissed}
      data-testid="broadcast-overlay"
      data-panel={menu.panel ?? undefined}
      onFocusCapture={(e) => {
        if (e.target.matches(":focus-visible")) keep(true);
      }}
      onBlurCapture={() => keep(false)}
    >
      {opening ? (
        !menu.panel && <OpeningOverlay captions={captions}>{opening}</OpeningOverlay>
      ) : !rinkside || !idle || f.approach ? (
        <CornerScore g={g} f={f} over={over} replay={replay} />
      ) : null}
      {!decision && <Attempt g={g} f={f} />}
      {!opening && (
        <img className="watermark" src="/images/logo-mark-white.svg" alt="" draggable={false} />
      )}
      {decision && (
        <div className="bench-choice" hidden={!!menu.panel}>
          {decision}
        </div>
      )}
      <div className="tv-lower">
        {!opening && !decision && note && <div className="call-card">{note}</div>}
        {!opening && !decision && captions && (
          <div className="tv-subtitles" aria-live="polite">
            {captions}
          </div>
        )}
      </div>
      <TvMenu {...menu} fullscreen={expanded} />
    </div>
  );
}
