import { canFloat } from "./floating";
import * as React from "react";
import {
  ChartNoAxesColumn,
  Eye,
  Headphones,
  Home,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Save,
  Tv,
  Armchair,
  Camera as CameraIcon,
} from "lucide-react";
import {
  BroadcastPanel,
  MorePanel,
  TransportBar,
  type MenuItem,
  type PanelName,
} from "@gumlark/blipit-tv";
import "./tv-controls.css";
import { remembered, switchView } from "./viewing";
import { Settings } from "./Settings";
import { SeatPicker, SeatBar } from "./SeatPicker";
import type { Prefs } from "./store";
import type { Game } from "@blipit/engine";
import { Crest } from "@blipit/sports-core/ui";

type Name = PanelName | "report";
export type Panel = Name | null;
export type TvControls = {
  game: Game;
  paused: boolean;
  over: boolean;
  replay: boolean;
  pause: () => void;
  skip: (() => void) | null;
  pregame: boolean;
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
const paces = ["Realistic", "Brisk", "Fast", "Instant"].map((value) => ({ value, label: value }));

// Keep slot identity stable while the clock, replay and active panel change.
// Only the hockey labels and the drawer relationship differ from Core.
const Controls = React.createContext({ replay: false, showQuick: true, panelId: "" });
function Bar(props: React.ComponentPropsWithoutRef<"div">) {
  return <div {...props} className={props.className + " transport"} />;
}
function QuickSelects(props: React.ComponentPropsWithoutRef<"div">) {
  const { showQuick } = React.useContext(Controls);
  return showQuick ? <div {...props} className={props.className + " tv-quick"} /> : null;
}
function SelectBox(props: React.ComponentPropsWithoutRef<"select">) {
  return (
    <select
      {...props}
      aria-label={props["aria-label"] === "Broadcast speed" ? "Game speed" : props["aria-label"]}
    />
  );
}
function IconButton(props: React.ComponentPropsWithoutRef<"button">) {
  const { replay, panelId } = React.useContext(Controls);
  const label = props["aria-label"];
  const name =
    label === "Replay the last play"
      ? replay
        ? "Return to live"
        : "Replay"
      : label === "Skip to the end of this play"
        ? replay
          ? "End replay"
          : "Next play"
        : label;
  return (
    <button
      {...props}
      title={name}
      aria-label={name}
      aria-controls={props["aria-expanded"] ? panelId : undefined}
    />
  );
}
const slots = { Bar, QuickSelects, SelectBox, IconButton };
export function TvMenu(props: TvControls & { locked: boolean }) {
  const {
    game: g,
    paused,
    over,
    replay,
    pause,
    skip,
    pregame,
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
    locked,
    full,
    fullscreen,
    pip,
    float,
    home,
    save,
    playback,
  } = props;
  const side = React.useRef<HTMLDivElement>(null);
  const opener = React.useRef<HTMLButtonElement | null>(null);
  const transport = React.useRef<HTMLDivElement>(null);
  const panelId = React.useId();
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
  const closeAnd = (action: () => void) => {
    close();
    action();
  };
  const leavePicture = (view: Prefs["view"]) => {
    close();
    if (document.fullscreenElement) void document.exitFullscreen()?.catch(() => {});
    update(switchView(p, view));
  };
  const shown = React.useRef<Panel>(null);
  React.useLayoutEffect(() => {
    if (!panel || shown.current === panel) return;
    // Core owns initial focus. Switching from More to another drawer keeps
    // that same panel mounted, so explicitly focus its new close action.
    const drawer = side.current?.querySelector<HTMLElement>(".blipit-panel");
    if (shown.current)
      drawer
        ?.querySelector<HTMLButtonElement>(":scope > header button")
        ?.focus({ preventScroll: true });
    if (drawer) drawer.scrollTop = 0;
  }, [panel]);
  React.useEffect(() => {
    if (!panel && shown.current) {
      // Touch browsers may never focus the launch button. The compact
      // layout hides the toolbar while a panel is open, too.
      const target = opener.current?.isConnected
        ? opener.current
        : transport.current?.querySelector<HTMLButtonElement>("button[aria-label=More]");
      target?.focus({ preventScroll: true });
      opener.current = null;
    }
    shown.current = panel;
  }, [panel]);
  React.useEffect(() => {
    // A keyboard user can open a dialog above a drawer without clicking
    // outside it first. Leave Escape and pointer input to the top layer.
    if (!panel || locked) return;
    const hide = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !(event.target instanceof Node && side.current?.contains(event.target))
      ) {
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
  }, [panel, setPanel, locked]);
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
      {paces.map(({ value, label }) => (
        <option key={value} value={value}>
          {label}
        </option>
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
  const more: MenuItem[] = [
    {
      kind: "choice",
      id: "watch",
      label: "Watch from",
      icon: <Tv />,
      value: source,
      note: seated
        ? "Look around from a seat in the stands"
        : person
          ? "Follow a player or official on the ice"
          : "Choose the picture separately from the announcers",
      options: [
        { value: "tv", label: "TV" },
        { value: "radio", label: "Radio" },
        { value: "seat", label: "A seat in the arena" },
        { value: "eyes", label: "A player or referee" },
        { value: "classic", label: "Classic" },
      ],
      onChange: watch,
    },
    {
      kind: "action",
      id: "seat",
      label: "Choose a seat",
      icon: <Armchair />,
      onPress: () => {
        if (!seated) choose(remembered(p, "seat", cameras));
        setPanel("seat");
      },
    },
    {
      kind: "action",
      id: "eyes",
      label: "Whose eyes",
      icon: <Eye />,
      onPress: () => setPanel("eyes"),
    },
    {
      kind: "action",
      id: "settings",
      label: "Announcers and sound",
      icon: <Headphones />,
      onPress: () => setPanel("settings"),
    },
    {
      kind: "action",
      id: "report",
      label: "Stats and play-by-play",
      icon: <ChartNoAxesColumn />,
      onPress: () => setPanel("report"),
    },
  ];
  if (save)
    more.push({ kind: "action", id: "save", label: "Save game", icon: <Save />, onPress: save });
  more.push({
    kind: "action",
    id: "home",
    label: save ? "Home" : "Schedule",
    icon: <Home />,
    onPress: home,
  });
  const finished = over && !replay;
  return (
    <>
      {panel && (
        <div id={panelId} className="tv-panel ice-drawer" data-panel={panel} ref={side}>
          <BroadcastPanel
            title={labels[panel]}
            closeLabel={"Close " + labels[panel].toLowerCase()}
            onClose={close}
          >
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
            {panel === "more" && <MorePanel items={more} onClose={close} />}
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
          </BroadcastPanel>
        </div>
      )}
      <div
        className="broadcast-controls"
        ref={transport}
        onClickCapture={(event) => {
          if (event.target instanceof Element) {
            const button = event.target.closest<HTMLButtonElement>(
              ".transport button[aria-expanded]",
            );
            if (button) opener.current = button;
          }
        }}
      >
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
            <button onClick={() => setPanel("eyes")}>Change person</button>
          </div>
        )}
        {!panel && !replay && camera === "Free" && (
          <button className="return-director" onClick={() => choose("Director")}>
            <CameraIcon size={17} />
            Return to Director
          </button>
        )}
        <div className="view-and-play">
          <Controls.Provider value={{ replay, panelId, showQuick: panel !== "settings" }}>
            <TransportBar
              slots={slots}
              playback={{
                paused,
                onPausedChange: pause,
                onSkip: skip,
                onReplay: canReplay || replay ? playReplay : null,
                pregame,
              }}
              settings={{ watching: "tv", pacing: p.pace, camera }}
              pacingOptions={paces}
              cameraOptions={cameras.map((value) => ({ value, label: value }))}
              onSettingsChange={({ pacing, camera: next }) => {
                if (pacing) update({ pace: pacing });
                if (next) choose(next);
              }}
              canManage={g.managed >= 0}
              gameOver={finished}
              openPanel={panel === "report" ? null : panel}
              onTogglePanel={(name) => setPanel(panel === name ? null : name)}
            />
          </Controls.Provider>
          {!panel && !replay && (
            <div className="view-actions" role="group" aria-label="View">
              {(pip || canFloat()) && (
                <button
                  type="button"
                  onClick={float}
                  aria-label="Pop out"
                  title="Pop out"
                  aria-pressed={pip}
                >
                  <PictureInPicture2 aria-hidden="true" />
                  <span>Pop out</span>
                </button>
              )}
              <button
                type="button"
                onClick={full}
                aria-label={fullscreen ? "Exit full screen" : "Full screen"}
                title={fullscreen ? "Exit full screen" : "Full screen"}
              >
                {fullscreen ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
                <span>{fullscreen ? "Exit full screen" : "Full screen"}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
