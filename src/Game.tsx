import type { Panel } from "./TvMenu";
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
  info,
  frame,
  sides,
  type Frame,
  type Box,
  type Game,
  type Side,
} from "@blipit/engine";
import { BroadcastReport } from "./BroadcastReport";
import { useOpening } from "./Opening";
import { eligible } from "./warmup";
import { scoreContext, eventLabel } from "./scoreContext";
import { Highlights } from "./Highlights";
import {
  captureReplay,
  newTape,
  attemptRole,
  replayCursor,
  crossingGoal,
  playbackRate,
} from "./replay";
import { createBooth } from "@blipit/broadcast";
import { restoreCamera, switchCamera, switchView, replayView } from "./viewing";
import { cameraChoices, replayAngle } from "@blipit/scene3d/cameras";
import { toggleVoice } from "./channelLevels";
import { useUpdateMoment } from "./Updates";
import { ReplayBar, useFullscreen, useShortcuts } from "@gumlark/blipit-tv";
import { SeatBinoculars } from "./SeatPicker";
import { clock, useOutOfSight } from "@blipit/sports-core/playback";
import { Crest, SaveName, Dialog, Segments, useMediaQuery } from "@blipit/sports-core/ui";
import { Rink } from "./Board";
import { period, Scoring, Score } from "./Records";
import { LiveStats, PlayerDetails, previousTotals, type Scope } from "./LiveStats";
import { answerDecision, Bench, choices, ManagerDecision } from "./Coach";
import { requestDecisionAlert } from "./decisionAlerts";
import type { RecordGame, Slot, Prefs } from "./store";
type RinkProps = React.ComponentProps<typeof import("@blipit/scene3d").Arena>;
let loaded: typeof import("@blipit/scene3d") | undefined;
async function loadRink() {
  // Do not let a known offline miss poison the browser module map. The next
  // 3D selection should work immediately after reconnecting and downloading.
  if (!loaded && !navigator.onLine && import.meta.env.PROD) {
    const cache = await caches.open("ice-arena-v1");
    const keys = await cache.keys();
    for (const chunk of ["arena", "three"]) {
      if (!keys.some((k) => new URL(k.url).pathname.startsWith("/assets/" + chunk + "-")))
        throw Error("Missing offline 3D files");
    }
  }
  return (loaded ??= await import("@blipit/scene3d"));
}
function useTelecastFrame(frame: Frame, tv: boolean) {
  const last = React.useRef(frame);
  const [held, hold] = React.useState<{ before: Frame; after: Frame }>();
  React.useLayoutEffect(() => {
    const before = last.current;
    last.current = frame;
    if (!tv || !crossingGoal(before, frame)) return;
    hold({ before, after: frame });
    // A lost or suspended canvas must not keep a paused score hidden.
    const fallback = setTimeout(() => hold(undefined), 300);
    return () => {
      clearTimeout(fallback);
      hold(undefined);
    };
  }, [frame, tv]);
  const onGoalLine = React.useCallback((shown: Frame) => {
    hold((current) => (current?.after === shown ? undefined : current));
  }, []);
  return { graphic: held?.after === frame ? held.before : frame, onGoalLine };
}

function Arena(props: RinkProps) {
  const [scene, setScene] = React.useState(loaded);
  const fail = props.onError;
  React.useEffect(() => {
    if (scene) return;
    let active = true;
    void loadRink().then(
      (m) => {
        if (active) setScene(m);
      },
      () => {
        if (active) fail("Download 3D in Settings when online.");
      },
    );
    return () => {
      active = false;
    };
  }, [scene, fail]);
  return scene ? <scene.Arena {...props} /> : <div role="status">Lighting the arena…</div>;
}
type Props = {
  slot: Slot;
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
  go: (path: string) => void;
  save: (slot: Slot, explicit?: boolean, conflict?: (message: string) => void) => Promise<boolean>;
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
const canAdvance = (g: Game) => g.phase !== "final" && !g.prompt;
const rates = [2, 1, 0.5, 0.25].map((value) => ({ value, label: value + "x" }));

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
    [saving, setSaving] = React.useState(false),
    [saveError, setSaveError] = React.useState(""),
    [label, rename] = React.useState(slot.label);
  const [liveCamera, setLiveCamera] = React.useState(() =>
      restoreCamera(p, cameraChoices(g.teams)),
    ),
    [replayCamera, setReplayCamera] = React.useState("Director"),
    [caption, say] = React.useState(""),
    [count, second] = React.useState(10),
    [stats, showStats] = React.useState<Side>(0),
    [filter, setFilter] = React.useState("Key plays");
  const [scrub, resetCursor] = React.useReducer((n: number) => n + 1, 0);
  const [pos, seek] = React.useState(0),
    [chapter, setChapter] = React.useState<number | null>(null),
    [clips, showClips] = React.useState<Frame[]>([]),
    [rate, speed] = React.useState("1×"),
    [pip, pop] = React.useState(false);
  const [view, setFrame] = React.useState(() => frame(g)),
    [logCount, more] = React.useState(60);
  const [tape] = React.useState(newTape),
    [booth] = React.useState(() => createBooth(say));
  const uniforms = React.useMemo(() => matchUniforms(g.teams), [g.teams]);
  const [camera, setCamera] = clips.length
    ? ([replayCamera, setReplayCamera] as const)
    : ([liveCamera, setLiveCamera] as const);
  const cam = (next: string) => {
    setCamera(next);
    if (!clips.length) update(switchCamera(p, next));
  };
  const cameras = React.useMemo(() => cameraChoices(g.teams, camera), [g.teams, camera]);
  const [panel, setPanel] = React.useState<Panel>(null);
  const [hidden, hide] = React.useState(document.hidden);
  const screen = React.useRef<HTMLDivElement>(null);
  const last = React.useRef({ save, slot, done, prefs: p }),
    [tab, select] = React.useState<Scope>("Live");
  last.current = { save, slot, done, prefs: p };
  const replay = clips.length > 0,
    f = clips[pos] ?? view;
  const tv = p.view === "3D",
    radio = p.view === "Radio",
    mode = tv ? p.pace : p.speed,
    instant = mode === "Instant";
  const { graphic, onGoalLine } = useTelecastFrame(f, tv);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)") || p.reduced;
  React.useEffect(() => {
    if (!tv) setPanel(null);
  }, [tv]);
  const decision = React.useRef<HTMLDivElement>(null);
  const unseen = useOutOfSight(decision, !!g.prompt && !replay);
  const automatic = React.useRef(false);
  const pendingGoal = React.useRef<number | null>(null);
  const gamePage = React.useRef<HTMLDivElement>(null);
  const { active: expanded, fillsViewport, toggle: full } = useFullscreen(tv ? screen : gamePage);
  const updating = useUpdateMoment(
    settings || popup || panel || expanded || replay
      ? "hidden"
      : g.prompt
        ? "decision"
        : over
          ? "over"
          : !g.tick && !paused
            ? "opening"
            : paused || g.phase !== "play"
              ? "break"
              : "play",
  );
  const blocked =
    updating ||
    paused ||
    (tv && !!panel && (!!g.prompt || panel === "manager")) ||
    !!popup ||
    settings ||
    (hidden && !radio && !pip);
  const change = React.useCallback(() => {
    setFrame(frame(g));
    last.current.save(slot);
  }, [g, slot]);
  const pausedBeforeReplay = React.useRef(false);
  const highlightsButton = React.useRef<HTMLButtonElement>(null);
  const selectChapter = (i: number) => {
    setChapter(i);
    showClips(tape.highlights[i]);
    resetCursor();
    seek(0);
  };
  const live = () => {
    automatic.current = false;
    pendingGoal.current = null;
    if (replay) pause(pausedBeforeReplay.current);
    showClips([]);
    if (chapter !== null) {
      setChapter(null);
      requestAnimationFrame(() => highlightsButton.current?.focus());
    }
    seek(0);
  };
  const replayFrames = (frames: Frame[]) => {
    pendingGoal.current = null;
    if (frames.length) {
      if (!replay) {
        pausedBeforeReplay.current = paused;
        setReplayCamera(replayView(liveCamera));
      }
      showClips(frames.slice());
      seek(0);
      pause(false);
    }
  };
  const nextCamera = () => {
    if (camera.startsWith("Seat")) {
      screen.current
        ?.querySelector("canvas")
        ?.dispatchEvent(new CustomEvent("seat-aim", { detail: "screen" }));
      return;
    }
    const people = cameras.filter(
      (c) => c.includes(" #") || c.endsWith("goalie") || c === "Referee",
    );
    const list = people.includes(camera) ? people : cameras;
    cam(list[(list.indexOf(camera) + 1) % list.length]);
  };
  const onFail = React.useCallback(
    (msg: string) => {
      warn("3D unavailable. " + msg);
      update(switchView(last.current.prefs, "Classic"));
    },
    [update],
  );
  const previousView = React.useRef(tv);
  React.useEffect(() => {
    if (previousView.current !== tv) {
      const leaving = previousView.current ? screen.current : gamePage.current;
      if (fillsViewport) full();
      else if (leaving && document.fullscreenElement === leaving)
        void document.exitFullscreen().catch(() => warn("Exit full screen to see the new view."));
    }
    previousView.current = tv;
  }, [tv, fillsViewport, full]);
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
    let timeout: number | undefined;
    let opening: HTMLVideoElement | undefined;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      const canvas = screen.current?.querySelector("canvas");
      if (!canvas || !document.pictureInPictureEnabled) throw Error();
      if (floatingVideo.current) return;
      const video = document.createElement("video"),
        stream = canvas.captureStream(30);
      opening = video;
      floatingVideo.current = video;
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.onleavepictureinpicture = () => {
        pop(false);
        releaseVideo();
      };
      // An idle WebGL canvas has no new frame to deliver until invalidated.
      video.playsInline = true;
      const ready = video.play();
      (stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined)?.requestFrame?.();
      canvas.dispatchEvent(new Event("capture-frame"));
      const deadline = new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(new Error("No video frame")), 4200);
      });
      await Promise.race([ready, deadline]);
      if (video !== floatingVideo.current) return;
      await Promise.race([video.requestPictureInPicture(), deadline]);
      if (floatingVideo.current === video) pop(true);
    } catch {
      if (opening && floatingVideo.current !== opening) return;
      releaseVideo();
      warn("Picture-in-Picture needs a supported browser and an active 3D picture.");
    } finally {
      window.clearTimeout(timeout);
    }
  };
  const savedAt = React.useRef(g.tick);
  React.useEffect(() => {
    if (paused && !replay && g.phase !== "final") {
      savedAt.current = g.tick;
      void last.current.save(slot);
    }
  }, [paused, replay, g, slot]);
  const run = (n: number, skip = false) => {
    // A queued shortcut can still hold the previous render's callback.
    if (!canAdvance(g)) return;
    if (skip) booth.skip();
    let replayGoal = false;
    const eligible = tv && p.replays && !instant && !skip && mode !== "Fast" && !reduced;
    if (!eligible) pendingGoal.current = null;
    for (let i = 0; i < n && g.phase !== "final"; i++) {
      const before = g.events.length;
      step(g);
      const events = g.events.slice(before);
      const goal = events.some((e) => e.kind === "goal");
      captureReplay(tape, frame(g), goal);
      if (!instant && !skip) for (const e of events) booth.play(e, g);
      if (trigger(g, p)) {
        second(10);
        break;
      }
      // Leave the live score and scorer on screen for the start of the
      // celebration. Use match ticks so pausing also pauses the lead-in.
      if (eligible && goal) pendingGoal.current = g.tick;
      if (
        pendingGoal.current !== null &&
        (g.tick - pendingGoal.current >= 7 || events.some((event) => event.kind === "final"))
      ) {
        pendingGoal.current = null;
        replayGoal = true;
        break;
      }
      if (skip && events.some((e) => !["boards", "carry", "change"].includes(e.kind))) break;
    }
    setFrame(frame(g));
    if (g.phase === "final") done(box(g));
    else if (g.prompt || g.phase !== "play" || g.tick - savedAt.current >= 25) {
      savedAt.current = g.tick;
      save(slot);
    }
    if (replayGoal) {
      automatic.current = true;
      replayFrames(tape.frames);
    }
  };
  // Start the booth once. Changing speeds later must not replay the first call.
  const startBooth = React.useEffectEvent(() => {
    if (g.phase === "final") return;
    booth.unlock();
    if (!g.tick) {
      booth.configure({ ...p.audio, speed: speedMap[mode], fast: mode === "Fast" });
      if (!instant && !eligible(g, p.view, mode)) booth.play(g.events[0], g);
    }
  });
  React.useEffect(() => {
    const visibility = () => {
      hide(document.hidden);
      if (document.hidden && g.phase !== "final") last.current.save(slot);
    };
    const unlock = () => booth.unlock();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", visibility);
    window.addEventListener("pointerdown", unlock);
    startBooth();
    return () => {
      if (g.phase !== "final") last.current.save(slot);
      booth.dispose();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", visibility);
      window.removeEventListener("pointerdown", unlock);
    };
  }, [g, slot, booth]);
  const beforePuckDrop = !g.tick;
  React.useEffect(() => {
    booth.configure({
      ...p.audio,
      amongCrowd: tv && !replay && camera.startsWith("Seat "),
      fast: mode === "Fast",
      speed: speedMap[mode],
    });
    booth.pause(
      blocked || instant || (replay && !automatic.current) || (beforePuckDrop && tv && !!panel),
    );
  }, [p, booth, tv, camera, mode, blocked, instant, replay, panel, beforePuckDrop]);
  const opening = useOpening({
    game: g,
    frame: view,
    view: p.view,
    camera,
    speed: mode,
    blocked: blocked || (tv && !!panel),
    quiet: p.audio.mode === "Off",
    reduced,
    booth,
    screen,
  });
  // Leaving a replay never advances the game underneath it. A pending
  // decision or a final score only blocks skipping through live play.
  const skip = opening.active
    ? opening.skip
    : replay
      ? live
      : canAdvance(g)
        ? () => run(225, true)
        : null;
  React.useEffect(() => {
    if (g.prompt) booth.chime();
  }, [booth, g.prompt]);
  React.useEffect(() => {
    const { prompt, tick, managed } = g;
    if (!prompt || !p.alerts || managed === -1) return;
    const decision = choices[prompt];
    return requestDecisionAlert(g, decision.label + ". " + decision.detail, (accept) => {
      if (answerDecision(g, managed as Side, prompt, tick, accept)) {
        change();
      } else if (g.prompt === prompt) warn("The bench changed. Answer this decision in the game.");
    });
  }, [g, g.prompt, g.managed, p.alerts, change]);
  const advance = React.useEffectEvent(run);
  const replayStart = React.useEffectEvent(() => pos);
  const endClip = React.useEffectEvent(() => {
    if (chapter !== null && chapter + 1 < tape.highlights.length) selectChapter(chapter + 1);
    else live();
  });
  React.useEffect(() => {
    if (blocked || opening.active) return;
    if (replay) {
      // Restart the time origin after a scrub, pause, chapter or rate change.
      // Advancing the displayed frame alone must not restart the clock.
      const pace = playbackRate(rate, chapter);
      const cursor = replayCursor(replayStart(), clips.length, pace, performance.now());
      const id = setInterval(() => {
        const frame = cursor(performance.now());
        if (frame < clips.length) seek(frame);
        else endClip();
      }, 200 / pace);
      return () => clearInterval(id);
    }
    if (over) return;
    if (g.prompt) {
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
        // The official has stopped the game clock. Give the live TV
        // call two seconds before the lineup, without changing simulation ticks.
        const readingCall =
          tv &&
          mode === "Realistic" &&
          !reduced &&
          liveCamera === "Director" &&
          view.infraction !== undefined;
        owed += (Math.min(5000, now - before) * (readingCall ? 2 : fps)) / 1000;
        before = now;
        const n = instant ? 750 : Math.floor(owed);
        if (n > 0 && canAdvance(g)) {
          owed -= n;
          advance(n);
        }
      },
      instant ? 8 : Math.min(100, 1000 / fps),
    );
    return () => clearInterval(id);
  }, [
    g,
    instant,
    change,
    unseen,
    blocked,
    replay,
    over,
    g.prompt,
    count,
    hidden,
    mode,
    scrub,
    rate,
    clips,
    p.disabled,
    tv,
    reduced,
    liveCamera,
    view.infraction,
    opening.active,
    chapter,
  ]);
  useShortcuts(p.keys && !panel && !updating && !popup && !settings, {
    k: over && !replay ? null : () => pause((x) => !x),
    n: skip,
    r: replay ? live : tape.frames.length ? () => replayFrames(tape.frames) : null,
    c: tv ? nextCamera : null,
    f: full,
    escape: panel || expanded || !replay ? null : live,
  });
  React.useEffect(() => {
    if (!tv) return;
    // On short landscape screens the sticky masthead and the complete
    // score-to-transport range must fit together, even after a rotation.
    const header = document.querySelector(".sports-header");
    let request = 0;
    const align = () => {
      cancelAnimationFrame(request);
      request = requestAnimationFrame(() => {
        const element = screen.current;
        if (
          !element ||
          expanded ||
          !matchMedia("(orientation: landscape) and (max-height:760px)").matches
        )
          return;
        const height = header?.getBoundingClientRect().height ?? 0;
        element.style.setProperty("--header-height", height + "px");
        const box = element.getBoundingClientRect();
        if (box.top < height || box.bottom > innerHeight - 4)
          window.scrollBy({ top: box.top - height - 8, behavior: "instant" });
      });
    };
    align();
    window.addEventListener("resize", align);
    document.addEventListener("fullscreenchange", align);
    return () => {
      cancelAnimationFrame(request);
      window.removeEventListener("resize", align);
      document.removeEventListener("fullscreenchange", align);
    };
  }, [tv, expanded]);
  const strength = scoreContext(f, g, over && !replay);
  const all = g.events;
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
  const selected = popup.startsWith("player:") ? +popup.split(":")[1] : -1;
  const showHistory = tab === "Career" || selected >= 0;
  const previous = React.useMemo(
    () => (showHistory ? previousTotals(records, g.id) : undefined),
    [records, g.id, showHistory],
  );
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
      <button
        onClick={skip ?? undefined}
        aria-label={opening.active ? "Skip the introductions" : replay ? "End replay" : "Next play"}
        disabled={!skip}
      >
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
      {!tv && (
        <button aria-label={expanded ? "Exit full screen" : "Full screen"} onClick={full}>
          <Maximize2 size={17} />
        </button>
      )}
      <button
        aria-label="Mute voices"
        aria-pressed={p.audio.voice === 0}
        onClick={() => update({ audio: toggleVoice(p.audio) })}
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
  const playback =
    chapter !== null ? (
      <Highlights
        g={g}
        clip={clips}
        index={chapter}
        total={tape.highlights.length}
        select={selectChapter}
        done={live}
      />
    ) : (
      replay && (
        <ReplayBar
          replay={{
            position: pos / Math.max(1, clips.length - 1),
            onSeek: (fraction) => {
              seek(Math.round(fraction * (clips.length - 1)));
              resetCursor();
            },
            rate: parseFloat(rate),
            onRateChange: (next) => speed(next + "×"),
            onExit: live,
          }}
          rates={rates}
        />
      )
    );
  const decisionUi = prompt && !replay && (
    <ManagerDecision
      key={g.prompt}
      g={g}
      decision={decision}
      count={count}
      held={blocked || hidden || unseen}
      change={change}
    />
  );
  return (
    <div ref={gamePage} className="stack game" data-fill={!tv && fillsViewport}>
      <div className="row between">
        <button
          className="subtle"
          onClick={() => go(slot.seasonId ? where(slot) + "/schedule" : "/")}
        >
          <ArrowLeft size={16} />
          {slot.seasonId ? "Schedule" : "Home"}
        </button>
        <Segments
          label="Watch"
          values={["Classic", "3D", "Radio"] as const}
          value={p.view}
          change={(view) => {
            warn("");
            update(switchView(p, view));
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
                      ? "SO"
                      : period(f.period)}{" "}
                {strength && (
                  <span className="manpower">
                    <span aria-hidden="true"> · </span>
                    {strength}
                  </span>
                )}
              </small>
              <b>{f.attempts ? f.shootout?.join(" – ") : clock(f.clock)}</b>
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
          <div
            ref={screen}
            data-fill={tv && fillsViewport}
            className={"picture " + (tv ? "arena" : "")}
          >
            {tv ? (
              <Arena
                frame={opening.active ? opening.frame : f}
                warmup={opening.warmup}
                replayStation={replay ? replayAngle(clips, pos) : undefined}
                teams={uniforms}
                camera={camera}
                quality={p.quality}
                lighting={p.lighting}
                onGoalLine={onGoalLine}
                reduced={reduced}
                onError={onFail}
              />
            ) : radio && !replay ? (
              <div className="radio">
                <Volume2 size={48} />
                <h2>Ice Radio</h2>
                {opening.card}
                <p>Jules & Mara · Live from {g.teams[1].city || g.teams[1].name}</p>
              </div>
            ) : (
              <Rink f={f} teams={uniforms} />
            )}
            {tv && <SeatBinoculars arena={screen} />}
            {tv && (
              <Telecast
                {...{ g, camera, paused, replay, live }}
                f={graphic}
                over={over && graphic === f}
                opening={opening.card}
                menu={{
                  game: g,
                  paused,
                  over,
                  replay,
                  pause: () => pause(!paused),
                  skip,
                  pregame: opening.active,
                  playReplay: () => (replay ? live() : replayFrames(tape.frames)),
                  canReplay: tape.frames.length > 0,
                  prefs: p,
                  update,
                  camera,
                  cameras,
                  choose: cam,
                  report: <BroadcastReport game={g} frame={graphic} replay={replay} />,
                  manager: (
                    <Bench
                      g={g}
                      season={!!slot.seasonId}
                      prefs={p}
                      update={update}
                      changed={change}
                    />
                  ),
                  panel,
                  setPanel,
                  fullscreen: expanded,
                  full,
                  float,
                  pip,
                  save: slot.seasonId ? undefined : () => open("Save game"),
                  home: () => go(where(slot)),
                  playback,
                }}
                decision={decisionUi}
                captions={p.captions && (!replay || automatic.current) ? caption : ""}
                locked={settings || !!popup}
                automatic={automatic.current}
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
                      : g.stoppage === "Goal · center ice"
                        ? "Goal · Faceoff at center ice"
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
                  <button
                    ref={highlightsButton}
                    onClick={() => {
                      replayFrames(tape.highlights[0]);
                      setReplayCamera("Director");
                      setChapter(0);
                    }}
                  >
                    Highlights
                  </button>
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
                  {f.approach ? (
                    f.approach.shooter < 20 === (s === 0) ? (
                      "Shooter"
                    ) : (
                      "Goalie"
                    )
                  ) : replay ? (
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
                      {f.approach
                        ? attemptRole(f.approach, i)
                        : replay
                          ? f.players.find((a) => a.i === i)?.action
                          : g.players[i].intent}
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
          <div className="feed-body" role="region" aria-label="Play-by-play events" tabIndex={0}>
            {filtered.map((e, i) => (
              <div className={"event " + e.kind} key={i}>
                <small>
                  {period(e.period)} · {clock(e.clock)} {e.side >= 0 && g.teams[e.side].abbr}
                </small>
                <p>{eventLabel(g, e)}</p>
              </div>
            ))}
            {filtered.length === logCount && (
              <button onClick={() => more(logCount + 100)}>Earlier plays</button>
            )}
          </div>
        </section>
      </div>
      {!replay && (
        <LiveStats
          game={g}
          side={stats}
          changeSide={showStats}
          scope={tab}
          changeScope={select}
          previous={previous}
          onPlayer={(i) => open("player:" + i)}
        />
      )}
      {popup && (
        <Dialog title={selected >= 0 ? info(g, selected).name : popup} onClose={() => open("")}>
          {selected >= 0 ? (
            <>
              <PlayerDetails game={g} index={selected} initial={tab} previous={previous} />
              <div className="row between">
                <button onClick={() => open("")}>{over ? "Back to recap" : "Back to game"}</button>
                {over && (
                  <button onClick={() => go("/stats/players/" + info(g, selected).id)}>
                    Career stats
                  </button>
                )}
              </div>
            </>
          ) : popup === "Manager Mode" ? (
            <Bench g={g} season={!!slot.seasonId} prefs={p} update={update} changed={change} />
          ) : (
            <>
              <SaveName
                value={label}
                change={rename}
                busy={saving}
                save={async (name) => {
                  const previous = slot.label;
                  slot.label = name;
                  setSaveError("");
                  warn("");
                  setSaving(true);
                  let conflict = "";
                  const written = await save(slot, true, (message) => {
                    conflict = message;
                  });
                  setSaving(false);
                  if (!written) {
                    slot.label = previous;
                    setSaveError(
                      conflict ||
                        "Save failed. Free some space and try again. Your name is still here.",
                    );
                    return;
                  }
                  open((current) => (current === "Save game" ? "" : current));
                  warn("Saved on this device.");
                }}
                load={() => go("/saves")}
              />
              {saveError && (
                <p role="alert" className="danger">
                  {saveError}
                </p>
              )}
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}
