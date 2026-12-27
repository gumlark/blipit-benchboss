import * as React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { rates, type Team, type Player, type Season, type Stats } from "@blipit/league";
import { CareerCard, Crest, Segments, Table, type CardColumn } from "@blipit/sports-core/ui";
import { clock } from "@blipit/sports-core/playback";
import type { RecordGame } from "./store";
import { cardHistory, periodKey, cardFact, summarize, type RecordPart } from "./cardHistory";
import { statCells, skaterHeaders, goalieHeaders, Totals } from "./statGrid";
import { playerPath, root, clubPath, clubName } from "./seasons/shared";
import "./playerCard.css";

const column = (short: string, name: string, extra = false): CardColumn => ({ short, name, extra });
const gamesColumn = column("GP", "Games played");
const scoring = [column("G", "Goals"), column("A", "Assists"), column("PTS", "Points")];
const details = [
  column("SOG", "Shots on goal", true),
  column("PIM", "Penalty minutes", true),
  column("TA", "Takeaways", true),
  column("TOI", "Time on ice", true),
];
const skaters = [
  gamesColumn,
  ...scoring,
  column("+/−", "Plus or minus", true),
  column("PPG", "Power play goals", true),
  column("SHG", "Shorthanded goals", true),
  column("HIT", "Hits", true),
  column("BLK", "Blocked shots", true),
  column("FO", "Faceoffs won and taken", true),
  column("SHF", "Shifts", true),
  ...details,
];
const keepers = [
  gamesColumn,
  column("SV%", "Save percentage"),
  column("GAA", "Goals against average"),
  column("SO", "Shutouts"),
  column("SA", "Shots against", true),
  column("SV", "Saves", true),
  column("GA", "Goals against", true),
  ...scoring.map((c) => ({ ...c, extra: true })),
  ...details,
];
export function cardValues(v: Stats, goalie: boolean, games: number) {
  const points = [v.goals, v.assists, v.goals + v.assists];
  const extra = [v.shots, v.pim, v.takeaways, clock(v.toi)];
  return goalie
    ? [
        games,
        v.against ? rates(v).sv.toFixed(3).replace(/^0/, "") : "—",
        v.toi ? rates(v).gaa.toFixed(2) : "—",
        v.shutouts,
        v.against,
        v.saves,
        v.against - v.saves,
        ...points,
        ...extra,
      ]
    : [
        games,
        ...points,
        v.plus > 0 ? "+" + v.plus : v.plus,
        v.pp,
        v.sh,
        v.hits,
        v.blocks,
        v.fo + "/" + v.draws,
        v.shifts,
        ...extra,
      ];
}
const positions = { G: "Goaltender", D: "Defense", LW: "Left wing", RW: "Right wing", C: "Center" };

type Props = {
  team: Team;
  player: Player;
  records: RecordGame[];
  seasons: Season[];
  go: (to: string, replace?: boolean) => void;
  club?: string;
  origin?: {
    season: Season;
    index: number;
    slot: number;
    playoffs: boolean;
    change: (v: string) => void;
  };
  clubs?: Team[];
};
export function PlayerSheet({ team, player, records, seasons, go, club, origin, clubs }: Props) {
  const { rows, all, league } = React.useMemo(
    () => cardHistory(player.id, seasons, records, club),
    [player.id, seasons, records, club],
  );
  const [pick, set] = React.useState(() =>
    origin ? periodKey(origin.season, origin.playoffs) : "all",
  );
  const [limit, expand] = React.useState(20);
  const goalie = player.position === "G";
  const parts: RecordPart[] = [
    ...rows,
    { key: "all", label: "All games", games: all },
    { key: "league", label: "League", games: league },
  ];
  const chosen = parts.find((r) => r.key === pick) ?? {
    key: pick,
    label: pick === "exhibition" ? "Exhibition" : "Playoffs",
    games: [],
  };
  const stats = summarize(chosen.games);
  const choose = (key: string) => {
    set(key);
    expand(20);
    if (origin && [true, false].some((po) => periodKey(origin.season, po) === key))
      origin.change(key.endsWith("/po") ? "Playoffs" : "Regular season");
  };
  const exit = origin ? clubPath(origin.season, origin.index) : club ? "/stats/" + club : "/stats";
  const move = (offset: number) => {
    if (!origin) return;
    const next = origin.slot + offset;
    if (team.players[next]) go(playerPath(origin.season, origin.index, next), true);
  };
  const current = origin?.season;
  const names = origin ? ["Regular season", "Playoffs"] : ["All games", "Exhibition", "League"];
  const keys = current
    ? [periodKey(current, false), periodKey(current, true)]
    : ["all", "exhibition", "league"];
  const label = chosen.group ? [chosen.group, chosen.label].join(" · ") : chosen.label;
  const fact = cardFact(chosen.games, goalie);
  const selected = rows.some((r) => r.key === pick);
  const display = selected || !chosen.games.length ? rows : [...rows, { ...chosen, total: true }];
  const seasonsByPeriod = new Map(
    seasons.flatMap((s) => [false, true].map((po) => [periodKey(s, po), s] as const)),
  );
  return (
    <div className="stack player-report">
      <div className="card-controls">
        <button onClick={() => go(exit)}>
          <ArrowLeft size={17} />
          {origin || club ? team.name : "Career stats"}
        </button>
        {origin && <button onClick={() => go("/stats/players/" + player.id)}>Career stats</button>}
      </div>
      {origin && (
        <nav className="card-controls" aria-label="Team roster">
          <button aria-label="Previous player" disabled={!origin.slot} onClick={() => move(-1)}>
            <ArrowLeft size={17} />
            Previous
          </button>
          <strong>
            {origin.slot + 1} of {team.players.length}
          </strong>
          <button
            aria-label="Next player"
            disabled={origin.slot === team.players.length - 1}
            onClick={() => move(1)}
          >
            Next
            <ArrowRight size={17} />
          </button>
        </nav>
      )}
      <CareerCard
        key={player.id}
        number={player.number}
        name={player.name}
        club={clubName(team)}
        basics={
          positions[player.position] +
          " · " +
          (goalie ? "Catches" : "Shoots") +
          (player.hand === "L" ? " left" : " right")
        }
        color={team.primary}
        badge={
          <Crest name={team.crest} primary={team.primary} secondary={team.secondary} size={72} />
        }
        columns={goalie ? keepers : skaters}
        caption={goalie ? "Goaltending by season" : "Skating by season"}
        selected={pick}
        select={choose}
        fact={fact}
        message={
          !chosen.games.length
            ? origin && origin.slot >= 20 && pick.startsWith(origin.season.id + "/")
              ? "Scratched for this season."
              : "No ice time in this selection."
            : undefined
        }
        rows={display.map(({ games, ...rest }) => {
          const season = seasonsByPeriod.get(rest.key);
          return {
            ...rest,
            groupId: season?.franchise,
            seasonId: season?.id,
            values: cardValues(summarize(games), goalie, games.length),
          };
        })}
      />
      {clubs && (club || clubs.length > 1) && (
        <div className="row" role="group" aria-label="Club records">
          {clubs.map((t) => (
            <button
              key={t.id}
              aria-pressed={club === t.id}
              onClick={() => go("/stats/" + t.id + "/players/" + player.id)}
            >
              <Crest name={t.crest} primary={t.primary} secondary={t.secondary} size={26} />
              {clubName(t)}
            </button>
          ))}
          <button aria-pressed={!club} onClick={() => go("/stats/players/" + player.id)}>
            All clubs
          </button>
        </div>
      )}
      <section className="stack card" aria-label="Games">
        <div className="row between">
          <h2>Game log</h2>
          <Segments
            label={origin ? "Stats period" : "Competition"}
            values={names}
            value={names[keys.indexOf(pick)] ?? ""}
            change={(v) => choose(keys[names.indexOf(v)])}
          />
        </div>
        <p role="status">
          {label} · {chosen.games.length} {chosen.games.length === 1 ? "game" : "games"}
        </p>
        {chosen.games.length > 0 && (
          <>
            <details>
              <summary>Full totals</summary>
              <Totals
                rows={[{ p: player, games: chosen.games.length, v: stats }]}
                select={() => go(exit)}
              />
            </details>
            <Table
              label={goalie ? "Goaltending game log" : "Skating game log"}
              headers={["Matchup", "Final", ...(goalie ? goalieHeaders : skaterHeaders)]}
              rows={chosen.games.slice(0, limit).map((g) => [
                <button
                  className="link"
                  onClick={() =>
                    go(
                      g.season ? root(g.season) + "/games/" + g.fixture : "/stats/game/" + g.box.id,
                    )
                  }
                >
                  {g.day ? "Day " + g.day + " · " : ""}
                  {g.teams[0].abbr} at {g.teams[1].abbr}
                </button>,
                g.box.score.join("–") +
                  (g.box.shootout.some(Boolean) ? " SO" : g.box.period > 3 ? " OT" : ""),
                ...statCells(g.v, goalie),
              ])}
            />
            {limit < chosen.games.length && (
              <button onClick={() => expand((n) => n + 20)}>Show more games</button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
