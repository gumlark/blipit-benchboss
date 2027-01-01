import * as usage from "./usage";
import { UsageChoice } from "./UsageChoice";
import { BetaNote } from "./BetaNote";
import { channels } from "./channelLevels";
import {
  originalLibrary,
  scopedKey,
  selectedLibrary,
  selectionKey,
  tabLibrary,
} from "./librarySelection";
import { LibraryConflict, exhibitionLimit } from "./synchronizedLibrary";
import {
  GameThemeProvider,
  ModalShell,
  EmptyState,
  StatusBanner,
  ExhibitionStyles as Exhibition,
  PrimaryButton,
  TextInput,
  ConfirmWindow,
  GamesInProgress,
  HomeHero,
  Icon,
  LeagueRows,
  NameStamp,
  RecentChampion,
  Shortcut,
  Shortcuts,
} from "@gumlark/blipit-components/game";
import { dynasty } from "./identity";
import { playHomeMusic } from "@blipit/broadcast";
import { ExhibitionOptions, ExhibitionDownloads } from "./ExhibitionOptions";
import { Settings } from "./Settings";
import { observeUpdates } from "./updateWatch";
import { prepareBroadcast } from "./offlineBroadcast";
import { applyAIRisk } from "./Coach";
import { Footer } from "./Footer";
import { RecoveryBoundary, StorageFailure, UpdateProvider, Updates } from "./Updates";
import { dynastyTheme, DynastyBrand, SiteHeader, routes } from "./siteChrome";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { Users, ChevronRight, ArrowRight, Shuffle, Dices, ArrowLeftRight } from "lucide-react";
import StudioIntro from "@blipit/sports-core/studio";
import { Dialog, TeamBadge, Toggle } from "@blipit/sports-core/ui";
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
  readMixer,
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
import "@gumlark/blipit-components/theme.css";
import "./app.css";

const Clubs = React.lazy(() => import("./Clubs"));
const Seasons = React.lazy(() => import("./Seasons").then((m) => ({ default: m.Seasons })));
const Guide = React.lazy(() => import("./Guide").then((m) => ({ default: m.Guide })));
type Go = (path: string) => void;
const randomSeed = () => crypto.randomUUID().slice(0, 8);
import { SeasonConflict, same } from "./synchronizedSeason";
import { homeLeagues, mostRecentChampion } from "./homeLeagues";
function useMenuMusic(music: number) {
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
}
function Home({
  records,
  go,
  slots,
  seasons,
  launch,
}: {
  go: Go;
  records: Library["history"];
  slots: Slot[];
  seasons: Season[];
  launch: (g: Game, seasonId: string) => void;
}) {
  const { leagues, games } = homeLeagues(seasons, slots);
  const onLeague = (id: string) => go("/leagues/" + id);
  const shortcuts = {
    leagues: leagues.length ? leagues.length + " in play" : "Seasons & playoffs",
    teams: "Rosters & uniforms",
    saves: slots.length ? slots.length + " on this device" : "Load saved games",
    stats: records.length ? "Records & leaders" : "After a full game",
  };
  const lastSeason = mostRecentChampion(seasons, records);
  const winner = lastSeason?.teams.find((t) => t.id === lastSeason.champion);
  return (
    <div className="stack home">
      <HomeHero
        name={dynasty.name}
        title={<NameStamp name={dynasty.name} large src="/images/wordmark.svg" ratio="880 / 355" />}
        tagline="Build your roster. Coach a season. Chase the Cup."
        art={{ desktop: "/rush.jpg", phone: "/rush-phone.jpg" }}
        leagues={leagues}
        onLeague={onLeague}
        onStart={() => go("/leagues/new")}
        onBrowse={() => go("/leagues")}
        onExhibition={() => go("/exhibition/new")}
      />
      <BetaNote>We’re still tuning skating, goaltending and puck movement.</BetaNote>
      <GamesInProgress
        games={games.map(({ slot, league }) => {
          const { game } = slot;
          return {
            id: game.id,
            label: `${league?.name ?? "Exhibition"} · ${period(game.period)} ${clock(game.clock)}`,
            detail: slot.label,
            score: (
              <b>
                {game.teams[0].abbr} {game.score[0]} – {game.score[1]} {game.teams[1].abbr}
              </b>
            ),
            onPress: () => launch(game, slot.seasonId),
            testId: league ? "home-resume-league-game" : "home-resume-exhibition",
          };
        })}
      />
      <LeagueRows leagues={leagues} onLeague={onLeague} />
      {lastSeason && winner && (
        <RecentChampion
          champion={{
            id: lastSeason.id,
            label: winner.city + " " + winner.name,
            detail: `${lastSeason.name} · Season ${lastSeason.year}`,
            onPress: () => onLeague(lastSeason.id),
          }}
        />
      )}
      <nav className="locker" aria-labelledby="locker-title">
        <h2 id="locker-title">Your locker room</h2>
        <Shortcuts className="home-links">
          {routes.map(
            ({ id, label, icon }) =>
              id !== "help" && (
                <Shortcut
                  key={id}
                  name={id === "leagues" ? "My Leagues" : label}
                  detail={shortcuts[id]}
                  icon={<Icon name={icon} size={26} />}
                  onClick={() => go("/" + id)}
                  testId={"home-" + id + "-button"}
                />
              ),
          )}
        </Shortcuts>
      </nav>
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
  // A rematch uses the frozen lineups, even if either club has since been edited or deleted.
  const pool = rematch
    ? [
        ...rematch.teams,
        ...teams.filter((team) => !rematch.teams.some((saved) => saved.id === team.id)),
      ]
    : teams;
  const [pair, setPair] = React.useState<Team[]>(() => {
    const teamId = new URLSearchParams(location.search).get("team");
    const selected = !rematch && teamId ? teams.find((t) => t.id === teamId) : undefined;
    return selected
      ? [selected, ...teams.filter((t) => t.id !== selected.id).slice(0, 1)]
      : pool.slice(0, 2);
  });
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
    <Exhibition.SetupForm
      className="exhibition-setup"
      onFocus={({ target }) => {
        // Native focus can align the field's border flush with the screen,
        // clipping the focus ring or leaving it behind the sticky header.
        requestAnimationFrame(() => {
          if (document.activeElement !== target) return;
          const rect = target.getBoundingClientRect();
          const viewport = window.visualViewport;
          const start = viewport?.offsetTop ?? 0;
          const header = document.querySelector(".sports-header")?.getBoundingClientRect();
          const top = Math.max(start, header?.bottom ?? 0) + 8;
          const bottom = start + (viewport?.height ?? window.innerHeight) - 8;
          if (rect.top < top || rect.bottom > bottom) {
            const offset = (rect.top + rect.bottom - top - bottom) / 2;
            window.scrollBy({ top: offset, behavior: "instant" });
          }
        });
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (!same && seed.trim())
          launch(start(pair[0], pair[1], seed, { playoff, managed, id: crypto.randomUUID() }), "");
      }}
    >
      <Exhibition.PageHeader className="exhibition-header">
        <Exhibition.BackBtn type="button" onClick={() => go("/")}>
          ← Back to Home
        </Exhibition.BackBtn>
        <Exhibition.Utility type="button" onClick={() => go("/teams")}>
          <Users size={17} aria-hidden="true" />
          Manage teams
        </Exhibition.Utility>
      </Exhibition.PageHeader>
      <Exhibition.PageTitle>New exhibition game</Exhibition.PageTitle>
      <div className="exhibition-pair">
        {pair.map((t, s) => (
          <React.Fragment key={s}>
            {s === 1 && (
              <button
                type="button"
                className="exhibition-swap"
                title="Swap home and away"
                aria-label="Swap home and away"
                onClick={() => setPair([...pair].reverse())}
              >
                <ArrowLeftRight size={19} aria-hidden="true" />
              </button>
            )}
            <div
              className="card exhibition-club"
              role="group"
              aria-label={(s ? "Home" : "Away") + " lineup · " + t.name}
              style={{ borderTop: "4px solid " + t.primary }}
            >
              <label className="exhibition-side" htmlFor={s ? "home-club" : "away-club"}>
                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 5,
                    background: s ? kits[1].home : kits[0].away,
                    border: "1px solid #ffffff70",
                  }}
                />
                {s ? "Home" : "Away"} club
              </label>
              <div className="exhibition-identity">
                <TeamBadge team={t} size={52} />{" "}
                {teams.some((team) => team.id === t.id) ? (
                  <button
                    type="button"
                    className="subtle customize-club"
                    aria-label={"Customize " + t.name}
                    onClick={() => go("/teams/" + t.id + "/edit")}
                  >
                    Customize <ChevronRight size={16} aria-hidden="true" />
                  </button>
                ) : (
                  <small>Archived team · Saved lineup</small>
                )}
              </div>
              <select
                id={s ? "home-club" : "away-club"}
                value={t.id}
                onChange={(e) =>
                  replace(
                    s,
                    pool.find((x) => x.id === e.target.value)!,
                  )
                }
              >
                {pool.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.city} {x.name}
                    {rematch?.teams.includes(x) ? " · Saved lineup" : ""}
                  </option>
                ))}
              </select>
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
            </div>
          </React.Fragment>
        ))}
      </div>
      {!same && kits[0].away !== pair[0].away && (
        <small role="status">Away · Alternate jersey to avoid a color clash</small>
      )}
      {same && <StatusBanner variant="warn">Choose two different clubs.</StatusBanner>}
      <Exhibition.Settings className="exhibition-options">
        <ExhibitionOptions {...{ prefs, update, pair, managed, manage }} />
        <div className="exhibition-seed">
          <label htmlFor="game-seed">Game seed</label>
          <Exhibition.SeedRow>
            <TextInput
              type="text"
              id="game-seed"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              maxLength={60}
            />
            <Exhibition.Utility
              type="button"
              aria-label="New seed"
              onClick={() => setSeed(randomSeed())}
            >
              <Dices size={20} />
            </Exhibition.Utility>
          </Exhibition.SeedRow>
        </div>
        <Toggle label="Playoff overtime" value={playoff} change={toggle} />
      </Exhibition.Settings>
      <Exhibition.Actions className="exhibition-actions">
        <Exhibition.Utility
          type="button"
          onClick={() => {
            const a = crypto.getRandomValues(new Uint32Array(2));
            const i = a[0] % pool.length;
            setPair([pool[i], pool[(i + 1 + (a[1] % (pool.length - 1))) % pool.length]]);
          }}
        >
          <Shuffle size={16} aria-hidden="true" />
          Random matchup
        </Exhibition.Utility>
        <PrimaryButton type="submit" className="big" disabled={same || !seed.trim()}>
          Drop the puck <ArrowRight size={19} />
        </PrimaryButton>
      </Exhibition.Actions>
      <BetaNote>Game balance may change between updates.</BetaNote>
      <ExhibitionDownloads prefs={prefs} />
    </Exhibition.SetupForm>
  );
}
type Storage = Awaited<ReturnType<typeof openStore>>;
function App({ store, worker }: { store: Storage; worker?: ServiceWorker }) {
  const [path, route] = React.useState(location.pathname),
    [prefs, preferences] = React.useState(readPrefs),
    [data, refresh] = React.useState(store.data),
    [error, warn] = React.useState(store.error),
    [settings, show] = React.useState(false),
    [headerOpen, setHeaderOpen] = React.useState(false);
  const [guidePath, readGuide] = React.useState<string>();
  React.useEffect(() => {
    usage.screen(guidePath ?? path);
  }, [path, guidePath]);
  const closeGuide = React.useCallback(() => readGuide(undefined), []);
  const [question, ask] = React.useState<{
    title: string;
    detail: string;
    action: string;
    accept: () => void;
  }>();
  const [rematch, setRematch] = React.useState<Game>();
  const [otherLibrary, setOtherLibrary] = React.useState(false);
  React.useEffect(() => {
    const check = () => setOtherLibrary(selectedLibrary() !== tabLibrary);
    const syncLevels = (event?: StorageEvent) => {
      const levels = readMixer(event);
      if (!levels) return;
      preferences((previous) => {
        if (
          channels.every(
            ([name]) => levels[name] === undefined || previous.audio[name] === levels[name],
          )
        )
          return previous;
        return { ...previous, audio: { ...previous.audio, ...levels } };
      });
    };
    const changed = (e: StorageEvent) => {
      if (e.key === selectionKey || !e.key) check();
      syncLevels(e);
    };
    const resume = (event: PageTransitionEvent) => {
      check();
      if (event.persisted) syncLevels();
    };
    check();
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", resume);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", resume);
    };
  }, []);
  const current = React.useRef<string | null>(null);
  if (current.current === null) {
    try {
      current.current = sessionStorage.getItem(scopedKey("ice:current")) ?? "";
    } catch {
      current.current = "";
    }
  }
  const write = (id: string, value?: unknown) => {
    return store.put(id, value).catch((e: unknown) => {
      warn(
        e instanceof SeasonConflict || e instanceof LibraryConflict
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
    if (next.quality !== prefs.quality) usage.count("broadcast_quality_changed");
    if (next.view !== prefs.view)
      usage.count(
        next.view === "3D"
          ? "view_broadcast"
          : next.view === "Classic"
            ? "view_classic"
            : "view_radio",
      );
    if (next.audio.mode !== prefs.audio.mode)
      usage.count(
        next.audio.mode === "Off"
          ? "sound_off"
          : next.audio.mode === "Radio"
            ? "sound_radio"
            : "sound_tv",
      );
    if (next.captions !== prefs.captions)
      usage.count(next.captions ? "captions_on" : "captions_off");
    if (!writePrefs(next)) warn("Settings will last for this visit only.");
  };
  const go = (to: string, replace = false) => {
    closeGuide();
    if (to !== "/exhibition/new") setRematch(undefined);
    if (replace) history.replaceState(history.state, "", to);
    else history.pushState({}, "", to);
    route(location.pathname);
    window.scrollTo(0, 0);
  };
  React.useEffect(() => {
    const pop = () => {
      readGuide(undefined);
      ask(undefined);
      route(location.pathname);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const commitTeams = async (teams: Team[]) => {
    await store.put("teams", teams);
    change({ teams: store.savedTeams() });
  };
  const saveSeason = async (s: Season) => {
    const before = store.data.seasons.find((item) => item.id === s.id);
    const saved = await write("season:" + s.id, s);
    if (!saved) return;
    if (!before) usage.leagueUsage("league_started", saved.teams.length, saved.games.length);
    if (!before?.champion && saved.champion)
      usage.leagueUsage("league_finished", saved.teams.length, saved.games.length);
    change({ seasons: [saved, ...store.data.seasons.filter((x) => x.id !== saved.id)] });
    return saved;
  };
  const remove = async (id: string) => {
    try {
      await store.put("slot:" + id);
      usage.count("save_deleted");
      change({ slots: store.data.slots.filter((x) => x.game.id !== id) });
    } catch (e) {
      warn(
        e instanceof LibraryConflict
          ? e.message
          : "Could not delete this saved game. Please try again.",
      );
    }
  };
  const save = (slot: Slot, explicit = false, conflict?: (message: string) => void) => {
    slot.time = Date.now();
    change({ slots: [slot, ...store.data.slots.filter((x) => x.game.id !== slot.game.id)] });
    return store.put("slot:" + slot.game.id, slot).then(
      () => {
        if (explicit) usage.count("save_created");
        return true;
      },
      (e: unknown) => {
        usage.count("save_failed");
        if (e instanceof LibraryConflict) (conflict ?? warn)(e.message);
        else if (!explicit)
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
  const launching = React.useRef(false);
  const launch = async (game: Game, seasonId: string, replacing?: string): Promise<void> => {
    const old = data.slots.find((x) => x.game.id === game.id);
    const slots = data.slots.filter((x) => !x.seasonId);
    if (!seasonId && !old && slots.length >= exhibitionLimit && !replacing) {
      if (slots.length > exhibitionLimit) {
        warn("More than three exhibitions are stored. Delete an unwanted game from Saves first.");
        return;
      }
      const oldest = slots.sort((a, b) => a.time - b.time || a.game.id.localeCompare(b.game.id))[0];
      ask({
        title: "Replace your oldest save?",
        detail: "This will replace " + oldest.label + ". Completed career records stay.",
        action: "Replace save",
        accept: () => launch(game, seasonId, oldest.game.id),
      });
      return;
    }
    if (!old && game.tick === 0) applyAIRisk(game, prefs.aiRisk);
    const slot = old ?? {
      game,
      seasonId,
      label: game.teams.map((t) => t.name).join(" at "),
      time: 0,
    };
    if (!seasonId && !old) {
      if (launching.current) return;
      launching.current = true;
      const origin = location.href;
      slot.time = Date.now();
      try {
        await store.put("slot:" + game.id, slot, replacing);
        change({ slots: [slot, ...store.data.slots.filter((x) => x.game.id !== replacing)] });
        if (location.href !== origin) return;
        warn("");
      } catch (e) {
        warn(
          e instanceof LibraryConflict
            ? e.message
            : "Could not save the new game. Your existing saves are intact. Free some space and try again.",
        );
        return;
      } finally {
        launching.current = false;
      }
    } else void save(slot);
    current.current = game.id;
    try {
      sessionStorage.setItem(scopedKey("ice:current"), game.id);
    } catch {
      warn("To resume after reload, open Saves.");
    }
    if (old) usage.count("game_resumed");
    else usage.gameUsage("game_started", game.managed, prefs.view, !!seasonId);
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
  useMenuMusic(active ? 0 : prefs.audio.music);
  // Keep the match, replay position and current decision mounted. Help
  // navigation never pushes the live game out of the browser history.
  const navigate = (to: string) => {
    if (active && /^\/(help|credits|contact)(\/|$)/.test(to)) readGuide(to);
    else go(to);
  };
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
        settings={settings || headerOpen || !!guidePath}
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
          } else if (!(await save(active))) return;
          record(b, active.game.teams, active.seasonId);
          usage.gameUsage("game_finished", active.game.managed, prefs.view, !!active.seasonId);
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
          const existing = store.data.teams.some((item) => item.id === team.id);
          await commitTeams(teams);
          usage.count(existing ? "editor_saved" : "editor_created");
        }}
        remove={(id) => commitTeams(data.teams.filter((t) => t.id !== id))}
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
          commitTeams([...ts, ...store.data.teams.filter((t) => !ts.some((x) => x.id === t.id))])
        }
        play={launch}
        record={record}
        live={data.slots.filter((x) => x.seasonId).map((x) => x.game)}
      />
    );
  else if (path === "/exhibition/new")
    page = (
      <Setup key={location.search} {...{ go, prefs, update, launch, rematch }} teams={data.teams} />
    );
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
        <div className="row between">
          <h1>Saved games</h1>
          <a className="backup-link" href="/recover.html">
            Back up or restore
          </a>
        </div>
        <p className="muted">
          Three exhibition slots on this device. League games save separately.
        </p>
        {!data.slots.length && (
          <EmptyState
            panel
            title="No saved games yet."
            body="Start an exhibition to save here, or open Leagues to find your next scheduled game."
          />
        )}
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
                  onClick={() =>
                    ask({
                      title: "Delete " + x.label + "?",
                      detail:
                        "This removes the saved game from this device. Completed career records stay.",
                      action: "Delete save",
                      accept: () => void remove(x.game.id),
                    })
                  }
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
        <button onClick={() => go("/exhibition/new")}>New Exhibition Game</button>
      </section>
    );
  else if (/^\/(help|contact|credits)/.test(path)) page = <Guide path={path} go={go} />;
  else
    page = (
      <Home {...{ go, launch }} records={data.history} seasons={data.seasons} slots={data.slots} />
    );
  return (
    <>
      <a className="skip-content" href="#ice-main">
        Skip to main content
      </a>
      <SiteHeader
        path={path}
        go={navigate}
        inGame={!!active}
        settings={<Settings {...{ prefs, update }} backups={!active} />}
        onPanelChange={setHeaderOpen}
      />
      <main id="ice-main" tabIndex={-1} className="wrap stack">
        {otherLibrary && (
          <StatusBanner variant="warn">
            Another tab switched libraries. This tab still saves to its previous library. Finish
            your edits before reopening the game.
          </StatusBanner>
        )}
        {error && <StatusBanner variant="warn">{error}</StatusBanner>}
        <React.Suspense fallback={<p>Opening…</p>}>{page}</React.Suspense>
      </main>
      <Footer
        go={navigate}
        update={worker && <Updates worker={worker} slot={active} save={save} store={store} />}
      />
      {path === "/" && !headerOpen && !settings && !question && <UsageChoice />}
      {question && (
        <ConfirmWindow
          title={question.title}
          goAhead={question.action}
          onClose={() => ask(undefined)}
          onGoAhead={() => {
            ask(undefined);
            question.accept();
          }}
        >
          <p>{question.detail}</p>
        </ConfirmWindow>
      )}
      {active && guidePath && (
        <ModalShell title="How to Play" className="game-guide" open onClose={closeGuide}>
          <React.Suspense fallback={<p role="status">Opening help…</p>}>
            <Guide path={guidePath} go={readGuide} onClose={closeGuide} />
          </React.Suspense>
        </ModalShell>
      )}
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
    let disposed = false;
    let stop: (() => void) | undefined;
    void openStore(tabLibrary)
      .then(async (s) => {
        if (s.first && tabLibrary !== originalLibrary) {
          await s.db.close();
          throw Error("The selected backup library is missing.");
        }
        if (s.first) {
          s.data.teams = makeLeague();
          await s.put("teams", s.data.teams);
          s.data.teams = s.savedTeams();
        }
        set(s);
      })
      .catch((e) => {
        console.error(e);
        usage.count("storage_failed");
        error(true);
      });
    if (import.meta.env.PROD && "serviceWorker" in navigator)
      void navigator.serviceWorker
        .register("/sw.js")
        .then((r) => {
          if (disposed) return;
          void navigator.serviceWorker.ready.then(() => prepareBroadcast());
          stop = observeUpdates(r, setWorker);
        })
        .catch(() => {});
    return () => {
      disposed = true;
      stop?.();
    };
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
        <UpdateProvider>
          <App store={store} worker={worker} />
        </UpdateProvider>
      ) : (
        <div className="wrap">
          <DynastyBrand />
          {fail ? <StorageFailure /> : <p>Preparing the ice…</p>}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <GameThemeProvider overrides={dynastyTheme}>
    <RecoveryBoundary>
      <Root />
    </RecoveryBoundary>
  </GameThemeProvider>,
);
