import { useEffect, useMemo, useRef, useState } from "react";
import { createBrowserRouter, Link, Outlet, RouterProvider, useLocation, useNavigate, useOutletContext, useParams } from "react-router";
import { callLine, clipIds, COLOR_LINES, forBroadcast, teamIntros, VOICED } from "../packages/broadcast/src/index";
import type { NameBook } from "../packages/broadcast/src/index";
import { Button, Call, Scorebug } from "@blipit/design";
import { hashSeed, narrate, projectCounts, ratesWithBodies, skateSpeed } from "../packages/engine/src/index";
import type { LeagueRates, Rates, TapeEvent } from "../packages/engine/src/types";
import { applyFinal, dress, sortStandings } from "../packages/league/src/index";
import type { Club } from "../packages/league/src/index";
import { EXHIBITION } from "../packages/league/src/index";
import { ClubEditor, ClubHome, ExhibitionForm, ManageTeams } from "./clubs/pages";
import { loadClubs, saveClubs } from "./clubs/store";
import type { RosterPlayer, Standing } from "../packages/league/src/index";
import { Booth } from "./booth";
import { FACEOFFS, RINK } from "./rink/markings";
import { paceMs, placeOf } from "./rink/place";
import { LiveSheet } from "./rink/LiveSheet";
import { RinkSound } from "./rink/sounds";
import type { Sight } from "./rink/spots";
import { PATHS } from "./routes";
import { StudioIntro } from "./studio/StudioIntro";
import "@blipit/design/tokens.css";
import "@blipit/design/components.css";
import "./ice.css";

type Team = {
  abbrev: string;
  name: string;
  nickname: string;
  city: string;
  conference: string;
  division: string;
  colors: { primary: string; secondary: string; accent: string };
  rosterSize: { F: number; D: number; G: number };
  record: Standing;
  rates: Rates;
};

type Fixture = {
  id: number;
  date: string;
  state: string;
  away: string;
  home: string;
  awayScore: number | null;
  homeScore: number | null;
  outcome: "REG" | "OT" | "SO" | null;
  venue: string;
  seed: number;
};

type Pack = {
  league: LeagueRates & { asOf: string; played: number };
  teams: Team[];
  players: RosterPlayer[];
  schedule: Fixture[];
};

type View =
  | { page: "home" }
  | { page: "table" }
  | { page: "roster"; abbrev: string }
  | { page: "schedule" }
  | { page: "game"; fixture: Fixture; projected: boolean };

const bodiesOf = (players: RosterPlayer[]) =>
  players
    .filter((player) => player.pos !== "G" && player.heightCm && player.weightKg)
    .map((player) => ({ heightCm: player.heightCm!, weightKg: player.weightKg! }));

const rated = (rates: Rates, players: RosterPlayer[]) => ratesWithBodies(rates, bodiesOf(players));

const watchOf = () => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem("blipit-ice:watch") ?? "");
    if (raw && typeof raw === "object") {
      const volume = "volume" in raw && typeof raw.volume === "number" ? raw.volume : 0.7;
      return { pace: 1, volume: Math.min(1, Math.max(0, volume)) };
    }
  } catch {
    /* a bad save just uses the defaults */
  }
  return { pace: 1, volume: 0.7 };
};

const base = () => import.meta.env.BASE_URL || "/";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type ShellContext = {
  pack: Pack;
  clubs: Club[];
  saveClubs: (clubs: Club[]) => void;
  projected: Map<number, { away: number; home: number; outcome: "REG" | "OT" | "SO" }>;
  busy: boolean;
  projectRest: () => void;
  filter: string;
  setFilter: (value: string) => void;
  byId: Map<number, RosterPlayer>;
  byAbbrev: Map<string, Team>;
};

const packOf = (clubs: Club[]): Pack => ({
  league: { ...EXHIBITION, asOf: "Exhibition", played: 0 },
  teams: clubs.map((club) => ({
    abbrev: club.abbrev,
    name: `${club.city} ${club.nickname}`,
    nickname: club.nickname,
    city: club.city,
    conference: "Exhibition",
    division: "Exhibition",
    colors: club.colors,
    rosterSize: { F: 14, D: 7, G: 2 },
    record: {
      abbrev: club.abbrev,
      division: "Exhibition",
      conference: "Exhibition",
      gp: 0,
      w: 0,
      l: 0,
      otl: 0,
      pts: 0,
      rw: 0,
      gf: 0,
      ga: 0,
    },
    rates: club.rates,
  })),
  players: clubs.flatMap((club) => club.players),
  schedule: [],
});

const go = (navigate: (path: string) => void, view: View) => {
  if (view.page === "roster") navigate(PATHS.team(view.abbrev));
  else navigate(PATHS.home);
};

function Shell() {
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("ALL");
  const [projected, setProjected] = useState<Map<number, { away: number; home: number; outcome: "REG" | "OT" | "SO" }>>(new Map());
  const [busy, setBusy] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    try {
      setClubs(loadClubs());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not open the clubs");
    }
  }, []);

  const pack = useMemo(() => (clubs ? packOf(clubs) : null), [clubs]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const look = () => {
      void navigator.serviceWorker.getRegistration().then((registration) => {
        if (registration?.waiting && navigator.serviceWorker.controller) setUpdateReady(true);
      });
    };
    look();
    const timer = window.setInterval(look, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const byAbbrev = useMemo(() => new Map(pack?.teams.map((team) => [team.abbrev, team]) ?? []), [pack]);
  const byId = useMemo(() => {
    const map = new Map<number, RosterPlayer>();
    pack?.players.forEach((player) => map.set(player.id, player));
    return map;
  }, [pack]);

  const projectRest = () => {
    if (!pack) return;
    setBusy(true);
    const next = new Map(projected);
    for (const fixture of pack.schedule) {
      if (fixture.state !== "FUT" || next.has(fixture.id)) continue;
      const home = byAbbrev.get(fixture.home);
      const away = byAbbrev.get(fixture.away);
      if (!home || !away) continue;
      const counts = projectCounts({
        seed: fixture.seed,
        home: rated(home.rates, pack.players.filter((player) => player.team === fixture.home)),
        away: rated(away.rates, pack.players.filter((player) => player.team === fixture.away)),
        league: pack.league,
      });
      next.set(fixture.id, {
        away: counts.scoreboard.away,
        home: counts.scoreboard.home,
        outcome: counts.outcome,
      });
    }
    setProjected(next);
    setBusy(false);
  };

  if (error) return <main className="app"><p>{error}</p></main>;

  const context: ShellContext | null = pack && clubs
    ? {
        pack,
        clubs,
        saveClubs: (next) => {
          saveClubs(next);
          setClubs(next);
        },
        projected,
        busy,
        projectRest,
        filter,
        setFilter,
        byId,
        byAbbrev,
      }
    : null;

  const atHome = useLocation().pathname === "/";

  return (
    <>
      <StudioIntro />
      <main className="app">
        {!atHome && (
          <header className="top">
            <Link className="brand" to={PATHS.home}>
              <img src={`${base()}logo.svg`} alt="Blipit Ice" width="120" height="86" />
              <span>Self-playing hockey simulator</span>
            </Link>
          </header>
        )}
        {updateReady && (
          <p className="blipit-call">
            A new version is ready.{" "}
            <button
              className="btn primary"
              onClick={() => {
                void navigator.serviceWorker.getRegistration().then((registration) => {
                  registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
                  window.location.reload();
                });
              }}
            >
              Reload
            </button>
          </p>
        )}
        {context ? <Outlet context={context} /> : <p className="muted">Setting the lines…</p>}
      </main>
    </>
  );
}

function HomeRoute() {
  return <ClubHome />;
}

function ManageRoute() {
  const { clubs } = useOutletContext<ShellContext>();
  return <ManageTeams clubs={clubs} />;
}

function ExhibitionRoute() {
  const { clubs } = useOutletContext<ShellContext>();
  return <ExhibitionForm clubs={clubs} />;
}

function EditorRoute() {
  const { id } = useParams();
  const ctx = useOutletContext<ShellContext>();
  const editing = id ? ctx.clubs.find((club) => club.id === id) ?? null : null;
  if (id && !editing) return <p>That club is not saved.</p>;
  return <ClubEditor key={id ?? "new"} clubs={ctx.clubs} editing={editing} onSave={ctx.saveClubs} />;
}

function PlayRoute() {
  const { awayId, homeId } = useParams();
  const ctx = useOutletContext<ShellContext>();
  const away = ctx.clubs.find((club) => club.id === awayId);
  const home = ctx.clubs.find((club) => club.id === homeId);
  if (!away || !home) return <p>Those clubs are not on the bench.</p>;
  const fixture: Fixture = {
    id: hashSeed(`${away.id}:${home.id}`),
    date: "2027-10-06",
    state: "FUT",
    away: away.abbrev,
    home: home.abbrev,
    awayScore: null,
    homeScore: null,
    outcome: null,
    venue: `${home.city} Arena`,
    seed: hashSeed(`exhibition:${away.id}@${home.id}`),
  };
  return (
    <GameView
      pack={ctx.pack}
      fixture={fixture}
      projected={false}
      byId={ctx.byId}
      byAbbrev={ctx.byAbbrev}
    />
  );
}

function StandingsRoute() {
  const ctx = useOutletContext<ShellContext>();
  const navigate = useNavigate();
  return (
    <Standings
      pack={ctx.pack}
      projected={ctx.projected}
      busy={ctx.busy}
      onProject={ctx.projectRest}
      open={(view) => go(navigate, view)}
    />
  );
}

function ScheduleRoute() {
  const ctx = useOutletContext<ShellContext>();
  const navigate = useNavigate();
  return (
    <Schedule
      pack={ctx.pack}
      filter={ctx.filter}
      setFilter={ctx.setFilter}
      projected={ctx.projected}
      busy={ctx.busy}
      onProject={ctx.projectRest}
      open={(view) => go(navigate, view)}
    />
  );
}

function PlayerRoute() {
  const { abbrev, playerId } = useParams();
  const { pack } = useOutletContext<ShellContext>();
  const player = pack.players.find((item) => item.team === abbrev && String(item.id) === playerId);
  const team = pack.teams.find((item) => item.abbrev === abbrev);
  if (!player || !team) return <p>That player is not on the roster.</p>;
  return (
    <section className="grid">
      <p><Link to={PATHS.team(team.abbrev)}>← {team.name}</Link></p>
      <div className="card" style={{ borderColor: team.colors.primary }}>
        <h1>{player.first} {player.last}</h1>
        <p>{team.city} · {player.pos}{player.num ? ` · #${player.num}` : ""}{player.shoots ? ` · shoots ${player.shoots}` : ""}</p>
        <p>
          {player.heightCm ? `${player.heightCm} cm` : "Height not listed"}
          {player.weightKg ? ` · ${player.weightKg} kg` : ""}
        </p>
        <p>{player.g ?? 0} goals, {player.a ?? 0} assists, {player.sog ?? 0} shots, {player.pim ?? 0} penalty minutes.</p>
      </div>
    </section>
  );
}

function RosterRoute() {
  const { abbrev } = useParams();
  const { pack } = useOutletContext<ShellContext>();
  return <Roster pack={pack} abbrev={abbrev ?? ""} />;
}

function GameRoute() {
  const { gameId } = useParams();
  const ctx = useOutletContext<ShellContext>();
  const fixture = ctx.pack.schedule.find((game) => String(game.id) === gameId);
  if (!fixture) return <p>That game is not on the schedule.</p>;
  return (
    <GameView
      pack={ctx.pack}
      fixture={fixture}
      projected={fixture.state !== "OFF"}
      byId={ctx.byId}
      byAbbrev={ctx.byAbbrev}
    />
  );
}

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { index: true, element: <HomeRoute /> },
      { path: "exhibition", element: <ExhibitionRoute /> },
      { path: "teams", element: <ManageRoute /> },
      { path: "teams/new", element: <EditorRoute /> },
      { path: "teams/:id/edit", element: <EditorRoute /> },
      { path: "teams/:abbrev", element: <RosterRoute /> },
      { path: "teams/:abbrev/players/:playerId", element: <PlayerRoute /> },
      { path: "play/:awayId/:homeId", element: <PlayRoute /> },
    ],
  },
]);

export function IceApp() {
  return <RouterProvider router={router} />;
}

function Home({ pack, open }: { pack: Pack; open: (view: View) => void }) {
  const next = pack.schedule.find((game) => game.state === "FUT");
  const club = pack.teams[0];
  return (
    <section className="grid home-grid" data-testid="home">
      <div className="card">
        <p className="tag">Self-playing hockey</p>
        <h1>A league of its own.</h1>
        <p>
          Sixteen invented clubs. No NHL teams, no real season, no real players.
          Every game is called from the club’s own rates. The same seed always plays the same game.
        </p>
        <p className="muted">
          A night dresses 12 forwards, 6 defensemen, and 2 goalies. The rest of the roster scratches.
          Leo calls the play. Sal joins on the goals.
        </p>
      </div>
      <div className="actions">
        {next && (
          <Link className="btn primary" data-testid="play-next" to={PATHS.exhibition}>
            Play {next.away} at {next.home}
          </Link>
        )}
        <Link className="btn" to={PATHS.home}>Standings</Link>
        <Link className="btn" to={PATHS.exhibition}>Schedule</Link>
        {club && <Link className="btn" to={PATHS.team(club.abbrev)}>{club.city} roster</Link>}
      </div>
    </section>
  );
}

function Standings({
  pack,
  projected,
  busy,
  onProject,
  open,
}: {
  pack: Pack;
  projected: Map<number, { away: number; home: number; outcome: "REG" | "OT" | "SO" }>;
  busy: boolean;
  onProject: () => void;
  open: (view: View) => void;
}) {
  const rows = useMemo(() => {
    const table = new Map<string, Standing>();
    for (const team of pack.teams) {
      table.set(team.abbrev, { ...team.record, abbrev: team.abbrev, division: team.division, conference: team.conference });
    }
    if (projected.size) {
      for (const fixture of pack.schedule) {
        const sim = projected.get(fixture.id);
        if (!sim || fixture.state !== "FUT") continue;
        const home = table.get(fixture.home);
        const away = table.get(fixture.away);
        if (!home || !away) continue;
        const homeWon = sim.home > sim.away;
        table.set(fixture.home, applyFinal(home, sim.outcome === "SO" ? fixtureScore(sim.home, homeWon) : sim.home, sim.outcome === "SO" ? fixtureScore(sim.away, !homeWon) : sim.away, sim.outcome, homeWon));
        table.set(fixture.away, applyFinal(away, sim.outcome === "SO" ? fixtureScore(sim.away, !homeWon) : sim.away, sim.outcome === "SO" ? fixtureScore(sim.home, homeWon) : sim.home, sim.outcome, !homeWon));
      }
    }
    return sortStandings([...table.values()]);
  }, [pack, projected]);
  const divisions = ["Atlantic", "Metropolitan", "Central", "Pacific"];
  return (
    <section className="grid" data-testid="standings">
      <div className="row">
        <h2>{projected.size ? "Projected finish" : "Standings as of Dec 24"}</h2>
        <button className="btn primary" disabled={busy || projected.size > 0} onClick={onProject}>
          {busy ? "Projecting…" : projected.size ? "Rest of season included" : "Project the rest"}
        </button>
      </div>
      <p className="muted">Two points for a win, one for an overtime or shootout loss. Regulation wins break the first tie. A shootout winner does not get an extra goal in the goal column.</p>
      {divisions.map((division) => (
        <div className="card" key={division}>
          <h2>{division}</h2>
          <table>
            <thead>
              <tr><th>Club</th><th>GP</th><th>W</th><th>L</th><th>OT</th><th>PTS</th><th>GF</th><th>GA</th></tr>
            </thead>
            <tbody>
              {rows.filter((row) => row.division === division).map((row) => (
                <tr key={row.abbrev}>
                  <td><Link to={PATHS.team(row.abbrev)}>{row.abbrev}</Link></td>
                  <td>{row.gp}</td><td>{row.w}</td><td>{row.l}</td><td>{row.otl}</td><td>{row.pts}</td><td>{row.gf}</td><td>{row.ga}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}

function fixtureScore(scoreboard: number, won: boolean) {
  return won ? scoreboard - 1 : scoreboard;
}

function Schedule({
  pack,
  filter,
  setFilter,
  projected,
  busy,
  onProject,
  open,
}: {
  pack: Pack;
  filter: string;
  setFilter: (value: string) => void;
  projected: Map<number, { away: number; home: number; outcome: "REG" | "OT" | "SO" }>;
  busy: boolean;
  onProject: () => void;
  open: (view: View) => void;
}) {
  const games = pack.schedule.filter((game) => filter === "ALL" || game.home === filter || game.away === filter).slice(-40);
  return (
    <section className="grid">
      <div className="row">
        <select className="select" value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Club">
          <option value="ALL">All clubs</option>
          {pack.teams.map((team) => <option key={team.abbrev} value={team.abbrev}>{team.name}</option>)}
        </select>
        <button className="btn" disabled={busy || projected.size > 0} onClick={onProject}>Project unfinished games</button>
      </div>
      <div className="list">
        {games.map((game) => {
          const sim = projected.get(game.id);
          const played = game.state === "OFF";
          const away = played ? game.awayScore : sim?.away;
          const home = played ? game.homeScore : sim?.home;
          return (
            <Link key={game.id} className="game-row" to={PATHS.exhibition}>
              <span className="muted">{game.date.slice(5)}</span>
              <span>{game.away} at {game.home}</span>
              <span>{away == null ? "—" : `${away}–${home}`} <i className={played ? "tag real" : "tag"}>{played ? game.outcome : sim ? "PROJ" : ""}</i></span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Roster({ pack, abbrev }: { pack: Pack; abbrev: string }) {
  const team = pack.teams.find((item) => item.abbrev === abbrev);
  const night = dress(pack.players.filter((player) => player.team === abbrev));
  if (!team) return null;
  return (
    <section className="grid">
      <div className="card" style={{ borderColor: team.colors.primary }}>
        <h1>{team.name}</h1>
        <p>
          Club list: {night.counts.F} forwards, {night.counts.D} defensemen, {night.counts.G} goalies.
          Dressed tonight: 12, 6, and 2. Record {team.record.w}-{team.record.l}-{team.record.otl}, {team.record.gf} goals for, {team.record.ga} against.
        </p>
      </div>
      <div className="lines">
        <div className="card">
          <h2>Forwards</h2>
          {night.lines.map((line, index) => (
            <p key={index}>
              {index + 1}.{" "}
              {line.map((player, spot) => (
                <span key={player.id}>
                  {spot > 0 ? " · " : ""}
                  <Link to={PATHS.player(abbrev, player.id)}>{player.last} {player.g ?? 0}G</Link>
                </span>
              ))}
            </p>
          ))}
        </div>
        <div className="card">
          <h2>Defense and goal</h2>
          {night.pairs.map((pair, index) => (
            <p key={index}>
              Pair {index + 1}.{" "}
              {pair.map((player, spot) => (
                <span key={player.id}>
                  {spot > 0 ? " · " : ""}
                  <Link to={PATHS.player(abbrev, player.id)}>{player.last}</Link>
                </span>
              ))}
            </p>
          ))}
          <p>
            Goal.{" "}
            {night.goalies.map((goalie, spot) => (
              <span key={goalie.id}>
                {spot > 0 ? " · " : ""}
                <Link to={PATHS.player(abbrev, goalie.id)}>
                  {goalie.last}{goalie.heightCm ? `, ${goalie.heightCm} cm` : ""}{goalie.weightKg ? `, ${goalie.weightKg} kg` : ""}
                </Link>
              </span>
            ))}
          </p>
          <h2>Scratches</h2>
          <p className="muted">{night.scratches.map((player) => `${player.last} (${player.pos})`).join(", ") || "None"}</p>
        </div>
      </div>
    </section>
  );
}

function GameView({
  pack,
  fixture,
  projected,
  byId,
  byAbbrev,
}: {
  pack: Pack;
  fixture: Fixture;
  projected: boolean;
  byId: Map<number, RosterPlayer>;
  byAbbrev: Map<string, Team>;
}) {
  const [events, setEvents] = useState<TapeEvent[] | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [voice, setVoice] = useState(true);
  const [watch, setWatch] = useState(watchOf);
  const [intro, setIntro] = useState<number | null>(null);
  const loose = useRef({ on: false, x: 0, y: 0, line: "" });
  const [skate, setSkate] = useState<string | null>(null);
  const watchRef = useRef(watch);
  watchRef.current = watch;
  const [picture, setPicture] = useState<"classic" | "3d">("3d");
  const [camera, setCamera] = useState<"broadcast" | "goal" | "glass" | "overhead">("broadcast");
  const playRef = useRef(false);
  const cursorRef = useRef(0);
  const booth = useRef<Booth | null>(null);
  const sounds = useRef<RinkSound | null>(null);
  const speedRef = useRef(29);
  const driveRef = useRef<{ kind: string; side?: "home" | "away"; x: number; y: number }>({ kind: "", x: 0, y: 0 });
  const home = byAbbrev.get(fixture.home);
  const away = byAbbrev.get(fixture.away);

  useEffect(() => {
    let cancel = false;
    booth.current = new Booth(base());
    sounds.current = new RinkSound();
    const run = async () => {
      if (!home || !away) return;
      const homeRates = rated(home.rates, pack.players.filter((player) => player.team === fixture.home));
      const awayRates = rated(away.rates, pack.players.filter((player) => player.team === fixture.away));
      const counts = projectCounts({
        seed: fixture.seed,
        home: homeRates,
        away: awayRates,
        league: pack.league,
      });
      const skatersFor = (abbrev: string) => {
        const night = dress(pack.players.filter((player) => player.team === abbrev));
        return [...night.forwards, ...night.defense].map((player) => ({
          id: player.id,
          last: player.last,
          pos: player.pos,
          g: player.g ?? 0,
          a: player.a ?? 0,
          sog: player.sog ?? 0,
          pim: player.pim ?? 0,
          fo: player.fo ?? 0,
        }));
      };
      const tape = narrate({
        seed: fixture.seed,
        home: homeRates,
        away: awayRates,
        league: pack.league,
        counts,
        skaters: { home: skatersFor(fixture.home), away: skatersFor(fixture.away) },
        goalies: {
          home: dress(pack.players.filter((player) => player.team === fixture.home)).goalies[0]?.id,
          away: dress(pack.players.filter((player) => player.team === fixture.away)).goalies[0]?.id,
        },
      });
      if (!cancel) setEvents(forBroadcast(tape));
    };
    void run();
    return () => {
      cancel = true;
      playRef.current = false;
      booth.current?.stop();
      sounds.current?.stop();
    };
  }, [fixture.id, projected, home, away, pack, fixture.home, fixture.away]);

  useEffect(() => {
    cursorRef.current = cursor;
  }, [cursor]);

  const weights = pack.players
    .filter((player) => (player.team === fixture.home || player.team === fixture.away) && player.weightKg)
    .map((player) => player.weightKg!);
  speedRef.current = skateSpeed(weights.length ? weights.reduce((sum, kg) => sum + kg, 0) / weights.length : 90);

  const book: NameBook = {
    player: (id) => {
      const player = id ? byId.get(id) : undefined;
      return player ? { first: player.first, last: player.last } : undefined;
    },
    team: (side) => (side === "home" ? home?.nickname : away?.nickname) ?? "",
    abbrev: (side) => (side === "home" ? fixture.home : side === "away" ? fixture.away : ""),
  };

  const shown = events?.slice(0, cursor) ?? [];
  const last = shown[shown.length - 1];
  const score = last?.k === "game-end" || last?.hs != null ? { h: last?.hs ?? 0, a: last?.as ?? 0 } : { h: 0, a: 0 };

  const starters = (abbrev: string) => {
    const night = dress(pack.players.filter((player) => player.team === abbrev));
    return [...night.goalies.slice(0, 1), ...(night.pairs[0] ?? []), ...(night.lines[0] ?? [])].map((player) => ({
      last: player.last,
      pos: player.pos,
    }));
  };
  const beats =
    home && away
      ? teamIntros({
          awayCity: away.city,
          awayName: away.name,
          homeCity: home.city,
          homeName: home.name,
          away: starters(fixture.away),
          home: starters(fixture.home),
        })
      : [];
  const beat = intro != null ? beats[intro] : undefined;

  const start = () => {
    if (!events || playRef.current) return;
    sounds.current?.unlock();
    playRef.current = true;
    setPlaying(true);
    const loop = async () => {
      if (cursorRef.current === 0) {
        loose.current.on = true;
        sounds.current?.cue("team-intro", watchRef.current.volume);
        const begun = performance.now();
        while (playRef.current && performance.now() - begun < 16000) {
          const t = (performance.now() - begun) / 1000;
          const shooting = t > 8;
          const line = shooting ? "Shots on the goalies before the drop." : "Both clubs are out for a skate.";
          loose.current = {
            on: true,
            x: shooting ? Math.sin(t * 1.3) * 78 : Math.cos(t * 0.75) * 68,
            y: shooting ? Math.sin(t * 2.4) * 10 : Math.sin(t * 1.25) * 30,
            line,
          };
          driveRef.current = { kind: "practice", x: loose.current.x, y: loose.current.y };
          setSkate(line);
          await wait(120);
        }
        loose.current.on = false;
        if (playRef.current) setSkate(null);
        for (let i = 0; i < beats.length; i++) {
          if (!playRef.current) break;
          setIntro(i);
          sounds.current?.cue("team-intro", watchRef.current.volume);
          await wait(paceMs("team-intro") * watchRef.current.pace);
        }
        if (playRef.current) setIntro(null);
      }
      while (playRef.current && cursorRef.current < events.length) {
        const event = events[cursorRef.current]!;
        cursorRef.current += 1;
        setCursor(cursorRef.current);
        sounds.current?.cue(event.k, watchRef.current.volume);
        const started = Date.now();
        if (voice && VOICED.has(event.k)) {
          await booth.current?.play(clipIds(event, book));
          if (event.k === "goal") {
            const color = COLOR_LINES[Math.floor(hashSeed(`${fixture.id}:${cursorRef.current}`) % COLOR_LINES.length)]!;
            await booth.current?.play([`color/${COLOR_LINES.indexOf(color) + 1}`]);
          }
        }
        const left = paceMs(event.k) * watchRef.current.pace - (Date.now() - started);
        if (left > 0) await wait(left);
      }
      playRef.current = false;
      setIntro(null);
      setPlaying(false);
    };
    void loop();
  };

  useEffect(() => {
    if (!events || playRef.current) return;
    const open = () => sounds.current?.unlock();
    window.addEventListener("pointerdown", open);
    start();
    return () => window.removeEventListener("pointerdown", open);
  }, [events]);

  const pause = () => {
    playRef.current = false;
    loose.current.on = false;
    booth.current?.stop();
    setIntro(null);
    setSkate(null);
    setPlaying(false);
  };

  const spot = placeOf(last, Math.max(0, cursor - 1));
  if (loose.current.on) {
    driveRef.current = { kind: "practice", x: loose.current.x, y: loose.current.y };
  } else {
    driveRef.current = { kind: beat ? "team-intro" : last?.k ?? "", side: beat?.side ?? last?.side, x: spot.x, y: spot.y };
  }
  const wash = beat ? (beat.side === "home" ? home?.colors.primary : away?.colors.primary) ?? "#3ec6ff" : null;
  const lamp: -1 | 0 | 1 = last?.k === "goal" ? (last.side === "home" ? 1 : -1) : 0;
  const flash = last?.k === "goal" ? (last.side === "home" ? home?.colors.primary : away?.colors.primary) ?? "#ff1d1d" : null;
  const spoken = skate ?? (beat ? beat.line : last ? callLine(last, book) : "Waiting for the drop.");

  return (
    <section className="grid">
      <Scorebug
        away={away?.name ?? fixture.away}
        home={home?.name ?? fixture.home}
        awayScore={score.a}
        homeScore={score.h}
        clock={last?.tr ?? "20:00"}
        period={skate ? "SKATE" : last?.pt === "OT" ? "OT" : last?.pt === "SO" ? "SO" : `P${last?.p ?? 1}`}
      />
      <div className={beat ? "play intro" : "play"} data-testid="game">
        <div className="sheet">
        <LiveSheet
          driveRef={driveRef}
          speedRef={speedRef}
          picture={picture}
          home={home?.colors.primary ?? "#3ec6ff"}
          away={away?.colors.primary ?? "#ff4d6a"}
          camera={camera}
          wash={wash}
          flash={flash}
          lamp={lamp}
          classic={(sight) => (
            <Rink
              sight={sight}
              home={home?.colors.primary ?? "#3ec6ff"}
              away={away?.colors.primary ?? "#ff4d6a"}
              wash={wash}
              flash={flash}
              lamp={lamp}
            />
          )}
        />
        <div className="lower-third">
          {beat && <p className="intro-card" style={{ borderColor: wash ?? undefined }}>{beat.title}</p>}
          <Call clock={skate ? "SKATE" : beat ? "INTRO" : last?.tr}>{spoken}</Call>
        </div>
        </div>
        <div className="booth-col">
        <div className="log" data-testid="log">
          {shown.slice(-4, -1).reverse().map((event, index) => (
            <p key={`${event.tr}-${index}`} className="muted">{event.tr} {callLine(event, book)}</p>
          ))}
        </div>
        </div>
      </div>
      <div className="row">
        <Button data-testid="view-classic" onClick={() => setPicture("classic")} aria-pressed={picture === "classic"}>Classic</Button>
        <Button data-testid="view-3d" onClick={() => setPicture("3d")} aria-pressed={picture === "3d"}>3D</Button>
        {picture === "3d" && (
          <select className="select" aria-label="Camera" value={camera} onChange={(event) => setCamera(event.target.value as typeof camera)}>
            <option value="broadcast">Broadcast</option>
            <option value="goal">Goal camera</option>
            <option value="glass">Glass</option>
            <option value="overhead">Overhead</option>
          </select>
        )}
        {!playing ? <Button tone="primary" data-testid="play" onClick={start} disabled={!events}>Play</Button> : <Button onClick={pause}>Pause</Button>}
        <Button data-testid="final" onClick={() => { pause(); setCursor(events?.length ?? 0); }}>Final</Button>
        <Button onClick={() => setVoice((on) => !on)}>{voice ? "Booth on" : "Booth off"}</Button>
        <label className="muted">Sound
          <input
            aria-label="Sound"
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={watch.volume}
            onChange={(event) => {
              const volume = Number(event.target.value);
              const next = { ...watch, volume };
              setWatch(next);
              localStorage.setItem("blipit-ice:watch", JSON.stringify(next));
            }}
          />
        </label>
        <span className="muted">{fixture.venue} · seed {fixture.seed}</span>
      </div>
    </section>
  );
}

function Rink({
  sight,
  home,
  away,
  wash,
  flash,
  lamp,
}: {
  sight: Sight;
  home: string;
  away: string;
  wash: string | null;
  flash: string | null;
  lamp: -1 | 0 | 1;
}) {
  const px = (point: { x: number }) => point.x + 100;
  const py = (point: { y: number }) => point.y + 42.5;
  return (
    <svg className="rink" data-testid="rink" viewBox="0 0 200 85" role="img" aria-label="Hockey rink">
      <rect width="200" height="85" rx="28" fill="#f7fbff" />
      <rect x="1.2" y="1.2" width="197.6" height="82.6" rx="28" fill="none" stroke={wash ?? flash ?? "#f4f7fb"} strokeWidth="2.6" />
      <circle cx={100 - RINK.goalLine} cy="42.5" r="3.2" fill="#ff1d1d" opacity={lamp === -1 ? 0.95 : 0.12} />
      <circle cx={100 + RINK.goalLine} cy="42.5" r="3.2" fill="#ff1d1d" opacity={lamp === 1 ? 0.95 : 0.12} />
      <line x1={100 - RINK.blue} y1="2" x2={100 - RINK.blue} y2="83" stroke="#0a3d91" strokeWidth="1" />
      <line x1={100 + RINK.blue} y1="2" x2={100 + RINK.blue} y2="83" stroke="#0a3d91" strokeWidth="1" />
      <line x1="100" y1="2" x2="100" y2="83" stroke="#d10a0a" strokeWidth="1" />
      <line x1={100 - RINK.goalLine} y1="2" x2={100 - RINK.goalLine} y2="83" stroke="#d10a0a" strokeWidth="0.4" />
      <line x1={100 + RINK.goalLine} y1="2" x2={100 + RINK.goalLine} y2="83" stroke="#d10a0a" strokeWidth="0.4" />
      <circle cx="100" cy="42.5" r={RINK.centerRadius} fill="none" stroke="#0a3d91" strokeWidth="0.4" />
      {FACEOFFS.map((dot) => (
        <g key={`${dot.x}${dot.y}`}>
          {Math.abs(dot.x) > RINK.blue && (
            <circle cx={px(dot)} cy={py(dot)} r={RINK.faceoffRadius} fill="none" stroke="#d10a0a" strokeWidth="0.35" />
          )}
          <circle cx={px(dot)} cy={py(dot)} r="0.7" fill="#d10a0a" />
        </g>
      ))}
      {sight.home.map((point, index) => (
        <g key={`h${index}`} style={{ transform: `translate(${px(point)}px, ${py(point)}px)` }}>
          <circle r={index === 5 ? 2.2 : 1.5} fill={home} />
        </g>
      ))}
      {sight.away.map((point, index) => (
        <g key={`a${index}`} style={{ transform: `translate(${px(point)}px, ${py(point)}px)` }}>
          <circle r={index === 5 ? 2.2 : 1.5} fill={away} />
        </g>
      ))}
      <g style={{ transform: `translate(${px(sight.puck)}px, ${py(sight.puck)}px)` }}>
        <circle r="1.1" fill="#111" />
      </g>
    </svg>
  );
}
