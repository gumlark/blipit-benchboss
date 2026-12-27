import type { ReactNode } from "react";
import {
  CareerCard as PlayerCard,
  StatTable,
  type CardRow as TableRow,
  type CardRows,
  type StatColumn,
} from "@gumlark/blipit-components/game";

/** The consumer owns the totals, position, club artwork and statistical measures. */
export type CardColumn = { short: string; name: string; extra?: boolean };
export type CardRow = {
  key: string;
  label: string;
  note?: string;
  values: (string | number)[];
  total?: boolean;
  group?: string;
  groupId?: string;
  /** One season may span several phases. Supply the most recent seasons first. */
  seasonId?: string;
};

type Values = CardRow["values"];
type Group = { name: string; seasons: Map<string, TableRow<Values>[]> };

function tableRows(rows: CardRow[]): CardRows<Values> {
  const groups = new Map<string, Group>();
  const others: TableRow<Values>[] = [];
  let older = null,
    career = null;
  for (const row of rows) {
    const seasonKey = row.seasonId ?? row.key;
    // A single visible label keeps the spoken club note and its spacing identical
    // to the text on the button, even when the line wraps on a phone.
    const label = [row.label, row.note].filter(Boolean).join(" · ");
    const fullName = [row.group, label].filter(Boolean).join(", ");
    const entry = { part: { key: row.key, seasonKey, label, fullName }, totals: row.values };
    if (row.group) {
      const id = JSON.stringify([row.groupId, row.group]);
      const group = groups.get(id) ?? {
        name: row.group,
        seasons: new Map<string, TableRow<Values>[]>(),
      };
      const phases = group.seasons.get(seasonKey) ?? [];
      phases.push(entry);
      group.seasons.set(seasonKey, phases);
      groups.set(id, group);
    } else if (row.key === "older") older = entry;
    else if (row.total && !career) career = entry;
    else others.push(entry);
  }
  // StatTable unfolds older seasons above the latest five. Reverse only the
  // seasons and their leagues, preserving the order of phases within each.
  const leagues = Array.from(groups, ([key, { name, seasons }]) => ({
    key,
    name,
    rows: Array.from(seasons.values()).reverse().flat(),
  })).reverse();
  return { leagues, career, older, others };
}

export function CareerCard({
  number,
  name,
  club,
  basics,
  badge,
  color,
  columns,
  caption = "Player statistics",
  rows,
  selected,
  select,
  fact,
  message,
}: {
  number: number;
  name: string;
  club: string;
  basics: string;
  badge: ReactNode;
  color: string;
  columns: CardColumn[];
  caption?: string;
  rows: CardRow[];
  selected: string;
  select: (key: string) => void;
  fact?: string;
  message?: string;
}) {
  const stats: StatColumn<Values>[] = columns.map(({ short, name, extra }, index) => ({
    short,
    name,
    isExtra: extra,
    value: (totals) => totals[index],
  }));
  return (
    <div className="career-card" data-selected={rows.some((row) => row.key === selected)}>
      <PlayerCard
        number={number}
        name={name}
        teamName={club}
        details={basics}
        portrait={badge}
        color={color}
        message={message}
        fact={fact}
      >
        {rows.length > 0 && (
          <StatTable
            caption={caption}
            columns={stats}
            rows={tableRows(rows)}
            chosenKey={selected}
            onChoose={select}
          />
        )}
      </PlayerCard>
    </div>
  );
}
