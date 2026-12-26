import { Table } from "@blipit/sports-core/ui";
import { clock } from "@blipit/sports-core/playback";
import { rates, type Player, type Stats } from "@blipit/league";
export const skaterHeaders = [
  "G",
  "A",
  "PTS",
  "SOG",
  "+/−",
  "PIM",
  "PPG",
  "SHG",
  "TOI",
  "FO",
  "BLK",
  "HIT",
  "TA",
  "Shifts",
];
export const goalieHeaders = [
  "SA",
  "SV",
  "GA",
  "SV%",
  "GAA",
  "SO",
  "TOI",
  "G",
  "A",
  "PTS",
  "SOG",
  "PIM",
  "TA",
];
export function statCells(v: Stats, goalie: boolean) {
  if (goalie)
    return [
      v.against,
      v.saves,
      v.against - v.saves,
      v.against ? (rates(v).sv * 100).toFixed(1) : "—",
      v.toi ? rates(v).gaa.toFixed(2) : "—",
      v.shutouts,
      clock(v.toi),
      v.goals,
      v.assists,
      <b>{v.goals + v.assists}</b>,
      v.shots,
      v.pim,
      v.takeaways,
    ];
  return [
    v.goals,
    v.assists,
    <b>{v.goals + v.assists}</b>,
    v.shots,
    v.plus,
    v.pim,
    v.pp,
    v.sh,
    clock(v.toi),
    v.fo + "/" + v.draws,
    v.blocks,
    v.hits,
    v.takeaways,
    v.shifts,
  ];
}
type Row = { p: Player; v: Stats; games?: number };

export function Totals({ rows, select }: { rows: Row[]; select: (p: Player) => void }) {
  return (
    <div className="stack">
      {[false, true].map((goalie) => {
        const group = rows.filter((r) => (r.p.position === "G") === goalie);
        return group.length ? (
          <Table
            key={String(goalie)}
            headers={[
              goalie ? "Goalies" : "Skaters",
              "GP",
              ...(goalie ? goalieHeaders : skaterHeaders),
            ]}
            rows={group.map(({ p, v, games }) => [
              <button className="link" onClick={() => select(p)}>
                #{p.number} {p.name}
              </button>,
              games ?? +(v.toi > 0),
              ...statCells(v, goalie),
            ])}
          />
        ) : null;
      })}
    </div>
  );
}
