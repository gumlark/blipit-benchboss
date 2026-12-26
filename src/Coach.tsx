import * as React from "react";
import { coach, setManager, info, type Game, type Coach, type Side } from "@blipit/engine";
import { Pick, Order, Toggle, Segments } from "@blipit/sports-core/ui";
import type { Prefs } from "./store";
export const choices: Record<string, { label: string; patch: Partial<Coach>; detail: string }> = {
  "Opening strategy": {
    label: "Press high",
    patch: { forecheck: 3, pressure: 75 },
    detail: "Send three skaters deep. A breakout can leave the defense exposed.",
  },
  "Power play": {
    label: "Crash the net",
    patch: { special: "Crash" },
    detail: "Send another forward to screen the goalie.",
  },
  "Penalty kill": {
    label: "Protect the slot",
    patch: { pressure: 30, forecheck: 1, strategy: "Protect" },
    detail: "Keep one skater high and defend the middle.",
  },
  "Match lines": {
    label: "Match lines",
    patch: { match: true },
    detail: "Match your units to the other bench on the next safe change.",
  },
  "Extra attacker": {
    label: "Pull goalie",
    patch: { pull: true },
    detail: "Trade your goalie for a sixth skater. Your net will be empty.",
  },
  Timeout: {
    label: "Take timeout",
    patch: { timeout: true },
    detail: "Spend your only timeout to recover energy.",
  },
  "Shootout order": {
    label: "Lead with best shot",
    patch: {},
    detail: "Reorder the five shooters by shooting rating.",
  },
};
export const promptPatch = (g: Game, s: Side) =>
  g.prompt === "Shootout order"
    ? {
        order: g.coaches[s].order
          .slice()
          .sort((i, j) => g.teams[s].players[j].shot - g.teams[s].players[i].shot),
      }
    : choices[g.prompt].patch;
export function Bench({
  g,
  season,
  prefs,
  update,
  changed,
}: {
  g: Game;
  season: boolean;
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
  changed: () => void;
}) {
  const [error, set] = React.useState("");
  const s = g.managed as Side,
    t = g.teams[s],
    c = g.coaches[s];
  const change = (patch: Partial<Coach>) => {
    if (coach(g, s, patch)) {
      set("");
      changed();
    } else set("That change is unavailable until the next legal stoppage.");
  };
  const player = (slot: number) => t.players[slot].name;
  const unit = (key: "line" | "pair", n: number) => (
    <label>
      {key === "line" ? "Forward line" : "Defense pair"}
      <select value={c[key]} onChange={(e) => change({ [key]: +e.target.value })}>
        <option value={-1}>Rotate automatically</option>
        {Array.from({ length: n }, (_, i) => (
          <option key={i} value={i}>
            {i + 1} ·{" "}
            {key === "line"
              ? [0, 1, 2].map((j) => player(i * 3 + j)).join(", ")
              : [12, 13].map((j) => player(i * 2 + j)).join(", ")}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      {!season && (
        <label>
          Manager Mode
          <select
            value={s}
            onChange={(e) => {
              if (setManager(g, +e.target.value)) changed();
            }}
          >
            <option value={-1}>Watch both teams</option>
            {g.teams.map((t, i) => (
              <option key={i} value={i}>
                Coach {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {c ? (
        <>
          <h3>{t.name} bench</h3>
          <Segments
            label="Strategy"
            values={["Protect", "Balanced", "Attack"] as const}
            value={c.strategy}
            change={(strategy) => change({ strategy })}
          />
          <p className="muted">
            {c.strategy === "Attack"
              ? "Defenders pinch more often to extend zone time."
              : c.strategy === "Protect"
                ? "Hold the blue line and reduce odd-man rushes."
                : "Balance pressure with defensive cover."}
          </p>
          <div className="grid">
            <label>
              Forecheck
              <select
                value={c.forecheck}
                onChange={(e) => change({ forecheck: +e.target.value as 1 | 2 | 3 })}
              >
                <option value={1}>1–2–2 · contain</option>
                <option value={2}>2–1–2 · balanced</option>
                <option value={3}>3–2 · aggressive</option>
              </select>
            </label>
            <Pick
              label="Breakout"
              value={c.breakout}
              values={["Carry", "Stretch", "Chip"] as const}
              change={(breakout) => change({ breakout })}
            />
            <Pick
              label="Power play"
              value={c.special}
              values={["Crash", "Umbrella"] as const}
              change={(special) => change({ special })}
            />
            <label>
              Defensive pressure · {c.pressure}
              <input
                type="range"
                value={c.pressure}
                onChange={(e) => change({ pressure: +e.target.value })}
              />
            </label>
            <label>
              Risk tolerance · {c.risk}
              <input
                type="range"
                value={c.risk}
                onChange={(e) => change({ risk: +e.target.value })}
              />
            </label>
            {unit("line", 4)}
            {unit("pair", 3)}
            <Toggle
              label="Match opponent lines"
              value={c.match}
              change={(match) => change({ match })}
            />
            <label>
              Goaltender
              <select value={c.goalie} onChange={(e) => change({ goalie: +e.target.value })}>
                {[18, 19].map((i) => (
                  <option key={i} value={i}>
                    {player(i)} · {g.stats[s * 20 + i].saves} saves
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p>Changes take effect when it’s safe. A locked line stays on until you change it.</p>
          <div className="row">
            <button onClick={() => change({ pull: !c.pull })}>
              {c.pull ? "Return goalie" : "Pull goalie"}
            </button>
            <button
              disabled={c.timeout || g.phase === "play" || g.icing === s}
              onClick={() => change({ timeout: true })}
            >
              {c.timeout ? "Timeout used" : "Take timeout"}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <h3>On the ice</h3>
          {g.active[s].map((i) => (
            <div key={i} className="row between">
              {info(g, i).name}
              <span>{Math.round(g.players[i].energy * 100)}% energy</span>
            </div>
          ))}
          <h3>Shootout order</h3>
          <p className="muted">Drag, select two names or use the left and right arrows.</p>
          <Order
            items={c.order}
            label={player}
            move={(a, b) => {
              const order = c.order.slice();
              [order[a], order[b]] = [order[b], order[a]];
              change({ order });
            }}
          />
        </>
      ) : (
        <p>Both coaches are running their benches.</p>
      )}
      <details>
        <summary>Decision tuning</summary>
        <div className="stack">
          {Object.keys(choices).map((x) => (
            <Toggle
              key={x}
              label={x}
              value={!prefs.disabled.includes(x)}
              change={(enabled) =>
                update({
                  disabled: enabled
                    ? prefs.disabled.filter((k) => k !== x)
                    : [...prefs.disabled, x],
                })
              }
            />
          ))}
          <label>
            Minimum energy loss for matchup prompts · {prefs.threshold}%
            <input
              type="range"
              value={prefs.threshold}
              onChange={(e) => update({ threshold: +e.target.value })}
            />
          </label>
          <label>
            AI risk · {prefs.aiRisk}
            <input
              type="range"
              value={prefs.aiRisk}
              onChange={(e) => {
                const risk = +e.target.value;
                update({ aiRisk: risk });
                for (const i of [0, 1] as const) if (i !== s) coach(g, i, { risk }, "human");
                changed();
              }}
            />
          </label>
          <button
            onClick={() => {
              if (confirm("Reset decision tuning?"))
                update({ aiRisk: 50, threshold: 50, disabled: [] });
            }}
          >
            Reset tuning
          </button>
        </div>
      </details>
    </>
  );
}
