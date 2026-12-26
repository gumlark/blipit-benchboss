import { PlayerSheet } from "./PlayerSheet";
import { Totals } from "./statGrid";
export { Totals } from "./statGrid";
import * as React from "react";
import { Table, TeamBadge, Segments } from "@blipit/sports-core/ui";
import { clock } from "@blipit/sports-core/playback";
import {
  rates,
  sumStats,
  type Team,
  type Box,
  type Season,
  type Player,
  type Stats,
} from "@blipit/league";
import type { RecordGame } from "./store";
type Go = (path: string) => void;
export const period = (n: number) => (n <= 3 ? "P" + n : n === 4 ? "OT" : n - 3 + "OT");
export function Score({
  teams,
  box,
}: {
  teams: Team[];
  box: Pick<Box, "periods" | "score" | "shots" | "shootout">;
}) {
  return (
    <div className="line-score">
      <Table
        label="Score by period"
        headers={[
          "Club",
          ...Array.from({ length: Math.max(3, box.periods.length) }, (_, i) => period(i + 1)),
          ...(box.shootout.some(Boolean) ? ["SO"] : []),
          "SOG",
          "G",
        ]}
        rows={teams.map((t, s) => [
          <TeamBadge team={t} size={32} />,
          ...Array.from(
            { length: Math.max(3, box.periods.length) },
            (_, i) => box.periods[i]?.[s] ?? "–",
          ),
          ...(box.shootout.some(Boolean) ? [box.shootout[s]] : []),
          box.shots[s],
          <strong>{box.score[s]}</strong>,
        ])}
      />
    </div>
  );
}

type Career = { p: Player; v: Stats; games: number; club: string };
export function Scoring({ teams, box }: { teams: Team[]; box: Pick<Box, "goals"> }) {
  const player = (i: number) => teams[+(i >= 20)].players[i % 20].name;
  return (
    <div className="stack">
      <h3>Scoring summary</h3>
      {!box.goals.length && <p className="muted">No goals in open play.</p>}
      {box.goals.map((goal, i) => (
        <div key={i}>
          <small>
            {period(goal.period)} · {clock(goal.clock)} · {teams[+(goal.player >= 20)].abbr} ·{" "}
            {goal.type}
          </small>{" "}
          <b>{player(goal.player)}</b>{" "}
          <span className="muted">{goal.helpers.map(player).join(" & ") || "Unassisted"}</span>
        </div>
      ))}
    </div>
  );
}
export function BoxScore({ teams, box, go }: { teams: readonly Team[]; box: Box; go: Go }) {
  const [s, set] = React.useState(0);
  const clubs = teams.map((t, i) =>
    teams[0].name === teams[1].name ? (i ? "Home · " : "Away · ") + t.name : t.name,
  );
  return (
    <section className="stack">
      <Score teams={[...teams]} box={box} />
      <Scoring teams={[...teams]} box={box} />
      <Segments
        label="Club"
        values={clubs}
        value={clubs[s]}
        change={(v) => set(clubs.indexOf(v))}
      />
      <Totals
        rows={teams[s].players.slice(0, 20).map((p, i) => ({ p, v: box.stats[s * 20 + i] }))}
        select={(p) => go("/stats/players/" + p.id)}
      />
      <small>Seed {box.seed}</small>
    </section>
  );
}

export function careerGames(history: RecordGame[], club?: string, player?: string) {
  const seen = new Set<string>();
  return history.filter((game) => {
    if (seen.has(game.box.id)) return false;
    seen.add(game.box.id);
    if (club && !game.box.teams.includes(club)) return false;
    if (!player) return true;
    return appearance(game, player, club) !== undefined;
  });
}
function appearance(game: RecordGame, id: string, club?: string) {
  for (const [s, t] of game.teams.entries()) {
    if (club && t.id !== club) continue;
    const i = t.players.findIndex((p) => p.id === id);
    if (i < 0 || i >= 20) continue;
    const v = game.box.stats[i + s * 20];
    if (v?.toi > 0) return { p: t.players[i], v, club: t.id };
  }
}
export function careers(records: RecordGame[], club?: string): Career[] {
  const players = new Map<string, { p: Player; stats: Stats[]; club: string }>();
  for (const { box, teams } of careerGames(records, club))
    box.stats.forEach((v, i) => {
      if (!v.toi) return;
      const team = teams[+(i >= 20)],
        p = team.players[i % 20];
      if (club && team.id !== club) return;
      if (!players.has(p.id)) players.set(p.id, { p, stats: [], club: team.id });
      players.get(p.id)!.stats.push(v);
    });
  return [...players.values()]
    .map(({ p, stats, club }) => ({ p, v: sumStats(stats), games: stats.length, club }))
    .sort((a, b) => b.v.goals + b.v.assists - a.v.goals - a.v.assists || b.v.goals - a.v.goals);
}
export function clubRecord(records: RecordGame[], club: string) {
  const results = careerGames(records, club).map(({ box: b }) => {
    const side = b.teams.indexOf(club),
      gf = b.score[side],
      ga = b.score[1 - side];
    const result = gf > ga ? "W" : b.period > 3 && b.forfeit !== side ? "OTL" : "L";
    return { gf, ga, result };
  });
  const count = (result: string, n = results.length) =>
    results.slice(0, n).filter((x) => x.result === result).length;
  const run = results.findIndex((r) => r.result !== results[0].result);
  const streak = results.length ? results[0].result + (run < 0 ? results.length : run) : "—";
  const gf = results.reduce((n, t) => n + t.gf, 0),
    ga = results.reduce((n, t) => n + t.ga, 0);
  return {
    gp: results.length,
    w: count("W"),
    l: count("L"),
    ot: count("OTL"),
    gf,
    ga,
    diff: gf - ga,
    streak,
    last10: [count("W", 10), count("L", 10), count("OTL", 10)].join("–"),
  };
}
const scoring = {
  Points: (v: Stats) => v.goals + v.assists,
  Goals: (v: Stats) => v.goals,
  Assists: (v: Stats) => v.assists,
  Shots: (v: Stats) => v.shots,
  "Plus/minus": (v: Stats) => v.plus,
  "Power play goals": (v: Stats) => v.pp,
  "Shorthanded goals": (v: Stats) => v.sh,
  "Faceoffs won": (v: Stats) => v.fo,
  Blocks: (v: Stats) => v.blocks,
  Hits: (v: Stats) => v.hits,
  Takeaways: (v: Stats) => v.takeaways,
  "Penalty minutes": (v: Stats) => v.pim,
  "Time on ice": (v: Stats) => v.toi,
};
const inNet = {
  Saves: (v: Stats) => v.saves,
  Shutouts: (v: Stats) => v.shutouts,
  "Save percentage": (v: Stats) => rates(v).sv,
  "Goals against average": (v: Stats) => rates(v).gaa,
  "Goalie points": scoring.Points,
  "Goalie goals": scoring.Goals,
  "Goalie assists": scoring.Assists,
  "Goalie shots on goal": scoring.Shots,
};
const metrics = { ...scoring, ...inNet };
type Category = keyof typeof metrics;
const isRate = (key: Category) => key === "Goals against average" || key === "Save percentage";
function formatLeader(key: Category, n: number) {
  if (key === "Save percentage") return (n * 100).toFixed(1) + "%";
  if (key === "Goals against average") return n.toFixed(2);
  if (key === "Time on ice") return clock(n);
  return n;
}
export function leaders(rows: Career[], metric: Category) {
  const direction = metric === "Goals against average" ? 1 : -1;
  const goalie = Object.hasOwn(inNet, metric);
  return rows
    .filter(
      ({ p, v }) =>
        (p.position === "G") === goalie && (!isRate(metric) || (v.against >= 20 && v.toi >= 1200)),
    )
    .sort((a, b) => direction * (metrics[metric](a.v) - metrics[metric](b.v)) || b.v.toi - a.v.toi);
}

type Props = { seasons?: Season[]; path: string; records: RecordGame[]; go: Go; teams: Team[] };
export function Records(props: Props) {
  return <RecordPage key={props.path} {...props} />;
}
function RecordPage({ path, records, go, teams, seasons = [] }: Props) {
  const [, , section, third, fourth] = path.split("/");
  const playerId = section === "players" ? third : third === "players" ? fourth : undefined;
  const clubId = section === "game" || section === "players" ? undefined : section;
  const [q, set] = React.useState("");
  const [scope, filter] = React.useState("All games");
  const [role, choose] = React.useState("Skaters");
  const [metric, sort] = React.useState<Category>("Points");
  const [limit, show] = React.useState(20);
  const clubs = React.useMemo(
    () =>
      new Map([...teams, ...[...records].reverse().flatMap((g) => g.teams)].map((t) => [t.id, t])),
    [teams, records],
  );
  // Prefer current branding in navigation. Box scores always render frozen rosters.
  const available = React.useMemo(
    () => new Map([...clubs, ...teams.map((t) => [t.id, t] as const)]),
    [clubs, teams],
  );
  const club = clubId ? available.get(clubId) : undefined;
  const catalog = React.useMemo(
    () =>
      scope === "All games"
        ? records
        : records.filter((r) => !!r.seasonId === (scope === "League")),
    [records, scope],
  );
  const log = React.useMemo(
    () => careerGames(catalog, clubId, playerId),
    [catalog, clubId, playerId],
  );
  const all = React.useMemo(() => careers(log, clubId), [log, clubId]);
  const rankings = React.useMemo(() => leaders(all, metric), [all, metric]);
  const totals = React.useMemo(
    () =>
      [...available.values()]
        .filter((t) => !club || t.id === club.id)
        .map((t) => ({ t, r: clubRecord(log, t.id) }))
        .filter(({ r }) => r.gp)
        .sort((a, b) => b.r.w - a.r.w || b.r.diff - a.r.diff),
    [available, club, log],
  );
  const clubPath = club ? "/stats/" + club.id : "/stats";
  const roster = all.filter(
    (r) =>
      (r.p.position === "G") === (role === "Goalies") &&
      r.p.name.toLowerCase().includes(q.toLowerCase()),
  );
  const selected = playerId ? all.find((row) => row.p.id === playerId) : undefined;
  const player =
    selected?.p ??
    (playerId
      ? [...available.values()]
          .filter((t) => !club || t.id === club.id)
          .flatMap((t) => t.players)
          .find((p) => p.id === playerId)
      : undefined);
  const showPlayer = (p: Player) => go(clubPath + "/players/" + p.id);
  const openGame = (g: RecordGame) => go("/stats/game/" + g.box.id);
  const back = (
    <button className="link" onClick={() => go("/stats")}>
      ← Career stats
    </button>
  );
  const missing = (message: string) => (
    <section className="card stack">
      <h1>Record unavailable</h1>
      <p>{message}</p>
      {back}
    </section>
  );
  if (section === "game") {
    const game = records.find((g) => g.box.id === third);
    return game ? (
      <div className="stack">
        {back}
        <h1>Box score</h1>
        <BoxScore {...game} go={go} />
      </div>
    ) : (
      missing("This game is unavailable on this device.")
    );
  }
  if (clubId && !club) return missing("This club is unavailable on this device.");
  if (playerId && !player) return missing("This player has no record for this selection.");
  if (player) {
    const clubsForPlayer = [...available.values()].filter(
      (t) =>
        t.players.some((p) => p.id === player.id) ||
        records.some((g) =>
          g.teams.some((c) => c.id === t.id && c.players.some((p) => p.id === player.id)),
        ),
    );
    const team = club ?? clubs.get(selected?.club ?? "") ?? clubsForPlayer[0];
    if (!team) return missing("Club unavailable.");
    return (
      <PlayerSheet
        team={team}
        player={player}
        records={records}
        seasons={seasons}
        club={clubId}
        clubs={clubsForPlayer}
        go={go}
      />
    );
  }
  const scoreLine = (b: Box) =>
    b.score.join(" – ") + " · " + (b.shootout.some(Boolean) ? "SO" : period(b.period));
  return (
    <div className="stack">
      <div className="row between">
        {club ? back : <h1>Career stats</h1>}
        {
          <label>
            Club
            <select
              value={club?.id ?? ""}
              onChange={(e) => go(e.target.value ? "/stats/" + e.target.value : "/stats")}
            >
              <option value="">All clubs</option>
              {[...available.values()].map((t) => (
                <option value={t.id} key={t.id}>
                  {t.city} {t.name}
                </option>
              ))}
            </select>
          </label>
        }
      </div>
      {club && (
        <div className="row between">
          <h1>
            {club.city} {club.name}
          </h1>
          {teams.some((t) => t.id === club.id) && (
            <button onClick={() => go("/teams/" + club.id + "/edit")}>Edit team</button>
          )}
        </div>
      )}
      <Segments
        label="Competition"
        values={["All games", "Exhibition", "League"]}
        value={scope}
        change={(s) => {
          filter(s);
          show(20);
        }}
      />
      {!log.length ? (
        <div className="card stack">
          <p>
            {scope === "All games"
              ? "No completed games yet. Finish a game to start this record."
              : "No completed games in this competition."}
          </p>
          <button onClick={() => go("/exhibition/new")}>New exhibition game</button>
        </div>
      ) : (
        <>
          <section className="card stack">
            <h2>{club ? "Club record" : "Team records"}</h2>
            <Table
              headers={["Club", "GP", "W", "L", "OTL", "GF", "GA", "DIFF", "Streak", "Last 10"]}
              rows={totals.map(({ t, r }) => [
                <button className="link" onClick={() => go("/stats/" + t.id)}>
                  {t.name}
                </button>,
                r.gp,
                r.w,
                r.l,
                r.ot,
                r.gf,
                r.ga,
                r.diff > 0 ? "+" + r.diff : r.diff,
                r.streak,
                r.last10,
              ])}
            />
            <small>Last 10 · Wins, losses, overtime losses</small>
          </section>
          <section className="card stack">
            <div className="row between">
              <h2>Career leaders</h2>
              <label>
                Rank by
                <select value={metric} onChange={(e) => sort(e.target.value as Category)}>
                  {Object.keys(metrics).map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            </div>
            {isRate(metric) && (
              <p className="muted">Minimum 20 minutes in goal and 20 shots faced.</p>
            )}
            {rankings.length ? (
              <Table
                headers={["Player", "Club", "GP", metric]}
                rows={rankings.slice(0, 8).map((row, i) => [
                  <button className="link" onClick={() => showPlayer(row.p)}>
                    {i + 1}. {row.p.name}
                  </button>,
                  available.get(row.club)?.abbr,
                  row.games,
                  <strong>{formatLeader(metric, metrics[metric](row.v))}</strong>,
                ])}
              />
            ) : (
              <p>No qualifying games yet.</p>
            )}
          </section>
          <section className="card stack">
            <div className="row between">
              <h2>Player totals</h2>
              <Segments
                label="Player type"
                values={["Skaters", "Goalies"]}
                value={role}
                change={choose}
              />
            </div>
            <label>
              Find a player
              <input type="search" value={q} onChange={(e) => set(e.target.value)} />
            </label>
            {roster.length ? (
              <Totals rows={roster} select={showPlayer} />
            ) : (
              <p>No matches in this group.</p>
            )}
          </section>
          <section className="card stack">
            <div className="row between">
              <h2>Game log</h2>
              <small>{log.length} games</small>
            </div>
            {log.slice(0, limit).map((g) => (
              <button key={g.box.id} className="row between" onClick={() => openGame(g)}>
                <span>
                  {g.teams[0].name} at {g.teams[1].name}
                </span>
                <strong>{scoreLine(g.box)}</strong>
              </button>
            ))}
            {limit < log.length && (
              <button onClick={() => show((n) => n + 20)}>Show more games</button>
            )}
          </section>
        </>
      )}
    </div>
  );
}
