import * as React from "react";
import { info, type Game, type Side } from "@blipit/engine";
import { rates, sumStats, type Stats } from "@blipit/league";
import { clock } from "@blipit/sports-core/playback";
import { Crest, Segments } from "@blipit/sports-core/ui";
import { careers, Totals } from "./Records";
import type { RecordGame } from "./store";
import "./live-stats.css";

const modes = ["Live", "Career"] as const;
export type Scope = (typeof modes)[number];
type Previous = ReadonlyMap<string, { games: number; v: Stats }>;

// History is immutable between final whistles. Recompute only when it changes.
// At FINAL the current game can already be in the archive on the next render.
export function previousTotals(records: RecordGame[], current: string): Previous {
  const previous = careers(records.filter((r) => r.box.id !== current));
  return new Map(previous.map((row) => [row.p.id, row]));
}

export function playerLine(game: Game, index: number, previous?: Previous) {
  const p = info(game, index);
  const now = game.stats[index];
  const prior = previous?.get(p.id);
  return {
    p,
    games: (prior?.games ?? 0) + Number(now.toi > 0),
    v: prior ? sumStats([prior.v, now]) : now,
  };
}

type Shared = { game: Game; previous?: Previous };

export function LiveStats({
  game,
  previous,
  side,
  scope,
  changeSide,
  changeScope,
  onPlayer,
}: Shared & {
  side: Side;
  scope: Scope;
  changeSide: (s: Side) => void;
  changeScope: (s: Scope) => void;
  onPlayer: (index: number) => void;
}) {
  const [away, home] = game.teams;
  const labels =
    away.name === home.name
      ? ["Away · " + away.name, "Home · " + home.name]
      : [away.name, home.name];
  const roster = game.teams[side].players.slice(0, 20);
  return (
    <details open className="live-stats">
      <summary>Player stats</summary>
      <div className="row between">
        <Segments
          label="Team stats"
          values={labels}
          value={labels[side]}
          change={(label) => changeSide(label === labels[0] ? 0 : 1)}
        />
        <Segments label="Player totals" values={modes} value={scope} change={changeScope} />
      </div>
      {scope === "Career" && (
        <p className="muted">Today's lineup · All clubs and competitions, including this game.</p>
      )}
      <Totals
        rows={roster.map((_, i) =>
          playerLine(game, side * 20 + i, scope === "Career" ? previous : undefined),
        )}
        select={(p) => onPlayer(side * 20 + roster.indexOf(p))}
      />
    </details>
  );
}

type Measurement = [string, string | number];
const percentage = (total: number, attempts: number) =>
  attempts ? ((100 * total) / attempts).toFixed(1) + "%" : "—";

function measures(stats: Stats, games: number, goalie: boolean): Measurement[] {
  const scoring: Measurement[] = [
    ["Goals", stats.goals],
    ["Assists", stats.assists],
    ["Points", stats.goals + stats.assists],
    ["Shots on goal", stats.shots],
  ];
  const time: Measurement[] = [
    ["Games", games],
    ["Ice time", clock(stats.toi)],
  ];
  const checks: Measurement[] = [
    ["Penalty min", stats.pim],
    ["Takeaways", stats.takeaways],
  ];
  if (goalie)
    return [
      ["Shots faced", stats.against],
      ["Saves", stats.saves],
      ["Goals against", stats.against - stats.saves],
      ["Save %", percentage(stats.saves, stats.against)],
      ["GAA", stats.toi ? rates(stats).gaa.toFixed(2) : "—"],
      ["Shutouts", stats.shutouts],
      ...time,
      ...scoring,
      ...checks,
    ];
  return [
    ...scoring,
    ["Shooting %", percentage(stats.goals, stats.shots)],
    ["Plus/minus", stats.plus > 0 ? "+" + stats.plus : stats.plus],
    ["Faceoffs", stats.fo + "/" + stats.draws],
    ["Faceoff %", percentage(stats.fo, stats.draws)],
    ["Power play G", stats.pp],
    ["Short-handed G", stats.sh],
    ["Hits", stats.hits],
    ["Blocks", stats.blocks],
    ...time,
    ...checks,
    ["Shifts", stats.shifts],
    ["Avg shift", stats.shifts ? clock(stats.toi / stats.shifts) : "—"],
  ];
}
function Figures({ label, items }: { label: string; items: Measurement[] }) {
  return (
    <dl className="live-stats-grid" aria-label={label}>
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function PlayerDetails({
  game,
  index,
  previous,
  initial,
}: Shared & { index: number; initial: Scope }) {
  const [scope, change] = React.useState(initial);
  const { p, v, games } = playerLine(game, index, scope === "Career" ? previous : undefined);
  const b = game.players[index],
    team = game.teams[b.side];
  const goalie = p.position === "G";
  const assignment = goalie
    ? team.starter === b.slot
      ? "Starter"
      : "Backup"
    : b.slot < 12
      ? "Line " + (Math.floor(b.slot / 3) + 1)
      : "Pair " + (Math.floor((b.slot - 12) / 2) + 1);
  const active = game.active[b.side].includes(index);
  const status =
    game.phase === "final"
      ? "Final"
      : game.ejected.includes(index)
        ? "Ejected"
        : game.penalties.some((q) => q.i === index)
          ? "Penalty box"
          : active
            ? "On ice"
            : "Bench";
  const skills: Measurement[] = [
    ["Skating", p.skating],
    ["Shooting", p.shot],
    ["Passing", p.passing],
    ["Defense", p.defense],
    ["Awareness", p.awareness],
    ["Reflexes", p.reflexes],
    ["Stamina", p.stamina],
    ["Discipline", p.discipline],
    ["Aggression", p.aggression],
    ["Creativity", p.creativity],
  ];
  return (
    <section className="live-stats-card" aria-label="Player card">
      <div className="live-stats-id" style={{ borderColor: team.primary }}>
        <Crest name={team.crest} primary={team.primary} secondary={team.secondary} size={48} />
        <div>
          <strong>
            {team.city} {team.name}
          </strong>
          <div>
            {p.position} · {assignment} · {goalie ? "Catches" : "Shoots"}{" "}
            {p.hand === "L" ? "left" : "right"}
          </div>
        </div>
        <b>#{p.number}</b>
      </div>
      <div className="row between">
        <Segments label="Player card totals" values={modes} value={scope} change={change} />
        <small>{scope === "Career" ? "Includes this game" : "This game"}</small>
      </div>
      <Figures label={scope + " statistics"} items={measures(v, games, goalie)} />
      <div className="live-stats-reads">
        <div className="row between">
          <h3>{status}</h3>
          {active && game.phase === "play" && !goalie && <small>Shift {clock(b.shift / 5)}</small>}
        </div>
        <p>{b.trace}</p>
        <p className="muted">Previous task · {b.memory || "Opening shift"}</p>
        <Figures
          label="Current condition"
          items={[
            ["Energy", Math.round(b.energy * 100) + "%"],
            ["Confidence", Math.round(b.confidence * 100) + "%"],
            ["Reaction", (b.reaction / 5).toFixed(1) + " s"],
          ]}
        />
      </div>
      <details>
        <summary>Ratings and tendencies</summary>
        <Figures label="Ratings and tendencies" items={skills} />
      </details>
    </section>
  );
}
