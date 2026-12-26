import * as React from "react";
import { matchUniforms } from "@blipit/league";
import { Attempt, Telecast } from "./Telecast";
import {
  Pause,
  Play,
  SkipForward,
  RotateCcw,
  Maximize2,
  Save,
  Volume2,
  VolumeX,
  Settings2,
  ClipboardList,
  ArrowLeft,
} from "lucide-react";
import {
  step,
  box,
  coach,
  info,
  frame,
  sides,
  type Frame,
  type Box,
  type Game,
  type Side,
} from "@blipit/engine";
import { createBooth } from "@blipit/broadcast";
import { cameraChoices } from "@blipit/scene3d/cameras";
import { clock, keyAction, Tape, useOutOfSight } from "@blipit/sports-core/playback";
import { Crest, SaveName, Dialog, Segments, useMediaQuery } from "@blipit/sports-core/ui";
import { Rink } from "./Board";
import { careers, Totals, period, Scoring, Score } from "./Records";
import { Bench, choices, promptPatch } from "./Coach";
import type { RecordGame, Slot, Prefs } from "./store";
const Arena = React.lazy(() =>
  import("@blipit/scene3d")
    .then((m) => ({ default: m.Arena }))
    .catch(() => ({
      default: ({ onError }: { onError: (message: string) => void }) => {
        React.useEffect(() => onError("Download 3D in Settings when online."), [onError]);
        return <></>;
      },
    })),
);
type Props = {
  slot: Slot;
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
  go: (path: string) => void;
  save: (slot: Slot) => void;
  done: (b: Box) => void;
  rematch: () => void;
  records: RecordGame[];
  settings: boolean;
  show: (value: boolean) => void;
};
const speedMap: Record<string, number> = {
  Slow: 0.5,
  Normal: 1,
  Fast: 6,
  Instant: Infinity,
  Realistic: 1,
  Brisk: 2,
};
function trigger(g: Game, p: Prefs) {
  if (!g.prompt) return false;
  if (
    g.managed === -1 ||
    p.disabled.includes(g.prompt) ||
    (g.prompt === "Match lines" &&
      !g.active[g.managed].some((i) => g.players[i].energy <= 1 - p.threshold / 100))
  ) {
    g.prompt = "";
    return false;
  }
  return true;
}
const where = (slot: Slot) => (slot.seasonId ? "/leagues/" + slot.seasonId : "/");
export function Match({
  slot,
  prefs: p,
  go,
  save,
  done,
  update,
  settings,
  show,
  records,
  rematch,
}: Props) {
  const g = slot.game,
    over = g.phase === "final";
  const [paused, pause] = React.useState(false),
    [popup, open] = React.useState(""),
    [notice, warn] = React.useState(""),
    [label, rename] = React.useState(slot.label);
  const [camera, cam] = React.useState("Director"),
    [caption, say] = React.useState(""),
    [count, second] = React.useState(10),
    [stats, showStats] = React.useState(0),
    [filter, setFilter] = React.useState("Key plays");
  const [pos, seek] = React.useState(0),
    [clips, showClips] = React.useState<Frame[]>([]),
    [rate, speed] = React.useState("1×"),
    [pip, pop] = React.useState(false);
  const [view, setFrame] = React.useState(() => frame(g)),
    [logCount, more] = React.useState(60);
  const [tape] = React.useState(() => new Tape<Frame>(44)),
    [booth] = React.useState(() => createBooth(say));
  const uniforms = React.useMemo(() => matchUniforms(g.teams), [g.teams]);
  const cameras = React.useMemo(() => cameraChoices(g.teams), [g.teams]);
  const [hidden, hide] = React.useState(document.hidden);
  const screen = React.useRef<HTMLDivElement>(null),
    note = React.useRef<Notification | null>(null);
  const last = React.useRef({ save, slot, done, prefs: p }),
    [tab, select] = React.useState("Live");
  last.current = { save, slot, done, prefs: p };
  const replay = clips.length > 0,
    f = clips[pos] ?? view;
  const tv = p.view === "3D",
    radio = p.view === "Radio",
    mode = tv ? p.pace : p.speed,
    instant = mode === "Instant";
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)") || p.reduced;
  const decision = React.useRef<HTMLDivElement>(null);
  const unseen = useOutOfSight(decision, !!g.prompt && !replay);
  const automatic = React.useRef(false);
  const blocked = paused || !!popup || settings || (hidden && !radio && !pip);
  const change = () => {
    setFrame(frame(g));
    save(slot);
  };
  const pausedBeforeReplay = React.useRef(false);
  const live = () => {
    automatic.current = false;
    if (replay) pause(pausedBeforeReplay.current);
    showClips([]);
    seek(0);
  };
  const replayFrames = (frames: Frame[]) => {
    if (frames.length) {
      if (!replay) pausedBeforeReplay.current = paused;
      showClips(frames.slice());
      seek(0);
      pause(false);
    }
  };
  const nextCamera = () => cam(cameras[(cameras.indexOf(camera) + 1) % cameras.length]);
  const onFail = React.useCallback(
    (msg: string) => {
      warn("3D unavailable. " + msg);
      update({ view: "Classic" });
    },
    [update],
  );
  const full = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else
      (tv ? screen.current : document.documentElement)
        ?.requestFullscreen?.()
        .catch(() => warn("Fullscreen is unavailable on this device."));
  };
  const floatingVideo = React.useRef<HTMLVideoElement | null>(null);
  const releaseVideo = React.useCallback(() => {
    const video = floatingVideo.current;
    if (!video) return;
    floatingVideo.current = null;
    video.onleavepictureinpicture = null;
    if (document.pictureInPictureElement === video)
      void document.exitPictureInPicture().catch(() => {});
    const stream = video.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }, []);
  React.useEffect(() => {
    if (!tv) {
      releaseVideo();
      pop(false);
    }
    return releaseVideo;
  }, [tv, releaseVideo]);
  const float = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      const canvas = screen.current?.querySelector("canvas");
      if (!canvas || !document.pictureInPictureEnabled) throw Error();
      const video = document.createElement("video"),
        stream = canvas.captureStream(30);
      floatingVideo.current = video;
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.onleavepictureinpicture = () => {
        pop(false);
        releaseVideo();
      };
      await video.play();
      if (video !== floatingVideo.current) return;
      await video.requestPictureInPicture();
      pop(true);
    } catch {
      releaseVideo();
      warn("Picture-in-Picture needs a supported browser and an active 3D picture.");
    }
  };
  const run = (n: number, skip = false) => {
    let replayGoal = false;
    for (let i = 0; i < n && g.phase !== "final"; i++) {
      const before = g.events.length;
      step(g);
      const events = g.events.slice(before);
      const goal = events.some((e) => e.kind === "goal");
      tape.capture(frame(g), goal);
      if (!instant && !skip) for (const e of events) booth.play(e, g);
      if (trigger(g, p)) {
        second(10);
        break;
      }
      if (tv && goal && p.replays && !instant && !skip && mode !== "Fast" && !reduced) {
        replayGoal = true;
        break;
      }
      if (skip && events.some((e) => !["boards", "carry", "change"].includes(e.kind))) break;
    }
    setFrame(frame(g));
    if (g.phase === "final") done(box(g));
    else if (g.prompt || g.phase !== "play" || g.tick % 25 === 0) save(slot);
    if (replayGoal) {
      automatic.current = true;
      replayFrames(tape.frames);
    }
  };
  const skip = () => {
    if (replay) {
      live();
      return;
    }
    if (!over && !g.prompt) run(225, true);
  };
  React.useEffect(() => {
    const visibility = () => {
      hide(document.hidden);
      if (document.hidden && g.phase !== "final") last.current.save(slot);
    };
    const unlock = () => booth.unlock();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", visibility);
    window.addEventListener("pointerdown", unlock);
    if (g.phase !== "final") {
      booth.unlock();
      if (!g.tick) {
        booth.configure({
          ...last.current.prefs.audio,
          mode: last.current.prefs.view === "Radio" ? "Radio" : last.current.prefs.audio.mode,
        });
        if (!instant) booth.play(g.events[0], g);
      }
    }
    return () => {
      if (g.phase !== "final") last.current.save(slot);
      booth.dispose();
      note.current?.close();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", visibility);
      window.removeEventListener("pointerdown", unlock);
    };
  }, [g, slot, booth]);
  React.useEffect(() => {
    booth.configure({
      ...p.audio,
      mode: radio && p.audio.mode !== "Off" ? "Radio" : p.audio.mode,
      fast: mode === "Fast",
    });
    booth.pause(blocked || instant || (replay && !automatic.current));
  }, [p, booth, radio, mode, blocked, instant, replay]);
  React.useEffect(() => {
    if (!g.prompt) return;
    booth.chime();
    if (p.alerts && "Notification" in window && Notification.permission === "granted") {
      try {
        note.current = new Notification("BlipIt Hockey Dynasty · " + g.prompt, {
          body: choices[g.prompt].detail,
          tag: "ice-" + g.id,
        });
        note.current.onclick = () => window.focus();
      } catch {
        warn("This device only supports in-game alerts.");
      }
    }
    return () => note.current?.close();
  }, [g.prompt]);
  const next = React.useRef(run);
  next.current = run;
  React.useEffect(() => {
    if (blocked) return;
    if (replay) {
      const id = setInterval(
        () => {
          if (pos + 1 >= clips.length) live();
          else seek(pos + 1);
        },
        200 / parseFloat(rate),
      );
      return () => clearInterval(id);
    }
    if (over) return;
    if (g.prompt) {
      if (p.disabled.includes(g.prompt)) {
        g.prompt = "";
        setFrame(frame(g));
        return;
      }
      if (hidden || unseen) return;
      const id = setTimeout(() => {
        if (count <= 1) {
          g.prompt = "";
          second(10);
          change();
        } else second(count - 1);
      }, 1000);
      return () => clearTimeout(id);
    }
    const fps = speedMap[mode] * 5;
    let before = performance.now(),
      owed = 0;
    const id = setInterval(
      () => {
        const now = performance.now();
        owed += (Math.min(5000, now - before) * fps) / 1000;
        before = now;
        const n = instant ? 750 : Math.floor(owed);
        if (n > 0 && g.phase !== "final" && !g.prompt) {
          owed -= n;
          next.current(n);
        }
      },
      instant ? 8 : Math.min(100, 1000 / fps),
    );
    return () => clearInterval(id);
  }, [unseen, blocked, replay, over, g.prompt, count, hidden, mode, pos, rate, clips, p.disabled]);
  React.useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (!p.keys || popup || settings) return;
      switch (keyAction(e)) {
        case "k":
          pause((x) => !x);
          break;
        case "n":
          skip();
          break;
        case "r":
          if (replay) live();
          else replayFrames(tape.frames);
          break;
        case "c":
          nextCamera();
          break;
        case "f":
          full();
          break;
        case "escape":
          live();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  });
  React.useEffect(() => {
    if (!tv) return;
    const align = () => {
      if (matchMedia("(orientation: landscape) and (max-height:540px)").matches)
        screen.current?.scrollIntoView({ block: "start" });
    };
    align();
    window.addEventListener("orientationchange", align);
    return () => window.removeEventListener("orientationchange", align);
  }, [tv]);
  const [all, team] = [g.events, g.teams[stats]];
  const filtered = (replay ? all.filter((e) => e.tick <= f.tick) : all)
    .filter(
      (e) =>
        filter === "All events" ||
        (filter === "Goals"
          ? e.kind === "goal"
          : !["carry", "pass", "change", "takeaway", "boards"].includes(e.kind)),
    )
    .slice(-logCount)
    .reverse();
  const history = React.useMemo(() => (tab === "Career" ? careers(records) : []), [records, tab]);
  const selected = popup.startsWith("player:") ? +popup.split(":")[1] : -1;
  const prompt = g.prompt ? choices[g.prompt] : null;
  const tools = (
    <div className="game-tools row">
      <button
        className="primary"
        aria-label={paused ? "Resume" : "Pause"}
        onClick={() => pause(!paused)}
        disabled={over && !replay}
      >
        {paused ? <Play size={18} /> : <Pause size={18} />}
      </button>
      <button onClick={skip} aria-label="Next play" disabled={over && !replay}>
        <SkipForward size={18} />
      </button>
      <select
        aria-label="Game speed"
        value={mode}
        onChange={(e) => update(tv ? { pace: e.target.value } : { speed: e.target.value })}
      >
        {(tv
          ? ["Realistic", "Brisk", "Fast", "Instant"]
          : ["Slow", "Normal", "Fast", "Instant"]
        ).map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <button
        aria-label={replay ? "Return to live" : "Replay"}
        title={replay ? "Return to live" : "Replay"}
        disabled={!tape.frames.length}
        onClick={() => (replay ? live() : replayFrames(tape.frames))}
      >
        <RotateCcw size={17} />
        <span>{replay ? "Return to live" : "Replay"}</span>
      </button>
      {tv && (
        <>
          <select aria-label="Camera" value={camera} onChange={(e) => cam(e.target.value)}>
            {["Broadcast", "Seats", "On the ice"].map((section, i) => (
              <optgroup label={section} key={section}>
                {cameras
                  .filter(
                    (c) =>
                      i ===
                      (c.startsWith("Seat ")
                        ? 1
                        : c.includes(" #") || c.includes("goalie") || c === "Referee"
                          ? 2
                          : 0),
                  )
                  .map((c) => (
                    <option key={c}>{c}</option>
                  ))}
              </optgroup>
            ))}
          </select>
        </>
      )}
      {!tv && (
        <button aria-label="Full screen" onClick={full}>
          <Maximize2 size={17} />
        </button>
      )}
      <button
        aria-label="Mute voices"
        onClick={() => update({ audio: { ...p.audio, voice: p.audio.voice ? 0 : 0.88 } })}
      >
        {p.audio.voice ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>
      {!over && (
        <button
          aria-label={g.managed >= 0 ? g.teams[g.managed].abbr + " bench" : "Manager Mode"}
          title="Manager Mode"
          onClick={() => open("Manager Mode")}
        >
          <ClipboardList size={17} />
          <span>{g.managed >= 0 ? g.teams[g.managed].abbr + " bench" : "Manager Mode"}</span>
        </button>
      )}
    </div>
  );
  const playback = replay && (
    <div className="row">
      <input
        style={{ flex: 1 }}
        aria-label="Replay position"
        type="range"
        min="0"
        max={clips.length - 1}
        value={pos}
        onChange={(e) => seek(+e.target.value)}
      />
      <Segments
        label="Replay speed"
        values={["0.25×", "0.5×", "1×", "2×"]}
        value={rate}
        change={speed}
      />
    </div>
  );
  const decisionUi = prompt && !replay && (
    <div ref={decision} className="card decision row between" role="status">
      <div>
        <h3>
          {g.prompt} · {count}s
        </h3>
        <p>{prompt.detail}</p>
      </div>
      <div className="row">
        <button
          onClick={() => {
            g.prompt = "";
            change();
          }}
        >
          Keep current
        </button>
        <button
          className="primary"
          onClick={() => {
            coach(g, g.managed as Side, promptPatch(g, g.managed as Side));
            change();
          }}
        >
          {prompt.label}
        </button>
      </div>
    </div>
  );
  return (
    <div className="stack game">
      <div className="row between">
        <button className="subtle" onClick={() => go(where(slot))}>
          <ArrowLeft size={16} />
          {slot.seasonId ? "Schedule" : "Home"}
        </button>
        <Segments
          label="Watch"
          values={["Classic", "3D", "Radio"] as const}
          value={p.view}
          change={(view) => {
            warn("");
            update({ view });
          }}
        />
        <div className="row">
          {!slot.seasonId && (
            <button aria-label="Save game" onClick={() => open("Save game")}>
              <Save size={17} />
            </button>
          )}
          {!tv && (
            <button aria-label="Broadcast settings" onClick={() => show(true)}>
              <Settings2 size={18} />
            </button>
          )}
        </div>
      </div>
      {notice && (
        <div className="muted" role="status">
          {notice}
        </div>
      )}
      {!tv && (
        <>
          <div className="bug">
            {sides.map((s) => (
              <div className="side-score" key={s}>
                <Crest
                  name={g.teams[s].crest}
                  primary={g.teams[s].primary}
                  secondary={g.teams[s].secondary}
                  size={49}
                />
                <span>
                  <b>{g.teams[s].abbr}</b>
                  <small>{f.shots?.[s] ?? g.shots[s]} SOG</small>
                </span>
                <strong>{f.score[s]}</strong>
              </div>
            ))}
            <div className="time">
              <small>
                {replay
                  ? "Replay"
                  : over
                    ? "Final"
                    : g.phase === "shootout"
                      ? "Shootout"
                      : period(f.period)}{" "}
                · {(f.strength ?? g.strength).join(" v ")}
              </small>
              <b>{!replay && g.phase === "shootout" ? g.shootout.join(" – ") : clock(f.clock)}</b>
            </div>
          </div>
          {tools}
          {playback}
          {decisionUi}
          <Attempt f={f} g={g} />
        </>
      )}
      <div className={"watch " + (tv ? "tv" : "")}>
        <section className="stack">
          <div ref={screen} className={"picture " + (tv ? "arena" : "")}>
            {tv ? (
              <React.Suspense fallback={<div>Lighting the arena…</div>}>
                <Arena
                  frame={f}
                  teams={uniforms}
                  camera={camera}
                  quality={p.quality}
                  reduced={reduced}
                  onError={onFail}
                />
              </React.Suspense>
            ) : radio && !replay ? (
              <div className="radio">
                <Volume2 size={48} />
                <h2>Ice Radio</h2>
                <p>Jules & Mara · Live from {g.teams[1].city || g.teams[1].name}</p>
              </div>
            ) : (
              <Rink f={f} teams={uniforms} />
            )}
            {tv && (
              <Telecast
                {...{ g, f, camera, tools, playback, paused, replay, over, full, float, live, pip }}
                decision={decisionUi}
                settings={() => show(true)}
                captions={p.captions && !replay ? caption : ""}
                locked={settings || !!popup}
                automatic={automatic.current}
                backToDirector={() => cam("Director")}
              />
            )}
            {!tv && (p.captions || radio) && caption && !replay && (
              <div className="caption" aria-live="polite">
                {caption}
              </div>
            )}
            {!tv && !replay && (paused || g.phase === "intermission" || over) && (
              <div className="stamp">
                {over
                  ? g.teams[+(g.score[1] > g.score[0])].name + " win"
                  : paused
                    ? "Paused"
                    : "Intermission"}
              </div>
            )}
          </div>
          <div className="row between">
            <b>
              {replay
                ? "Replay"
                : g.phase === "final"
                  ? "Final"
                  : g.delayed
                    ? "Delayed penalty"
                    : g.offside >= 0
                      ? "Delayed offside"
                      : g.stoppage ||
                        (g.puck.owner < 0
                          ? "Loose puck"
                          : info(g, g.puck.owner).name +
                            " · " +
                            g.teams[+(g.puck.owner >= 20)].abbr)}
            </b>
            <small>Seed {g.seed}</small>
          </div>
          {!replay &&
            g.penalties.map((q, i) => (
              <div className="penalty" key={i}>
                {g.teams[q.side].abbr} · {info(g, q.i).name} · {q.reason} ·{" "}
                {q.waiting ? "Awaiting release" : q.queued ? "Queued" : clock(q.remaining)}
              </div>
            ))}
          {over && !replay && (
            <div className="stack card">
              <h2>Final recap</h2>
              <Scoring teams={g.teams} box={g} />
              <div className="row">
                {tape.highlights.length > 0 && (
                  <button onClick={() => replayFrames(tape.highlights.flat())}>Highlights</button>
                )}
                {!slot.seasonId && <button onClick={rematch}>Same matchup</button>}
                <button
                  className="primary"
                  onClick={() => go(slot.seasonId ? where(slot) : "/stats/game/" + g.id)}
                >
                  {slot.seasonId ? "Back to league" : "Box score"}
                </button>
              </div>
            </div>
          )}
          {!replay && <Score teams={g.teams} box={g} />}
          <div className="grid">
            {(replay
              ? sides.map((side) => f.players.filter((a) => a.side === side).map((a) => a.i))
              : g.active
            ).map((unit, s) => (
              <div className="card" key={s}>
                <h3>
                  {g.teams[s].abbr} ·{" "}
                  {replay ? (
                    "On ice"
                  ) : (
                    <>
                      Line {g.line[s] + 1} / Pair {g.pair[s] + 1}
                    </>
                  )}
                </h3>
                {unit.map((i) => (
                  <button
                    key={i}
                    disabled={replay}
                    className="link player"
                    onClick={() => open("player:" + i)}
                  >
                    <span>
                      #{info(g, i).number} {info(g, i).name}
                    </span>
                    <small>
                      {replay ? f.players.find((a) => a.i === i)?.action : g.players[i].intent}
                    </small>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </section>
        <section className="card feed">
          <div className="row between">
            <h3>Play-by-play</h3>
            <select aria-label="Feed" value={filter} onChange={(e) => setFilter(e.target.value)}>
              {["Key plays", "All events", "Goals"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          <div className="feed-body">
            {filtered.map((e, i) => (
              <div className={"event " + e.kind} key={i}>
                <small>
                  {period(e.period)} · {clock(e.clock)} {e.side >= 0 && g.teams[e.side].abbr}
                </small>
                <p>{e.text}</p>
              </div>
            ))}
            {filtered.length === logCount && (
              <button onClick={() => more(logCount + 100)}>Earlier plays</button>
            )}
          </div>
        </section>
      </div>
      {!replay && (
        <details open>
          <summary>Player stats</summary>
          <div className="row between">
            <Segments
              label="Team stats"
              values={g.teams.map((t) => t.name)}
              value={team.name}
              change={(name) => showStats(g.teams.findIndex((t) => t.name === name))}
            />
            <Segments
              label="Player totals"
              values={["Live", "Career"]}
              value={tab}
              change={select}
            />
          </div>
          <Totals
            rows={
              tab === "Live"
                ? team.players.slice(0, 20).map((p, i) => ({ p, v: g.stats[stats * 20 + i] }))
                : history.filter((x) => x.club === team.id)
            }
            select={(pl) => {
              const i = team.players.slice(0, 20).findIndex((p) => p.id === pl.id);
              if (i >= 0) open("player:" + (stats * 20 + i));
              else go("/stats/players/" + pl.id);
            }}
          />
        </details>
      )}
      {popup && (
        <Dialog title={selected >= 0 ? info(g, selected).name : popup} onClose={() => open("")}>
          {selected >= 0 ? (
            <>
              <b>{g.players[selected].trace}</b>
              <p>
                Energy {Math.round(100 * g.players[selected].energy)}% · Previous task{" "}
                {g.players[selected].memory} · Reaction {g.players[selected].reaction * 0.2} s
              </p>
              <p>
                {g.stats[selected].goals} goals · {g.stats[selected].assists} assists ·{" "}
                {clock(g.stats[selected].toi)} on ice
              </p>
              <button onClick={() => go("/stats/players/" + info(g, selected).id)}>
                Career stats
              </button>
            </>
          ) : popup === "Manager Mode" ? (
            <Bench g={g} season={!!slot.seasonId} prefs={p} update={update} changed={change} />
          ) : (
            <SaveName
              value={label}
              change={rename}
              save={(name) => {
                slot.label = name;
                change();
                open("");
                warn("Saved on this device.");
              }}
              load={() => go("/saves")}
            />
          )}
        </Dialog>
      )}
    </div>
  );
}
