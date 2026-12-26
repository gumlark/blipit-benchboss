import * as React from "react";
import { createRoot } from "react-dom/client";
import {
  Play,
  BookOpen,
  Users,
  ChevronRight,
  ChartNoAxesCombined,
  Trophy,
  FolderOpen,
  ArrowRight,
  Shuffle,
  Dices,
  ArrowLeftRight,
  Settings2,
} from "lucide-react";
import StudioIntro from "@blipit/sports-core/studio";
import {
  AppHeader,
  VolumeRow,
  Dialog,
  Pick,
  Segments,
  TeamBadge,
  Toggle,
} from "@blipit/sports-core/ui";
import { clock } from "@blipit/sports-core/playback";
import {
  makeLeague,
  matchUniforms,
  finalize,
  type Team,
  type Season,
  type Box,
} from "@blipit/league";
import { start, type Game } from "@blipit/engine";
import {
  openStore,
  readPrefs,
  writePrefs,
  remember,
  type Prefs,
  type Slot,
  type Library,
} from "./store";
import { period, Records } from "./Records";
import { Match } from "./Game";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@blipit/sports-core/style";
import "./app.css";

const Clubs = React.lazy(() => import("./Clubs"));
const Seasons = React.lazy(() => import("./Seasons").then((m) => ({ default: m.Seasons })));
const Guide = React.lazy(() => import("./Guide").then((m) => ({ default: m.Guide })));
type Go = (path: string) => void;
const randomSeed = () => crypto.randomUUID().slice(0, 8);
const buttons = [
  ["/leagues", "Leagues", Trophy],
  ["/teams", "Teams", Users],
  ["/saves", "Saves", FolderOpen],
  ["/stats", "Career stats", ChartNoAxesCombined],
  ["/help", "Help", BookOpen],
] as const;
const Brand = () => <img alt="BlipIt Hockey Dynasty" width={158} height={45} src="/logo.svg" />;
import { homeLeagues, progress } from "./homeLeagues";
function Home({
  go,
  slots,
  seasons,
  launch,
}: {
  go: Go;
  slots: Slot[];
  seasons: Season[];
  launch: (g: Game, seasonId: string) => void;
}) {
  const { active, solo, games, leagueLabel, leagueRoute } = homeLeagues(seasons, slots);
  return (
    <div className="stack home">
      <div className="hero">
        <div className="hero-copy">
          <div className="kicker">
            <span /> Gumlark presents
          </div>
          <h1>
            <img src="/images/wordmark.svg" alt="BlipIt Hockey Dynasty" width="880" height="355" />
          </h1>
          <p>Build your roster. Coach a season. Chase the Cup.</p>
          <div className="row league-ctas">
            <button
              className="primary league-first"
              aria-label={leagueLabel}
              onClick={() => go(leagueRoute)}
            >
              <Trophy size={20} />
              <span>
                {leagueLabel}
                {solo && <small>{progress(solo)}</small>}
              </span>
            </button>
            <button onClick={() => go("/exhibition/new")}>
              <Play size={17} fill="currentColor" /> New exhibition game
            </button>
          </div>
        </div>
      </div>
      {games.length > 0 && (
        <section className="home-games" aria-label="Games in progress">
          <h2>Games in progress</h2>
          <div className="ongoing">
            {games.map(({ slot, league }) => {
              const game = slot.game;
              return (
                <button
                  key={game.id}
                  className="resume"
                  onClick={() => launch(game, slot.seasonId)}
                >
                  <Play size={18} fill="currentColor" />
                  <span>
                    <small>
                      {league?.name ?? "Exhibition"} · {period(game.period)} {clock(game.clock)}
                    </small>
                    Resume · {slot.label}
                  </span>
                  <b>
                    {game.teams[0].abbr} {game.score[0]} – {game.score[1]} {game.teams[1].abbr}
                  </b>
                  <ChevronRight size={18} />
                </button>
              );
            })}
          </div>
        </section>
      )}
      {active.length > 1 && (
        <section className="home-games" aria-label="Your leagues">
          <h2>Your leagues</h2>
          <div className="ongoing">
            {active.slice(0, 3).map((s) => (
              <button className="resume" key={s.id} onClick={() => go("/leagues/" + s.id)}>
                <Trophy size={19} />
                <span>
                  Continue {s.name}
                  <small>{progress(s)}</small>
                </span>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="home-links">
        {buttons.slice(0, 4).map(([to, name, Icon], i) => (
          <button key={to} onClick={() => go(to)}>
            <Icon size={26} />
            <span>
              {name}
              <small>
                {
                  [
                    active.length ? active.length + " in play" : "Seasons & playoffs",
                    "Rosters & uniforms",
                    slots.length ? slots.length + " on this device" : "Saved games",
                    "Records & leaders",
                  ][i]
                }
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))}
      </div>
    </div>
  );
}
function Setup({
  teams,
  prefs,
  update,
  launch,
  go,
  rematch,
}: {
  teams: Team[];
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
  launch: (g: Game, s: string) => void;
  go: Go;
  rematch?: Game;
}) {
  const [seed, setSeed] = React.useState(rematch?.seed ?? randomSeed),
    [managed, manage] = React.useState(rematch?.managed ?? -1);
  const [pair, setPair] = React.useState<Team[]>(rematch?.teams ?? teams.slice(0, 2));
  const [playoff, toggle] = React.useState(rematch?.rules.playoff ?? false);
  const replace = (s: number, t: Team) => setPair(pair.map((p, i) => (s === i ? t : p)));
  if (pair.length < 2)
    return (
      <div className="card stack">
        <h2>Two clubs needed</h2>
        <button onClick={() => go("/teams/new")}>Create new team</button>
      </div>
    );
  const same = pair[0].id === pair[1].id;
  const kits = matchUniforms(pair);
  return (
    <section className="stack">
      <div className="row between">
        <h1>New exhibition game</h1>
        <button onClick={() => go("/teams")}>
          <Users size={17} />
          Manage teams
        </button>
      </div>
      <div className="matchup">
        {pair.map((t, s) => (
          <div className="stack card" key={s} style={{ borderTop: "4px solid " + t.primary }}>
            <small className="row">
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 5,
                  background: s ? kits[1].home : kits[0].away,
                  border: "1px solid #ffffff70",
                }}
              />
              {s ? "Home" : "Away"}
              {!s && !same && kits[0].away !== t.away
                ? " · Alternate jersey to avoid a color clash"
                : ""}
            </small>
            <TeamBadge team={t} size={72} />
            <label>
              {s ? "Home" : "Away"} club
              <select
                value={t.id}
                onChange={(e) =>
                  replace(
                    s,
                    teams.find((x) => x.id === e.target.value)!,
                  )
                }
              >
                {teams.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.city} {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Starting goalie
              <select
                value={t.starter}
                onChange={(e) => replace(s, { ...t, starter: +e.target.value })}
              >
                {[18, 19].map((j) => (
                  <option key={j} value={j}>
                    #{t.players[j].number} {t.players[j].name} · REF {t.players[j].reflexes}
                  </option>
                ))}
              </select>
            </label>
            <button className="subtle" onClick={() => go("/teams/" + t.id + "/edit")}>
              Customize {t.name} <ChevronRight size={16} />
            </button>
          </div>
        ))}
        <button
          className="swap"
          aria-label="Swap home and away"
          onClick={() => setPair([...pair].reverse())}
        >
          <ArrowLeftRight size={19} />
        </button>
      </div>
      {same && (
        <p className="danger" role="alert">
          Choose two different clubs.
        </p>
      )}
      <div className="grid card">
        <label>
          Game seed
          <div className="row">
            <input
              style={{ flex: 1 }}
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              maxLength={60}
            />
            <button aria-label="New seed" onClick={() => setSeed(randomSeed())}>
              <Dices size={20} />
            </button>
          </div>
        </label>
        <label>
          Manager Mode
          <select value={managed} onChange={(e) => manage(+e.target.value)}>
            <option value={-1}>Watch both teams</option>
            {pair.map((t, i) => (
              <option value={i} key={i}>
                Coach {t.name}
              </option>
            ))}
          </select>
        </label>
        <Pick
          label="How do you want to watch?"
          values={["Classic", "3D", "Radio"] as const}
          value={prefs.view}
          change={(view) => update({ view })}
        />
        <Pick
          label="Announcers"
          values={["TV", "Radio", "Off"] as const}
          value={prefs.audio.mode}
          change={(mode) => update({ audio: { ...prefs.audio, mode } })}
        />
        <Toggle label="Playoff overtime" value={playoff} change={toggle} />
      </div>
      <div className="row between">
        <button
          onClick={() => {
            const a = crypto.getRandomValues(new Uint32Array(2));
            const i = a[0] % teams.length;
            setPair([teams[i], teams[(i + 1 + (a[1] % (teams.length - 1))) % teams.length]]);
          }}
        >
          <Shuffle size={16} />
          Random matchup
        </button>
        <button
          className="primary big"
          disabled={same || !seed.trim()}
          onClick={() =>
            launch(start(pair[0], pair[1], seed, { playoff, managed, id: crypto.randomUUID() }), "")
          }
        >
          Drop the puck <ArrowRight size={19} />
        </button>
      </div>
    </section>
  );
}
export function Settings({
  prefs: p,
  update,
}: {
  prefs: Prefs;
  update: (x: Partial<Prefs>) => void;
}) {
  const a = p.audio,
    [note, set] = React.useState("");
  return (
    <div className="stack">
      <h3>Jules & Mara</h3>
      <p className="muted">Two synthetic voices. Radio describes the play and the clock.</p>
      <Segments
        label="Commentary"
        values={["TV", "Radio", "Off"] as const}
        value={a.mode}
        change={(mode) => update({ audio: { ...a, mode } })}
      />
      <Toggle
        label="Use recorded voices"
        value={a.pack}
        change={(pack) => update({ audio: { ...a, pack } })}
      />
      <Toggle label="Captions" value={p.captions} change={(captions) => update({ captions })} />
      {(["voice", "crowd", "effects", "music", "pa", "chime"] as const).map((k, i) => (
        <VolumeRow
          key={k}
          label={["Voice", "Crowd", "Ice sounds", "Music", "Arena PA", "Alerts"][i]}
          sliderLabel={k + " volume"}
          value={a[k]}
          change={(value) => update({ audio: { ...a, [k]: value } })}
        />
      ))}
      <h3>Picture & controls</h3>
      <Pick
        label="Graphics quality"
        values={["Auto", "High", "Low"] as const}
        value={p.quality}
        change={(quality) => update({ quality })}
      />
      <Toggle label="Reduce motion" value={p.reduced} change={(reduced) => update({ reduced })} />
      <Toggle
        label="Automatic goal replays"
        value={p.replays}
        change={(replays) => update({ replays })}
      />
      <Toggle label="Keyboard shortcuts" value={p.keys} change={(keys) => update({ keys })} />
      <button
        onClick={async () => {
          if (p.alerts) {
            update({ alerts: false });
            return;
          }
          try {
            if (!("Notification" in window)) throw Error();
            const ok = (await Notification.requestPermission()) === "granted";
            update({ alerts: ok });
            set(
              ok
                ? "Decision alerts enabled."
                : "Permission denied. You can change notifications in site settings.",
            );
          } catch {
            set("Notifications unavailable. In-game prompts still work.");
          }
        }}
      >
        {p.alerts ? "Disable" : "Enable"} decision alerts
      </button>
      <button
        onClick={async () => {
          try {
            set("Downloading arena and faces…");
            await import("@blipit/scene3d");
            const list: string[] = await (await fetch("/arena-files.json")).json();
            const cache = await caches.open("ice-arena-v1");
            await cache.addAll(list);
            set("Arena saved for offline play.");
          } catch {
            set("Download unavailable. Reconnect and try again.");
          }
        }}
      >
        Download 3D for offline play
      </button>
      <p role="status">{note}</p>
    </div>
  );
}
type Storage = Awaited<ReturnType<typeof openStore>>;
function App({ store }: { store: Storage }) {
  const [path, route] = React.useState(location.pathname),
    [prefs, preferences] = React.useState(readPrefs),
    [data, refresh] = React.useState(store.data),
    [error, warn] = React.useState(store.error),
    [settings, show] = React.useState(false);
  const [rematch, setRematch] = React.useState<Game>();
  const current = React.useRef<string | null>(null);
  if (current.current === null) {
    try {
      current.current = sessionStorage.getItem("ice:current") ?? "";
    } catch {
      current.current = "";
    }
  }
  const write = (id: string, value?: unknown) => {
    store
      .put(id, value)
      .catch(() =>
        warn("Could not save on this device. Free some space and try again before leaving."),
      );
  };
  const change = (next: Partial<Library>) => {
    Object.assign(store.data, next);
    refresh({ ...store.data });
  };
  const update = (x: Partial<Prefs>) => {
    const next = { ...prefs, ...x };
    preferences(next);
    if (!writePrefs(next)) warn("Settings will last for this visit only.");
  };
  const go = (to: string, replace = false) => {
    if (to !== "/exhibition/new") setRematch(undefined);
    if (replace) history.replaceState(history.state, "", to);
    else history.pushState({}, "", to);
    route(to);
    window.scrollTo(0, 0);
  };
  React.useEffect(() => {
    const pop = () => route(location.pathname);
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const saveTeams = (teams: Team[]) => {
    change({ teams });
    write("teams", teams);
  };
  const saveSeason = (s: Season) => {
    change({ seasons: [s, ...store.data.seasons.filter((x) => x.id !== s.id)] });
    write("season:" + s.id, s);
  };
  const remove = (id: string) => {
    change({ slots: store.data.slots.filter((x) => x.game.id !== id) });
    write("slot:" + id);
  };
  const save = (slot: Slot) => {
    slot.time = Date.now();
    change({ slots: [slot, ...store.data.slots.filter((x) => x.game.id !== slot.game.id)] });
    write("slot:" + slot.game.id, slot);
  };
  const record = (box: Box, teams: [Team, Team], seasonId: string) => {
    const entry = { box, teams, seasonId };
    const next = remember(store.data.history, entry);
    if (next !== store.data.history) {
      change({ history: next });
      write("record:" + box.id, entry);
    }
    if (seasonId && store.data.slots.some((x) => x.game.id === box.id)) remove(box.id);
  };
  const launch = (game: Game, seasonId: string) => {
    const old = data.slots.find((x) => x.game.id === game.id);
    const slots = data.slots.filter((x) => !x.seasonId);
    if (!seasonId && !old && slots.length >= 3) {
      if (
        !confirm(
          "Replace your oldest save, " + slots.at(-1)!.label + "? Completed career records stay.",
        )
      )
        return;
      remove(slots.at(-1)!.game.id);
    }
    const slot = old ?? {
      game,
      seasonId,
      label: game.teams.map((t) => t.name).join(" at "),
      time: 0,
    };
    save(slot);
    current.current = game.id;
    try {
      sessionStorage.setItem("ice:current", game.id);
    } catch {
      warn("To resume after reload, open Saves.");
    }
    go(seasonId ? "/game/league/" + game.id : "/game");
  };
  const leagueGame = path.match(/^\/game\/league\/([^/]+)$/)?.[1];
  const id = leagueGame ?? (path === "/game" ? current.current : undefined);
  const [finished, finish] = React.useState<Slot>();
  const active =
    data.slots.find((x) => x.game.id === id && Boolean(x.seasonId) === Boolean(leagueGame)) ??
    (finished && finished.game.id === id && Boolean(finished.seasonId) === Boolean(leagueGame)
      ? finished
      : undefined);
  const busy = data.seasons.filter((s) => !s.champion).flatMap((s) => s.teams.map((t) => t.id));
  let page: React.ReactNode;
  if (active)
    page = (
      <Match
        key={active.game.id}
        slot={active}
        prefs={prefs}
        update={update}
        save={save}
        go={go}
        settings={settings}
        show={show}
        records={data.history}
        done={(b) => {
          finish(active);
          const s = store.data.seasons.find((x) => x.id === active.seasonId);
          if (s) saveSeason(finalize(s, b));
          record(b, active.game.teams, active.seasonId);
          if (!s) save(active);
        }}
        rematch={() => {
          setRematch(active.game);
          go("/exhibition/new");
        }}
      />
    );
  else if (path.startsWith("/teams"))
    page = (
      <Clubs
        key={path}
        teams={data.teams}
        busy={busy}
        id={path.split("/")[2] || ""}
        save={(team) => saveTeams([team, ...data.teams.filter((t) => t.id !== team.id)])}
        remove={(id) => saveTeams(data.teams.filter((t) => t.id !== id))}
        go={go}
      />
    );
  else if (path.startsWith("/leagues"))
    page = (
      <Seasons
        path={path}
        teams={data.teams}
        seasons={data.seasons}
        go={go}
        save={saveSeason}
        remove={(id) => {
          data.slots.filter((x) => x.seasonId === id).forEach((x) => remove(x.game.id));
          change({ seasons: data.seasons.filter((s) => s.id !== id) });
          write("season:" + id);
        }}
        addTeams={(ts) =>
          saveTeams([...ts, ...store.data.teams.filter((t) => !ts.some((x) => x.id === t.id))])
        }
        play={launch}
        record={record}
        live={data.slots.filter((x) => x.seasonId).map((x) => x.game)}
      />
    );
  else if (path === "/exhibition/new")
    page = <Setup {...{ go, prefs, update, launch, rematch }} teams={data.teams} />;
  else if (path.startsWith("/stats") || path === "/career-stats")
    page = <Records path={path} go={go} records={data.history} teams={data.teams} />;
  else if (path === "/saves" || path.startsWith("/game"))
    page = (
      <section className="stack">
        <h1>Saved games</h1>
        <p className="muted">
          Three exhibition slots on this device. League games save separately.
        </p>
        {!data.slots.length && <p>No saved games yet.</p>}
        {data.slots.map((x) => (
          <div className="card row between" key={x.game.id}>
            <div>
              <h3>{x.label}</h3>
              <small>
                {x.game.phase === "final"
                  ? "Final"
                  : period(x.game.period) + " · " + clock(x.game.clock)}{" "}
                · {x.game.score.join(" – ")} · {new Date(x.time).toLocaleString()}
              </small>
            </div>
            <div className="row">
              <button className="primary" onClick={() => launch(x.game, x.seasonId)}>
                {x.game.phase === "final" ? "Recap" : "Resume"}
              </button>
              {!x.seasonId && (
                <button
                  className="danger"
                  onClick={() => {
                    if (confirm("Delete " + x.label + "?")) remove(x.game.id);
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
        <button onClick={() => go("/exhibition/new")}>New exhibition game</button>
      </section>
    );
  else if (/^\/(help|contact|credits)/.test(path)) page = <Guide path={path} go={go} />;
  else page = <Home {...{ go, launch }} seasons={data.seasons} slots={data.slots} />;
  return (
    <>
      <a className="skip-content" href="#ice-main">
        Skip to main content
      </a>
      <AppHeader
        brand={<Brand />}
        items={buttons}
        path={path}
        go={go}
        settings={{ icon: <Settings2 size={20} />, open: () => show(true) }}
      />
      <main id="ice-main" tabIndex={-1} className="wrap stack">
        {error && (
          <div role="alert" className="danger">
            {error}
          </div>
        )}
        <React.Suspense fallback={<p>Opening…</p>}>{page}</React.Suspense>
      </main>
      <footer className="wrap row between">
        <span>GUMLARK · HOCKEY DYNASTY</span>
        <div className="row">
          <button onClick={() => go("/credits")}>Credits</button>
          <button onClick={() => go("/contact")}>Contact</button>
          <button onClick={() => go("/help")}>How to play</button>
        </div>
      </footer>
      {settings && (
        <Dialog title="Settings" onClose={() => show(false)}>
          <Settings {...{ prefs, update }} />
        </Dialog>
      )}
    </>
  );
}
function Root() {
  const [initial] = React.useState(readPrefs);
  const [store, set] = React.useState<Storage>(),
    [fail, error] = React.useState(false),
    [worker, setWorker] = React.useState<ServiceWorker>();
  React.useEffect(() => {
    void openStore()
      .then(async (s) => {
        if (s.first) {
          s.data.teams = makeLeague();
          await s.put("teams", s.data.teams);
        }
        set(s);
      })
      .catch((e) => {
        console.error(e);
        error(true);
      });
    if (import.meta.env.PROD && "serviceWorker" in navigator)
      void navigator.serviceWorker
        .register("/sw.js")
        .then((r) => {
          if (r.waiting) setWorker(r.waiting);
          r.onupdatefound = () => {
            const w = r.installing;
            if (w)
              w.onstatechange = () => {
                if (w.state === "installed" && navigator.serviceWorker.controller) setWorker(w);
              };
          };
        })
        .catch(() => {});
  }, []);
  return (
    <>
      <StudioIntro
        storageKey="blipit-ice:studioIntroSeen"
        home="/"
        volume={initial.audio.music}
        soundUrl="/big-chew.mp3"
        reduced={initial.reduced}
      />
      {store ? (
        <App store={store} />
      ) : (
        <div className="wrap">
          <Brand />
          {fail ? (
            <p>
              Device storage could not open. Allow site storage and reload. Your existing records
              have been left in place.
            </p>
          ) : (
            <p>Preparing the ice…</p>
          )}
        </div>
      )}
      {worker && (
        <button
          className="update"
          onClick={() => {
            navigator.serviceWorker.oncontrollerchange = () => location.reload();
            worker.postMessage("activate");
          }}
        >
          Update ready · Reload
        </button>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
