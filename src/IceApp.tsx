import { useEffect, useMemo, useRef, useState } from "react";
import { callLine, clipIds, COLOR_LINES, VOICED } from "../packages/broadcast/src/index";
import type { NameBook } from "../packages/broadcast/src/index";
import { hashSeed, narrate, projectCounts } from "../packages/engine/src/index";
import type { LeagueRates, Rates, TapeEvent } from "../packages/engine/src/types";
import { applyFinal, dress, makeLeague, sortStandings } from "../packages/league/src/index";
import type { RosterPlayer, Standing } from "../packages/league/src/index";
import { Booth } from "./booth";
import { Rink3d } from "./rink/Rink3d";
import { sightOf } from "./rink/spots";
import { StudioIntro } from "./studio/StudioIntro";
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

const base = () => import.meta.env.BASE_URL || "/";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function IceApp() {
  const [pack, setPack] = useState<Pack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>({ page: "home" });
  const [filter, setFilter] = useState("ALL");
  const [projected, setProjected] = useState<Map<number, { away: number; home: number; outcome: "REG" | "OT" | "SO" }>>(new Map());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      setPack(makeLeague());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not build the league");
    }
  }, []);

  const byAbbrev = useMemo(() => new Map(pack?.teams.map((team) => [team.abbrev, team]) ?? []), [pack]);
  const byId = useMemo(() => {
    const map = new Map<number, RosterPlayer>();
    pack?.players.forEach((player) => map.set(player.id, player));
    return map;
  }, [pack]);

  if (error) return <main className="app"><p>{error}</p></main>;
  if (!pack) {
    return (
      <>
        <StudioIntro />
        <main className="app"><p className="muted">Setting the lines…</p></main>
      </>
    );
  }

  const projectRest = () => {
    setBusy(true);
    const next = new Map(projected);
    for (const fixture of pack.schedule) {
      if (fixture.state !== "FUT" || next.has(fixture.id)) continue;
      const home = byAbbrev.get(fixture.home);
      const away = byAbbrev.get(fixture.away);
      if (!home || !away) continue;
      const counts = projectCounts({
        seed: hashSeed(`20262027:${fixture.id}`),
        home: home.rates,
        away: away.rates,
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

  return (
    <>
      <StudioIntro />
      <main className="app">
      <header className="top">
        <button className="brand" onClick={() => setView({ page: "home" })}>
          <img src={`${base()}logo.svg`} alt="Blipit Ice" width="120" height="86" />
          <span>Season 1 · a made-up league</span>
        </button>
        <nav className="row" aria-label="Sections">
          <button className="btn ghost" data-testid="nav-standings" onClick={() => setView({ page: "table" })}>Standings</button>
          <button className="btn ghost" data-testid="nav-schedule" onClick={() => setView({ page: "schedule" })}>Schedule</button>
        </nav>
      </header>
      {view.page === "home" && <Home pack={pack} open={setView} />}
      {view.page === "table" && (
        <Standings pack={pack} projected={projected} busy={busy} onProject={projectRest} open={setView} />
      )}
      {view.page === "schedule" && (
        <Schedule
          pack={pack}
          filter={filter}
          setFilter={setFilter}
          projected={projected}
          busy={busy}
          onProject={projectRest}
          open={setView}
        />
      )}
      {view.page === "roster" && <Roster pack={pack} abbrev={view.abbrev} />}
      {view.page === "game" && (
        <GameView pack={pack} fixture={view.fixture} projected={view.projected} byId={byId} byAbbrev={byAbbrev} />
      )}
    </main>
    </>
  );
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
          <button className="btn primary" data-testid="play-next" onClick={() => open({ page: "game", fixture: next, projected: true })}>
            Play {next.away} at {next.home}
          </button>
        )}
        <button className="btn" onClick={() => open({ page: "table" })}>Standings</button>
        <button className="btn" onClick={() => open({ page: "schedule" })}>Schedule</button>
        {club && (
          <button className="btn" onClick={() => open({ page: "roster", abbrev: club.abbrev })}>
            {club.city} roster
          </button>
        )}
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
                  <td><button className="btn ghost" onClick={() => open({ page: "roster", abbrev: row.abbrev })}>{row.abbrev}</button></td>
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
            <button key={game.id} className="game-row" onClick={() => open({ page: "game", fixture: game, projected: !played })}>
              <span className="muted">{game.date.slice(5)}</span>
              <span>{game.away} at {game.home}</span>
              <span>{away == null ? "—" : `${away}–${home}`} <i className={played ? "tag real" : "tag"}>{played ? game.outcome : sim ? "PROJ" : ""}</i></span>
            </button>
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
            <p key={index}>{index + 1}. {line.map((player) => `${player.last} ${player.g ?? 0}G`).join(" · ")}</p>
          ))}
        </div>
        <div className="card">
          <h2>Defense and goal</h2>
          {night.pairs.map((pair, index) => (
            <p key={index}>Pair {index + 1}. {pair.map((player) => player.last).join(" · ")}</p>
          ))}
          <p>Goal. {night.goalies.map((goalie) => `${goalie.last}${goalie.svp ? ` ${(goalie.svp > 1 ? goalie.svp / 100 : goalie.svp).toFixed(3)}` : ""}`).join(" · ")}</p>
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
  const [picture, setPicture] = useState<"classic" | "3d">("classic");
  const [camera, setCamera] = useState<"broadcast" | "goal" | "glass" | "overhead">("broadcast");
  const playRef = useRef(false);
  const cursorRef = useRef(0);
  const booth = useRef<Booth | null>(null);
  const home = byAbbrev.get(fixture.home);
  const away = byAbbrev.get(fixture.away);

  useEffect(() => {
    let cancel = false;
    booth.current = new Booth(base());
    const run = async () => {
      if (!home || !away) return;
      const seed = hashSeed(`season-1:${fixture.id}`);
      const counts = projectCounts({ seed, home: home.rates, away: away.rates, league: pack.league });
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
        seed,
        home: home.rates,
        away: away.rates,
        league: pack.league,
        counts,
        skaters: { home: skatersFor(fixture.home), away: skatersFor(fixture.away) },
        goalies: {
          home: dress(pack.players.filter((player) => player.team === fixture.home)).goalies[0]?.id,
          away: dress(pack.players.filter((player) => player.team === fixture.away)).goalies[0]?.id,
        },
      });
      if (!cancel) setEvents(tape);
    };
    void run();
    return () => {
      cancel = true;
      playRef.current = false;
      booth.current?.stop();
    };
  }, [fixture.id, projected, home, away, pack, fixture.home, fixture.away]);

  useEffect(() => {
    cursorRef.current = cursor;
  }, [cursor]);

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

  const start = () => {
    if (!events) return;
    playRef.current = true;
    setPlaying(true);
    const loop = async () => {
      while (playRef.current && cursorRef.current < events.length) {
        const event = events[cursorRef.current]!;
        cursorRef.current += 1;
        setCursor(cursorRef.current);
        if (voice && VOICED.has(event.k)) {
          await booth.current?.play(clipIds(event, book));
          if (event.k === "goal") {
            const color = COLOR_LINES[Math.floor(hashSeed(`${fixture.id}:${cursorRef.current}`) % COLOR_LINES.length)]!;
            await booth.current?.play([`color/${COLOR_LINES.indexOf(color) + 1}`]);
          }
        } else await wait(event.k === "hit" || event.k === "faceoff" ? 40 : 70);
      }
      playRef.current = false;
      setPlaying(false);
    };
    void loop();
  };

  const pause = () => {
    playRef.current = false;
    booth.current?.stop();
    setPlaying(false);
  };

  return (
    <section className="grid">
      <div className="card board" style={{ borderTop: `6px solid ${home?.colors.primary ?? "#e7f6ff"}` }}>
        <div className="side away">
          <span className="muted">{away?.name}</span>
          <b className="score">{score.a}</b>
        </div>
        <div className="clock">
          <b>{last?.tr ?? "20:00"}</b>
          <span>{last?.pt === "OT" ? "OT" : last?.pt === "SO" ? "SO" : `P${last?.p ?? 1}`}</span>
          <span className="tag">Invented</span>
        </div>
        <div className="side">
          <span className="muted">{home?.name}</span>
          <b className="score">{score.h}</b>
        </div>
      </div>
      <div className="play" data-testid="game">
        {picture === "3d" ? (
          <Rink3d
            event={last}
            home={home?.colors.primary ?? "#3ec6ff"}
            away={away?.colors.primary ?? "#ff4d6a"}
            camera={camera}
          />
        ) : (
          <Rink event={last} home={home?.colors.primary ?? "#3ec6ff"} away={away?.colors.primary ?? "#ff4d6a"} />
        )}
        <div className="log" data-testid="log" aria-live="polite">
          {shown.slice(-12).map((event, index) => (
            <p key={`${event.p}-${event.tr}-${index}`} data-testid="log-line"><strong>{event.tr}</strong> {callLine(event, book)}</p>
          ))}
        </div>
      </div>
      <div className="row">
        <button className="btn" data-testid="view-classic" onClick={() => setPicture("classic")} aria-pressed={picture === "classic"}>Classic</button>
        <button className="btn" data-testid="view-3d" onClick={() => setPicture("3d")} aria-pressed={picture === "3d"}>3D</button>
        {picture === "3d" && (
          <select className="select" aria-label="Camera" value={camera} onChange={(event) => setCamera(event.target.value as typeof camera)}>
            <option value="broadcast">Broadcast</option>
            <option value="goal">Goal camera</option>
            <option value="glass">Glass</option>
            <option value="overhead">Overhead</option>
          </select>
        )}
        {!playing ? <button className="btn primary" data-testid="play" onClick={start} disabled={!events}>Play</button> : <button className="btn" onClick={pause}>Pause</button>}
        <button className="btn" data-testid="final" onClick={() => { pause(); setCursor(events?.length ?? 0); }}>Final</button>
        <button className="btn ghost" onClick={() => setVoice((on) => !on)}>{voice ? "Booth on" : "Booth off"}</button>
        <span className="muted">{fixture.venue}</span>
      </div>
    </section>
  );
}

function Rink({ event, home, away }: { event?: TapeEvent; home: string; away: string }) {
  const sight = sightOf(event);
  const px = (spot: { x: number }) => ((spot.x + 100) / 200) * 200;
  const py = (spot: { y: number }) => ((spot.y + 42.5) / 85) * 85;
  return (
    <svg className="rink" data-testid="rink" viewBox="0 0 200 85" role="img" aria-label="Rink">
      <rect width="200" height="85" rx="18" fill="#e7f6ff" />
      <rect x="4" y="4" width="192" height="77" rx="16" fill="none" stroke="#d0dde8" strokeWidth="3" />
      <line x1="100" y1="4" x2="100" y2="81" stroke="#ff3355" strokeWidth="2" />
      <line x1="75" y1="4" x2="75" y2="81" stroke="#2f6fed" strokeWidth="2" />
      <line x1="125" y1="4" x2="125" y2="81" stroke="#2f6fed" strokeWidth="2" />
      <circle cx="100" cy="42.5" r="8" fill="none" stroke="#2f6fed" />
      {sight.home.map((spot, index) => (
        <circle key={`h${index}`} cx={px(spot)} cy={py(spot)} r={index === 5 ? 2.4 : 1.7} fill={home} />
      ))}
      {sight.away.map((spot, index) => (
        <circle key={`a${index}`} cx={px(spot)} cy={py(spot)} r={index === 5 ? 2.4 : 1.7} fill={away} />
      ))}
      {sight.officials.map((spot, index) => (
        <rect key={`o${index}`} x={px(spot) - 0.7} y={py(spot) - 0.7} width="1.4" height="1.4" fill={index % 2 ? "#111" : "#fff"} />
      ))}
      <circle cx={px(sight.puck)} cy={py(sight.puck)} r="1.3" fill="#111" />
    </svg>
  );
}
