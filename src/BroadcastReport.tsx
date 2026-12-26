import * as React from "react";
import { sides, type Frame, type Game } from "@blipit/engine";
import { clock } from "@blipit/sports-core/playback";
import { period } from "./Records";
import { eventLabel } from "./scoreContext";

export function BroadcastReport({
  game: g,
  frame: f,
  replay,
}: {
  game: Game;
  frame: Frame;
  replay: boolean;
}) {
  const [scope, filter] = React.useState("Key plays");
  const [count, more] = React.useState(15);
  const events = g.events.filter(
    (e) =>
      (!replay || e.tick <= f.tick) &&
      (scope === "All events" ||
        (scope === "Goals"
          ? e.kind === "goal"
          : !["boards", "carry", "pass", "takeaway", "change"].includes(e.kind))),
  );
  const rows: [string, number[]][] = [
    ["Goals", f.score],
    ["Shots on goal", f.shots ?? g.shots],
  ];
  if (!replay) {
    for (const [title, key] of [
      ["Faceoffs won", "fo"],
      ["Hits", "hits"],
      ["Blocks", "blocks"],
      ["Takeaways", "takeaways"],
      ["Penalty minutes", "pim"],
    ] as const) {
      rows.push([
        title,
        sides.map((s) => g.stats.slice(20 * s, 20 * (s + 1)).reduce((n, line) => n + line[key], 0)),
      ]);
    }
  }
  return (
    <div className="tv-report">
      <table aria-label="Team comparison">
        <thead>
          <tr>
            <th scope="col">
              {replay ? "Replay" : g.phase === "final" ? "Final" : period(f.period)}
            </th>
            {g.teams.map((t) => (
              <th scope="col" key={t.id}>
                {t.abbr}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, data]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {data.map((n, i) => (
                <td key={i}>{n}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Play-by-play</h3>
      <select
        aria-label="Plays to show"
        value={scope}
        onChange={(e) => {
          filter(e.target.value);
          more(15);
        }}
      >
        {["Key plays", "All events", "Goals"].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      {events.length === 0 && <p>No matching plays yet.</p>}
      {events
        .slice(-count)
        .reverse()
        .map((e, i) => (
          <p key={events.length - i}>
            <small>
              {period(e.period)} · {clock(e.clock)} {e.side >= 0 && g.teams[e.side].abbr}
            </small>
            {eventLabel(g, e)}
          </p>
        ))}
      {events.length > count && (
        <button onClick={() => more((n) => n + 20)}>Show earlier events</button>
      )}
    </div>
  );
}
