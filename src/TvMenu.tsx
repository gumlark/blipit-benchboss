import * as React from "react";
import {
  ClipboardList,
  ChartNoAxesColumn,
  Ellipsis,
  Eye,
  Headphones,
  Home,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  PictureInPicture2,
  RotateCcw,
  Save,
  Settings2,
  SkipForward,
  Tv,
  X,
  Armchair,
  Camera as CameraIcon,
} from "lucide-react";
import { remembered, switchView } from "./viewing";
import { Settings } from "./Settings";
import { SeatPicker, SeatBar } from "./SeatPicker";
import type { Prefs } from "./store";
import type { Game } from "@blipit/engine";
import { Crest } from "@blipit/sports-core/ui";

type Name = "more" | "manager" | "settings" | "eyes" | "seat" | "report";
export type Panel = Name | null;
export type TvControls = {
  game: Game;
  paused: boolean;
  over: boolean;
  replay: boolean;
  pause: () => void;
  skip: () => void;
  playReplay: () => void;
  canReplay: boolean;
  prefs: Prefs;
  update: (x: Partial<Prefs>) => void;
  camera: string;
  cameras: string[];
  choose: (camera: string) => void;
  manager: React.ReactNode;
  report: React.ReactNode;
  panel: Panel;
  setPanel: (panel: Panel) => void;
  fullscreen: boolean;
  full: () => void;
  pip: boolean;
  float: () => void;
  save?: () => void;
  home: () => void;
  playback: React.ReactNode;
};
const isPerson = (name: string) =>
  name.includes(" #") || name.endsWith("goalie") || name === "Referee";
export function TvMenu(props: TvControls) {
  const {
    game: g,
    paused,
    over,
    replay,
    pause,
    skip,
    playReplay,
    canReplay,
    prefs: p,
    update,
    camera,
    cameras,
    choose,
    manager,
    panel,
    setPanel,
    full,
    fullscreen,
    pip,
    float,
    home,
    save,
    playback,
  } = props;
  const side = React.useRef<HTMLElement>(null);
  const closer = React.useRef<HTMLButtonElement>(null);
  const opener = React.useRef<HTMLButtonElement | null>(null);
  const transport = React.useRef<HTMLDivElement>(null);
  const panelId = React.useId(),
    note = React.useId();
  const labels = {
    more: "More",
    report: "Stats and play-by-play",
    settings: "Broadcast settings",
    manager: g.managed >= 0 ? "Manager" : "Simulation",
    seat: "Seat map",
    eyes: "Whose eyes",
  };
  const seated = camera.startsWith("Seat");
  const person = isPerson(camera);
  const source = seated ? "seat" : person ? "eyes" : "tv";
  const close = () => setPanel(null);
  const toggle = (event: React.MouseEvent<HTMLButtonElement>, name: Name) => {
    opener.current = event.currentTarget;
    setPanel(panel === name ? null : name);
  };
  const closeAnd = (action: () => void) => {
    close();
    action();
  };
  const leavePicture = (view: Prefs["view"]) => {
    close();
    if (document.fullscreenElement) void document.exitFullscreen()?.catch(() => {});
    update(switchView(p, view));
  };
  const shown = React.useRef(false);
  React.useLayoutEffect(() => {
    if (panel) {
      shown.current = true;
      closer.current?.focus({ preventScroll: true });
      if (side.current) side.current.scrollTop = 0;
    } else if (shown.current) {
      shown.current = false;
      const target = opener.current?.isConnected
        ? opener.current
        : transport.current?.querySelector<HTMLButtonElement>("button[aria-label=More]");
      target?.focus({ preventScroll: true });
    }
  }, [panel]);
  React.useEffect(() => {
    if (!panel) return;
    const hide = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setPanel(null);
      }
    };
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !side.current?.contains(target) &&
        !transport.current?.contains(target)
      )
        setPanel(null);
    };
    window.addEventListener("keydown", hide, true);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      window.removeEventListener("keydown", hide, true);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [panel, setPanel]);
  const cameraField = (
    <select aria-label="Camera" value={camera} onChange={(e) => choose(e.target.value)}>
      {["Broadcast", "Seats", "On the ice"].map((label, i) => (
        <optgroup label={label} key={i}>
          {cameras
            .filter((c) => i === (c.startsWith("Seat") ? 1 : isPerson(c) ? 2 : 0))
            .map((c) => (
              <option key={c}>{c}</option>
            ))}
        </optgroup>
      ))}
    </select>
  );
  const speed = (
    <select
      aria-label="Game speed"
      value={p.pace}
      onChange={(e) => update({ pace: e.target.value })}
    >
      {["Realistic", "Brisk", "Fast", "Instant"].map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
  const watch = (v: string) => {
    if (v === "radio" || v === "classic") {
      leavePicture(v === "radio" ? "Radio" : "Classic");
      return;
    }
    if (v === "tv") {
      choose(remembered(p, "tv", cameras));
      return;
    }
    choose(remembered(p, v === "seat" ? "seat" : "eyes", cameras));
    setPanel(v === "seat" ? "seat" : "eyes");
  };
  const panelButton = (name: Name, icon: React.ReactNode, text = false) => (
    <button
      aria-label={labels[name]}
      aria-expanded={panel === name}
      aria-controls={panel === name ? panelId : undefined}
      title={labels[name]}
      onClick={(e) => toggle(e, name)}
    >
      {icon}
      {text && <span>{labels[name]}</span>}
    </button>
  );
  const reduce = paused ? "Resume" : "Pause";
  return (
    <>
      {panel && (
        <section
          role="region"
          aria-label={labels[panel]}
          id={panelId}
          className="tv-panel"
          data-panel={panel}
          ref={side}
        >
          <header>
            <h2>{labels[panel]}</h2>
            <button
              aria-label={"Close " + labels[panel].toLowerCase()}
              ref={closer}
              onClick={close}
            >
              <X size={20} />
            </button>
          </header>
          {panel === "settings" && (
            <Settings
              prefs={p}
              update={update}
              transport={
                <>
                  <label className="tv-choice">Speed{speed}</label>
                  <label className="tv-choice">Camera{cameraField}</label>
                </>
              }
            />
          )}
          {panel === "report" && props.report}
          {panel === "manager" && <div className="tv-bench">{manager}</div>}
          {panel === "more" && (
            <div className="tv-list" data-testid="broadcast-more">
              <label className="watch-from">
                <Tv />
                <span>
                  Watch from
                  <small id={note}>
                    {seated
                      ? "Look around from a seat in the stands"
                      : person
                        ? "Follow a player or official on the ice"
                        : "Choose the picture separately from the announcers"}
                  </small>
                </span>
                <select
                  aria-label="Watch from"
                  aria-describedby={note}
                  value={source}
                  onChange={(e) => watch(e.target.value)}
                >
                  <option value="tv">TV</option>
                  <option value="radio">Radio</option>
                  <option value="seat">A seat in the arena</option>
                  <option value="eyes">A player or referee</option>
                  <option value="classic">Classic</option>
                </select>
              </label>
              <button
                onClick={() => {
                  if (!seated) choose(remembered(p, "seat", cameras));
                  setPanel("seat");
                }}
              >
                <Armchair />
                Choose a seat
              </button>
              <button onClick={() => setPanel("eyes")}>
                <Eye />
                Whose eyes
              </button>
              <button onClick={() => setPanel("settings")}>
                <Headphones />
                Announcers and sound
              </button>
              <button onClick={() => setPanel("report")}>
                <ChartNoAxesColumn />
                Stats and play-by-play
              </button>
              <button onClick={() => closeAnd(full)}>
                {fullscreen ? <Minimize2 /> : <Maximize2 />}
                {fullscreen ? "Exit full screen" : "Full screen"}
              </button>
              <button aria-pressed={pip} onClick={() => closeAnd(float)}>
                <PictureInPicture2 />
                Picture in Picture
              </button>
              {save && (
                <button onClick={() => closeAnd(save)}>
                  <Save />
                  Save game
                </button>
              )}
              <button onClick={() => closeAnd(home)}>
                <Home />
                {save ? "Home" : "Schedule"}
              </button>
            </div>
          )}
          {panel === "seat" && <SeatPicker camera={camera} choose={choose} />}
          {panel === "eyes" && (
            <div className="tv-list">
              {cameras
                .filter((c) => isPerson(c) && !c.includes(" #"))
                .map((c) => (
                  <button
                    key={c}
                    onClick={() => closeAnd(() => choose(c))}
                    aria-pressed={c === camera}
                  >
                    <Eye />
                    {c}
                  </button>
                ))}
              {g.teams.map((t, s) => (
                <React.Fragment key={t.id}>
                  <h3>
                    {t.city} {t.name}
                  </h3>
                  {t.players.slice(0, 20).map((athlete, i) => {
                    const choice = cameras.filter((c) => c.includes(" #"))[s * 20 + i];
                    return (
                      <button
                        key={athlete.id}
                        aria-pressed={choice === camera}
                        onClick={() => closeAnd(() => choose(choice))}
                      >
                        <Crest
                          name={t.crest}
                          primary={t.primary}
                          secondary={t.secondary}
                          size={24}
                        />
                        <span>
                          #{athlete.number} {athlete.name}
                          <small>
                            {athlete.position} ·{" "}
                            {g.active[s].includes(s * 20 + i) ? "On the ice" : "Off ice"}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          )}
        </section>
      )}
      <div className="broadcast-controls" ref={transport}>
        {playback}
        {!panel && !replay && seated && (
          <SeatBar
            camera={camera}
            open={() => {
              opener.current = null;
              setPanel("seat");
            }}
            exit={() => choose("Director")}
          />
        )}
        {!panel && !replay && person && (
          <div className="return-director">
            <button onClick={() => choose("Director")}>Return to Director</button>
            <button onClick={(e) => toggle(e, "eyes")}>Change person</button>
          </div>
        )}
        {!panel && !replay && camera === "Free" && (
          <button className="return-director" onClick={() => choose("Director")}>
            <CameraIcon size={17} />
            Return to Director
          </button>
        )}
        <div
          className="transport"
          role="toolbar"
          aria-label="Broadcast controls"
          data-testid="broadcast-transport"
        >
          <button aria-label={reduce} title={reduce} onClick={pause} disabled={over && !replay}>
            {paused ? <Play /> : <Pause />}
          </button>
          <button
            aria-label="Next play"
            title="Next play"
            disabled={over && !replay}
            onClick={skip}
          >
            <SkipForward />
          </button>
          <button
            aria-label={replay ? "Return to live" : "Replay"}
            title={replay ? "Return to live" : "Replay"}
            disabled={!canReplay && !replay}
            onClick={playReplay}
          >
            <RotateCcw />
          </button>
          {panel !== "settings" && (
            <div className="tv-quick">
              {speed}
              {cameraField}
            </div>
          )}
          {panelButton("manager", <ClipboardList />, true)}
          {panelButton("settings", <Settings2 />)}
          {panelButton("more", <Ellipsis />)}
        </div>
      </div>
    </>
  );
}
