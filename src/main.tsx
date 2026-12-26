import { playHomeMusic } from "@blipit/broadcast";
import { switchView } from "./viewing";
import { Settings } from "./Settings";
import { prepareBroadcast } from "./offlineBroadcast";
import { applyAIRisk } from "./Coach";
import { Footer } from "./Footer";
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
import { AppHeader, Dialog, Pick, TeamBadge, Toggle } from "@blipit/sports-core/ui";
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
  lightingOptions,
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
import { SeasonConflict, same } from "./synchronizedSeason";
import { homeLeagues, progress, mostRecentChampion } from "./homeLeagues";
function Home({
  music,
  records,
  go,
  slots,
  seasons,
  launch,
}: {
  go: Go;
  music: number;
  records: Library["history"];
  slots: Slot[];
  seasons: Season[];
  launch: (g: Game, seasonId: string) => void;
}) {
  const { active, solo, games, leagueLabel, leagueRoute } = homeLeagues(seasons, slots);
  const score = React.useRef<ReturnType<typeof playHomeMusic> | null>(null);
  const initialVolume = React.useRef(music);
  React.useEffect(() => {
    const theme = playHomeMusic(initialVolume.current);
    score.current = theme;
    return () => {
      score.current = null;
      theme.dispose();
    };
  }, []);
  React.useEffect(() => score.current?.setVolume(music), [music]);
  const lastSeason = mostRecentChampion(seasons, records);
  const winner = lastSeason?.teams.find((t) => t.id === lastSeason.champion);
  return (
    <div className="stack home">
      <div className="hero">
        <picture>
          <source
            media="(max-width: 559px), (max-width: 680px) and (min-height: 501px)"
            srcSet="/rush-phone.jpg"
          />
          <img width={1952} height={816} src="/rush.jpg" alt="" fetchPriority="high" />
        </picture>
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
            <button onClick={() => go("/exhibition/new")}>New exhibition game</button>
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

      {lastSeason && winner && (
        <section className="home-games" aria-label="Most recent champion">
          <button className="resume" onClick={() => go("/leagues/" + lastSeason.id)}>
            <Trophy size={22} />
            <span>
              <small>
                Most recent champion · {lastSeason.name} · Season {lastSeason.year}
              </small>
              {winner.city} {winner.name}
            </span>
            <ChevronRight size={18} />
          </button>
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
                    slots.length ? slots.length + " on this device" : "Load saved games",
                    records.length ? "Records & leaders" : "After a full game",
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
          change={(view) => update(switchView(prefs, view))}
        />
        {prefs.view === "3D" && (
          <Pick
            label="3D arena lighting"
            values={lightingOptions}
            value={prefs.lighting}
            change={(lighting) => update({ lighting })}
          />
        )}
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
type Storage = Awaited<ReturnType<typeof openStore>>;
function App({ store, updateAction }: { store: Storage; updateAction?: React.ReactNode }) {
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
    return store.put(id, value).catch((e: unknown) => {
      warn(
        e instanceof SeasonConflict
          ? e.message
          : "Could not save on this device. Free some space and try again before leaving.",
      );
    });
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
  const saveSeason = async (s: Season) => {
    const saved = await write("season:" + s.id, s);
    if (!saved) return;
    change({ seasons: [saved, ...store.data.seasons.filter((x) => x.id !== saved.id)] });
    return saved;
  };
  const remove = async (id: string) => {
    try {
      await store.put("slot:" + id);
      change({ slots: store.data.slots.filter((x) => x.game.id !== id) });
    } catch {
      warn("Could not delete this saved game. Please try again.");
    }
  };
  const save = (slot: Slot, explicit = false) => {
    slot.time = Date.now();
    change({ slots: [slot, ...store.data.slots.filter((x) => x.game.id !== slot.game.id)] });
    return store.put("slot:" + slot.game.id, slot).then(
      () => true,
      () => {
        if (!explicit)
          warn("Could not save on this device. Free some space and try again before leaving.");
        return false;
      },
    );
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
    if (!old && game.tick === 0) applyAIRisk(game, prefs.aiRisk);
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
        done={async (b) => {
          finish(active);
          const s = store.data.seasons.find((x) => x.id === active.seasonId);
          if (active.seasonId) {
            if (!s) {
              warn("This league is no longer available. Reload to see your saved leagues.");
              return;
            }
            const saved = await saveSeason(finalize(s, b));
            if (!saved) return;
            if (!same(saved.games.find((f) => f.id === b.id)?.box, b)) {
              warn("Another result is saved for this game. Reload to see the saved season.");
              return;
            }
          } else save(active);
          record(b, active.game.teams, active.seasonId);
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
        save={async (team) => {
          const teams = [team, ...store.data.teams.filter((t) => t.id !== team.id)];
          await store.put("teams", teams);
          change({ teams });
        }}
        remove={(id) => saveTeams(data.teams.filter((t) => t.id !== id))}
        go={go}
      />
    );
  else if (path.startsWith("/leagues"))
    page = (
      <Seasons
        aiRisk={prefs.aiRisk}
        records={data.history}
        path={path}
        teams={data.teams}
        seasons={data.seasons}
        go={go}
        save={saveSeason}
        remove={async (id) => {
          try {
            await store.put("season:" + id);
            store.data.slots.filter((x) => x.seasonId === id).forEach((x) => remove(x.game.id));
            change({ seasons: store.data.seasons.filter((s) => s.id !== id) });
          } catch {
            warn("Could not remove this season from this device. Please try again.");
          }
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
    page = (
      <Records
        seasons={data.seasons}
        path={path}
        go={go}
        records={data.history}
        teams={data.teams}
      />
    );
  else if (leagueGame) {
    const previous = data.history.find((item) => item.box.id === leagueGame);
    page = (
      <section className="stack">
        <h1>{previous ? "Game complete" : "League game unavailable"}</h1>
        <p>
          {previous
            ? "This game has already ended. View the final box score or return to your leagues."
            : "This league game isn't saved on this device. Check your league schedule or choose another saved game."}
        </p>
        <div className="row">
          {previous && (
            <button className="primary" onClick={() => go("/stats/game/" + previous.box.id)}>
              Box score
            </button>
          )}
          <button onClick={() => go("/leagues")}>Your leagues</button>
          <button onClick={() => go("/saves")}>Saved games</button>
        </div>
      </section>
    );
  } else if (path === "/saves" || path.startsWith("/game"))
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
  else
    page = (
      <Home
        {...{ go, launch }}
        music={prefs.audio.music}
        records={data.history}
        seasons={data.seasons}
        slots={data.slots}
      />
    );
  return (
    <>
      <a className="skip-content" href="#ice-main">
        Skip to main content
      </a>
      <AppHeader
        brand={<Brand />}
        items={buttons}
        path={leagueGame ? "/leagues" : path}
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
      <Footer go={go} update={updateAction} />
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
          void navigator.serviceWorker.ready.then(() => prepareBroadcast());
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
        <App
          store={store}
          updateAction={
            worker && (
              <button
                className="update"
                onClick={() => {
                  navigator.serviceWorker.oncontrollerchange = () => location.reload();
                  worker.postMessage("activate");
                }}
              >
                Update ready · Reload
              </button>
            )
          }
        />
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
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Root />);
