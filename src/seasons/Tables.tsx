import { ConfirmWindow } from "@gumlark/blipit-components/game";
import { PlayerSheet } from "../PlayerSheet";
import * as React from "react";
import { Trophy, Medal, ChevronRight, ArrowLeft } from "lucide-react";
import { Crest, Segments, Table, TeamBadge } from "@blipit/sports-core/ui";
import {
  standings,
  seeds,
  seasonTotals,
  finalsMvp,
  nextStarter,
  rates,
  winner,
  inGame,
  type Season,
  type Fixture,
  type Team,
  type Stats,
  type Standing,
  type Total,
} from "@blipit/league";
import { clubPath, playerPath, root, standingsLine, type SeasonProps } from "./shared";
import { scopedKey } from "../librarySelection";

interface Detail {
  season: Season;
  go: SeasonProps["go"];
}
const diff = (n: number) => (n > 0 ? "+" + n : String(n));
const time = (total: number) =>
  Math.floor(total / 60) + ":" + String(Math.floor(total) % 60).padStart(2, "0");
const record = (row: Standing) => standingsLine(row.w, row.l, row.otl);
export const resultLabel = (f: Fixture, winnerFirst = false) =>
  f.box
    ? (winnerFirst && winner(f) === f.home ? [...f.box.score].reverse() : f.box.score).join("–") +
      (f.box.shootout.some(Boolean) ? " SO" : f.box.period > 3 ? " OT" : "")
    : "";
function Shield({ team, size = 28 }: { team: Team; size?: number }) {
  return <Crest name={team.crest} primary={team.primary} secondary={team.secondary} size={size} />;
}
export function TeamLink({ season: s, go, index }: { index: number } & Detail) {
  const team = s.teams[index];
  return (
    <button className="link" onClick={() => go(clubPath(s, index))}>
      <Shield team={team} />
      {team.name}
    </button>
  );
}

export function StandingsTable({ season: s, go }: Detail) {
  const rows = standings(s),
    selected = seeds(s, rows);
  const [expanded, expand] = React.useState(false);
  return (
    <section className="card stack">
      <div className="row between">
        <h2>Standings</h2>
        <small>Regular season · {s.qualifiers} playoff places</small>
      </div>
      {Array.from({ length: s.teams.length === 16 ? 4 : 1 }, (_, division) => {
        const conference = Math.floor(division / 2);
        const table = rows.filter(
          (r) => s.teams.length === 8 || Math.floor(r.team / 4) === division,
        );
        return (
          <div key={division}>
            {s.teams.length === 16 && (
              <h3>
                {s.conferences[conference]} · {s.divisions[division]}
              </h3>
            )}
            <div
              className={expanded ? "scroll season-standings" : "scroll season-standings compact"}
            >
              <table>
                <thead>
                  <tr>
                    {["Club", "Pts", "GP", "W", "L", "OTL", "RW", "ROW", "GF", "GA", "+ / −"].map(
                      (h) => (
                        <th key={h} scope="col">
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {table.map((r) => {
                    const seed = selected[conference].indexOf(r.team) + 1;
                    return (
                      <tr key={r.team} className={s.managed === r.team ? "my-row" : ""}>
                        <td>
                          <span className={"season-seed " + (seed ? "qualified" : "")}>
                            {seed || "·"}
                          </span>
                          <TeamLink season={s} go={go} index={r.team} />
                        </td>
                        <td>
                          <strong>{r.points}</strong>
                        </td>
                        <td>{r.played}</td>
                        <td>{r.w}</td>
                        <td>{r.l}</td>
                        <td>{r.otl}</td>
                        <td>{r.rw}</td>
                        <td>{r.row}</td>
                        <td>{r.gf}</td>
                        <td>{r.ga}</td>
                        <td>{diff(r.diff)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      <button
        className="season-stat-toggle"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        {expanded ? "Show summary" : "Show all columns"}
      </button>
      <details>
        <summary>Points and playoff seeding</summary>
        <p>
          Two points for a win, one for an overtime or shootout loss. A voluntary empty net during
          an overtime loss forfeits that point. Ties break on fewer games, regulation wins,
          regulation and overtime wins, all wins, differential, goals for and a seeded draw.
        </p>
        <p>
          {s.teams.length === 16
            ? "Each conference sends both division winners, followed by the two best remaining records."
            : "The highest ranked " + s.qualifiers + " teams qualify."}{" "}
          Numbers beside clubs show current seeds. The highlighted row is your club.
        </p>
      </details>
    </section>
  );
}

export function Bracket({ season: s, go }: Detail) {
  if (!s.series.length) return null;
  return (
    <section className="stack card">
      <h2>Playoff bracket</h2>
      <div className="season-bracket">
        {Array.from(new Set(s.series.map((r) => r.round)), (round) => (
          <div key={round} className="stack">
            {s.series
              .filter((r) => r.round === round)
              .map((r) => (
                <div key={r.id} className="series-tile">
                  <small>
                    {r.title} · Best of {r.best}
                  </small>
                  {[r.high, r.low].map((team, i) => (
                    <div className="row between" key={team}>
                      <TeamLink season={s} go={go} index={team} />
                      <strong>
                        {r.winner === team && <CheckMark />} {r.wins[i]}
                      </strong>
                    </div>
                  ))}
                  <div className="row">
                    {s.games
                      .filter((f) => f.series === r.id && f.box)
                      .map((f, i) => {
                        const score = s.teams[winner(f)].abbr + " " + resultLabel(f, true);
                        return (
                          <button
                            className="link"
                            key={f.id}
                            aria-label={score + " · " + r.title + " game " + (i + 1) + " box score"}
                            onClick={() => go(root(s) + "/games/" + f.id)}
                          >
                            {score}
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
          </div>
        ))}
      </div>
    </section>
  );
}
function CheckMark() {
  return (
    <span aria-label="Advanced" className="season-accent">
      ✓
    </span>
  );
}

type Sort =
  | "Points"
  | "Goals"
  | "Assists"
  | "Shots"
  | "Hits"
  | "Blocks"
  | "Saves"
  | "SV%"
  | "GAA"
  | "Shutouts";
const sortOptions: Sort[] = [
  "Points",
  "Goals",
  "Assists",
  "Shots",
  "Hits",
  "Blocks",
  "Saves",
  "SV%",
  "GAA",
  "Shutouts",
];
// Keep the league filters and the club report separate. A player link sets
// the destination's period before navigation, without changing its URL.
const periods = ["Regular season", "Playoffs"] as const;
const reportKey = (s: Season, i: number) => scopedKey("ice:report:" + s.id + ":" + i);
const temporary = new Map<string, string>();
function rememberFilter(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
    temporary.delete(key);
  } catch {
    temporary.set(key, value);
  }
}
function useFilter<T extends string>(key: string, choices: readonly T[]) {
  const [value, set] = React.useState<T>(() => {
    let stored = temporary.get(key);
    if (stored === undefined) {
      try {
        stored = sessionStorage.getItem(key) ?? undefined;
      } catch {
        // A private tab may disable storage.
      }
    }
    return choices.find((choice) => choice === stored) ?? choices[0];
  });
  function change(next: string) {
    const choice = choices.find((candidate) => candidate === next);
    if (!choice) return;
    set(choice);
    rememberFilter(key, choice);
  }
  return [value, change] as const;
}
function openPlayer(s: Season, go: Detail["go"], row: Total, phase: (typeof periods)[number]) {
  rememberFilter(reportKey(s, row.team), phase);
  go(playerPath(s, row.team, row.slot));
}
export function Leaders({ season: s, go }: Detail) {
  const [sort, choose] = useFilter(scopedKey("ice:leaders:sort:" + s.id), sortOptions);
  const [phase, select] = useFilter(
    scopedKey("ice:leaders:period:" + s.id),
    s.series.length ? periods : (["Regular season"] as const),
  );
  const rows = React.useMemo(
    () => seasonTotals(s, phase === "Playoffs" ? "playoffs" : "regular"),
    [s, phase],
  );
  const played = s.games.filter((f) => f.box && !!f.series === (phase === "Playoffs"));
  const minToi = (i: number) => played.filter((f) => inGame(f, i)).length * 1200;
  const isGoalie = sortOptions.indexOf(sort) >= 6;
  const qualified = sort === "SV%" || sort === "GAA";
  const value = ({ stats: v, points }: Total) =>
    ({
      Points: points,
      Goals: v.goals,
      Assists: v.assists,
      Shots: v.shots,
      Hits: v.hits,
      Blocks: v.blocks,
      Saves: v.saves,
      "SV%": rates(v).sv,
      GAA: rates(v).gaa,
      Shutouts: v.shutouts,
    })[sort];
  const display = (r: Total) =>
    sort === "SV%"
      ? (100 * value(r)).toFixed(1) + "%"
      : sort === "GAA"
        ? value(r).toFixed(2)
        : value(r);
  const leaders = rows
    .filter(
      (r) =>
        r.gp &&
        r.slot >= 18 === isGoalie &&
        (!qualified || (r.stats.toi >= minToi(r.team) && r.stats.against)),
    )
    .sort((a, b) => (sort === "GAA" ? 1 : -1) * (value(a) - value(b)) || b.stats.toi - a.stats.toi);
  return (
    <section className="stack card">
      <div className="row between">
        <h2>Season leaders</h2>
        {s.series.length > 0 && (
          <Segments label="Leaders period" values={periods} value={phase} change={select} />
        )}
      </div>
      <label>
        Category
        <select value={sort} onChange={(e) => choose(e.target.value)}>
          {sortOptions.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {qualified && (
        <p className="muted">At least 20 minutes in net per club game and one shot faced.</p>
      )}
      {!leaders.length ? (
        <p className="muted">No qualifying games yet.</p>
      ) : (
        <div>
          {leaders.slice(0, 8).map((r, i) => (
            <div className="season-leader" key={r.team + "-" + r.slot}>
              <span className="muted">{i + 1}</span>
              <Shield team={s.teams[r.team]} />
              <button className="link" onClick={() => openPlayer(s, go, r, phase)}>
                {r.player.name}
              </button>
              <small>{s.teams[r.team].abbr}</small>
              <strong>{display(r)}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function Winner({ season: s, go }: Detail) {
  if (!s.champion) return null;
  const team = s.teams.find((t) => t.id === s.champion)!;
  const mvp = finalsMvp(s);
  return (
    <section
      className="season-winner card"
      style={{
        borderColor: team.secondary,
        background: "linear-gradient(110deg, " + team.primary + "72, var(--panel))",
      }}
    >
      <Shield team={team} size={104} />
      <div className="stack">
        <small className="row">
          <Trophy size={20} /> Season {s.year} champions
        </small>
        <h2>
          {team.city} {team.name}
        </h2>
        {mvp && (
          <button className="link" onClick={() => openPlayer(s, go, mvp, "Playoffs")}>
            <Medal />
            Final MVP · {mvp.player.name}
          </button>
        )}
      </div>
    </section>
  );
}
export function Memorable({ season: s, go }: Detail) {
  const played = s.games.filter((f) => f.box);
  if (!played.length) return null;
  const notable: [string, (f: Fixture) => number][] = [
    [
      "Biggest comeback",
      (f) => {
        const sign = winner(f) === f.away ? 1 : -1;
        let gap = 0,
          max = 0;
        for (const goal of f.box!.goals) {
          gap += goal.player < 20 ? -sign : sign;
          max = Math.max(gap, max);
        }
        return max;
      },
    ],
    [
      "Longest game",
      (f) => {
        const { period, goals, shootout } = f.box!;
        if (period === 3) return 3600;
        if (shootout.some(Boolean)) return 3900;
        return 3600 + (period - 3) * (f.series ? 1200 : 300) - (goals.at(-1)?.clock ?? 0);
      },
    ],
    ["Most shots", (f) => f.box!.shots[0] + f.box!.shots[1]],
  ];
  return (
    <section className="stack card">
      <h2>Games to remember</h2>
      {notable.map(([label, by]) => {
        const best = played.reduce((x, y) => (by(x) >= by(y) ? x : y));
        if (!by(best)) return null;
        return (
          <button
            className="row between"
            key={label}
            onClick={() => go(root(s) + "/games/" + best.id)}
          >
            <span>
              {label} · Day {best.day}
            </span>
            <span className="row">
              {s.teams[best.away].abbr} {resultLabel(best)} {s.teams[best.home].abbr}
              <ChevronRight size={16} />
            </span>
          </button>
        );
      })}
    </section>
  );
}

const statColumns = (r: Stats, goalie: boolean) =>
  goalie
    ? [
        time(r.toi),
        r.against,
        r.saves,
        r.against ? (rates(r).sv * 100).toFixed(1) + "%" : "—",
        r.toi ? rates(r).gaa.toFixed(2) : "—",
        r.shutouts,
        r.against - r.saves,
        r.goals,
        r.assists,
        r.goals + r.assists,
        r.shots,
        r.pim,
        r.takeaways,
      ]
    : [
        time(r.toi),
        r.goals,
        r.assists,
        r.goals + r.assists,
        r.shots,
        diff(r.plus),
        r.pim,
        r.pp,
        r.sh,
        r.blocks,
        r.hits,
        r.fo + "/" + r.draws,
        r.takeaways,
        r.shifts,
      ];
const statLabels = (goalie: boolean) =>
  goalie
    ? ["TOI", "SA", "SV", "SV%", "GAA", "SO", "GA", "G", "A", "PTS", "SOG", "PIM", "TA"]
    : ["TOI", "G", "A", "PTS", "S", "+/−", "PIM", "PP", "SH", "BLK", "HIT", "FO", "TA", "Shifts"];
export function TeamReport({
  season: s,
  go,
  index,
  playerId,
  save,
  seasons,
  records,
}: Detail & {
  records: SeasonProps["records"];
  index: number;
  playerId?: string;
  save: SeasonProps["save"];
  seasons: Season[];
}) {
  const [confirm, show] = React.useState(false);
  const [phase, change] = useFilter(reportKey(s, index), periods);
  const team = s.teams[index],
    rows = standings(s);
  const recordRow = rows.find((r) => r.team === index);
  const slot = team?.players.findIndex((p) => p.id === playerId) ?? -1;
  const player = team?.players[slot];
  const completed = s.games.filter((g) => g.box && inGame(g, index));
  const games = completed.filter((f) => !!f.series === (phase === "Playoffs"));
  const totals = seasonTotals(s, phase === "Playoffs" ? "playoffs" : "regular").filter(
    (r) => r.team === index,
  );
  if (!team || !recordRow || (playerId && !player))
    return (
      <div className="card stack">
        <h2>Unavailable in this roster</h2>
        <button onClick={() => go(root(s))}>Back to league</button>
      </div>
    );
  if (player)
    return (
      <PlayerSheet
        team={team}
        player={player}
        records={records}
        seasons={seasons}
        go={go}
        origin={{ season: s, index, slot, playoffs: phase === "Playoffs", change }}
      />
    );
  const roster = (goalie: boolean) => totals.filter((r) => r.slot >= 18 === goalie);
  const reason = nextStarter(s, index);
  return (
    <div className="stack">
      <div className="row between">
        <button onClick={() => go(root(s))}>
          <ArrowLeft size={16} />
          League
        </button>
        {!s.champion && s.managed < 0 ? (
          <button className="primary" onClick={() => show(true)}>
            Manage this team
          </button>
        ) : null}
      </div>
      <div className="row between">
        <TeamBadge team={team} size={72} />
        <strong>
          {record(recordRow)} · {recordRow.points} points
        </strong>
      </div>
      <div className="card stack">
        <div className="row between">
          <strong>
            {recordRow.gf} GF · {recordRow.ga} GA · {diff(recordRow.diff)} differential
          </strong>
          <button className="link" onClick={() => go("/stats/" + team.id)}>
            Club history
          </button>
        </div>
        {!s.champion && (
          <p>
            Projected starter · {team.players[reason].name}{" "}
            {reason !== team.starter ? "(rotation)" : ""}
          </p>
        )}
      </div>
      <Segments label="Stats period" values={periods} value={phase} change={change} />
      {[false, true]
        .filter((goalie) => roster(goalie).length)
        .map((goalie) => (
          <section className="stack card" key={String(goalie)}>
            <h2>{goalie ? "Goaltending" : "Skating"}</h2>
            <Table
              headers={["Player", "GP", ...statLabels(goalie)]}
              rows={roster(goalie).map((r) => [
                <button className="link" onClick={() => go(playerPath(s, index, r.slot))}>
                  {r.player.name}
                </button>,
                r.gp,
                ...statColumns(r.stats, goalie),
              ])}
            />
          </section>
        ))}
      {team.players.length > 20 && (
        <section className="card">
          <small>Scratches</small>
          <div className="row">
            {team.players.slice(20).map((p, i) => (
              <button className="link" key={p.id} onClick={() => go(playerPath(s, index, i + 20))}>
                {p.name}
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="card stack">
        <h2>Game log</h2>
        {games.length ? (
          <Table
            headers={["Day · Matchup", "Score"]}
            rows={games
              .slice()
              .reverse()
              .map((g) => [
                <button className="link" onClick={() => go(root(s) + "/games/" + g.id)}>
                  {g.day} · {s.teams[g.away].abbr} at {s.teams[g.home].abbr}
                </button>,
                resultLabel(g),
              ])}
          />
        ) : (
          <p className="muted">No games in this section yet.</p>
        )}
      </section>
      {confirm && (
        <ConfirmWindow
          title={"Manage " + team.name + "?"}
          goAhead="Take charge"
          isSafe
          onClose={() => show(false)}
          onGoAhead={() => {
            save({ ...s, managed: index });
            show(false);
          }}
        >
          <p>This is your club for the rest of this season.</p>
        </ConfirmWindow>
      )}
    </div>
  );
}
