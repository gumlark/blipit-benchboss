import * as React from "react";

/** Adapted from Legends CareerCard and StatTable. The consumer owns sport rules, totals and facts. */
export type CardColumn = { short: string; name: string; extra?: boolean };
export type CardRow = {
  key: string;
  label: string;
  note?: string;
  values: (string | number)[];
  total?: boolean;
  group?: string;
};

export function CareerCard({
  number,
  name,
  club,
  basics,
  badge,
  color,
  columns,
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
  badge: React.ReactNode;
  color: string;
  columns: CardColumn[];
  rows: CardRow[];
  selected: string;
  select: (key: string) => void;
  fact?: string;
  message?: string;
}) {
  const chosen = rows.find((r) => r.key === selected);
  return (
    <article
      className="career-card"
      aria-label="Player card"
      data-testid="player-card"
      style={{ borderTopColor: color }}
    >
      <header>
        <span className="card-number" data-testid="shirt-number">
          <span className="card-hidden">Number </span>
          {number}
        </span>
        <div className="card-who">
          <h1>{name}</h1>
          <p>{club}</p>
          <p>{basics}</p>
        </div>
        {badge}
      </header>
      {rows.length > 0 && (
        <>
          <div className="card-grid" role="region" aria-label="Player statistics" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Season</th>
                  {columns.map((c) => (
                    <th
                      scope="col"
                      key={c.short}
                      className={c.extra ? "card-extra" : undefined}
                      aria-label={c.name}
                    >
                      <abbr title={c.name}>{c.short}</abbr>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <React.Fragment key={r.key}>
                    {r.group && rows[i - 1]?.group !== r.group && (
                      <tr className="card-band">
                        <th colSpan={columns.length + 1}>{r.group}</th>
                      </tr>
                    )}
                    <tr
                      className={r.total ? "card-total" : undefined}
                      data-active={selected === r.key}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          aria-pressed={selected === r.key}
                          onClick={() => select(r.key)}
                        >
                          {r.label}
                          {r.note && <small>{r.note}</small>}
                        </button>
                      </th>
                      {columns.map((c, index) => (
                        <td key={c.short} className={c.extra ? "card-extra" : undefined}>
                          {r.values[index]}
                        </td>
                      ))}
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {chosen && (
            <dl className="card-more" aria-label={"More statistics for " + chosen.label}>
              {columns.map(
                (c, i) =>
                  c.extra && (
                    <div key={c.short}>
                      <dt>
                        <abbr title={c.name}>{c.short}</abbr>
                      </dt>
                      <dd>{chosen.values[i]}</dd>
                    </div>
                  ),
              )}
            </dl>
          )}
        </>
      )}
      {message && <p className="card-message">{message}</p>}
      {fact && (
        <p className="card-fact">
          <strong>Did you know?</strong> {fact}
        </p>
      )}
    </article>
  );
}
