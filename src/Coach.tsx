import * as React from "react";
import {
  coach,
  setManager,
  info,
  overtime,
  type Game,
  type Coach,
  type Side,
} from "@blipit/engine";
import { Pick, Order, Toggle, Segments, Crest } from "@blipit/sports-core/ui";
import { defaults, type Prefs } from "./store";
import "./coach.css";

// Use the engine's input path so live tuning is included in deterministic playback.
export function applyAIRisk(g: Game, risk: number) {
  for (const side of [0, 1] as const) {
    if (side !== g.managed && g.coaches[side].risk !== risk) coach(g, side, { risk });
  }
}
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

// All entry points, including a notification click, must still refer to
// the same decision when a coach finally answers it.
export function answerDecision(g: Game, side: Side, prompt: string, tick: number, accept: boolean) {
  if (
    !prompt ||
    !Object.hasOwn(choices, prompt) ||
    g.prompt !== prompt ||
    g.managed !== side ||
    g.tick !== tick ||
    g.phase === "final"
  )
    return false;
  if (accept) return coach(g, side, promptPatch(g, side));
  g.prompt = "";
  return true;
}

export const plans = ["Protect", "Counter", "Balanced", "Press", "Attack"] as const;
type Plan = (typeof plans)[number];
const outlook: Record<Plan, string> = {
  Protect:
    "Hold the blue line and reduce odd-man rushes. Expect fewer chances from your defenders.",
  Counter:
    "One forechecker stays high. Look for stretch passes on a turnover, at the risk of icing.",
  Balanced: "Balance pressure with defensive cover.",
  Press: "Send three skaters deep and challenge early. A clean exit can expose your defenders.",
  Attack: "Defenders pinch more often to extend zone time. Cover the gap if you lose possession.",
};
export function gamePlan(staff: Coach): Plan {
  if (
    staff.strategy === "Balanced" &&
    staff.pressure === 35 &&
    staff.forecheck === 1 &&
    staff.breakout === "Stretch"
  )
    return "Counter";
  if (
    staff.strategy === "Attack" &&
    staff.pressure === 80 &&
    staff.forecheck === 3 &&
    staff.breakout === "Chip"
  )
    return "Press";
  return staff.strategy;
}
// Express the two systems as actual coaching commands so old saves and
// deterministic replay need no additional state or migration.
export function planChange(staff: Coach, plan: Plan): Partial<Coach> {
  if (plan === "Counter")
    return { strategy: "Balanced", pressure: 35, forecheck: 1, breakout: "Stretch" };
  if (plan === "Press") return { strategy: "Attack", pressure: 80, forecheck: 3, breakout: "Chip" };
  const previous = gamePlan(staff);
  if (
    previous === "Counter" ||
    previous === "Press" ||
    gamePlan({ ...staff, strategy: plan }) !== plan
  )
    return {
      strategy: plan,
      forecheck: plan === "Protect" ? 1 : 2,
      pressure: plan === "Protect" ? 30 : plan === "Attack" ? 65 : 50,
      breakout: "Carry",
    };
  return { strategy: plan };
}

type BenchProps = {
  g: Game;
  season: boolean;
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
  changed: () => void;
};
type DecisionProps = Pick<BenchProps, "g"> & {
  decision: React.RefObject<HTMLDivElement | null>;
  count: number;
  held: boolean;
  change: () => void;
};

export function ManagerDecision({ g, decision, count, held, change }: DecisionProps) {
  const action = choices[g.prompt];
  const heading = React.useId();
  const detail = React.useId();
  const [error, report] = React.useState("");
  const side = g.managed as Side;
  React.useLayoutEffect(() => {
    const root = decision.current;
    if (!root || !action) return;
    const previous = document.activeElement;
    if (
      previous instanceof HTMLElement &&
      previous !== document.body &&
      (!root.closest(".game")?.contains(previous) ||
        previous.closest('dialog,[role="dialog"],input,textarea,select'))
    )
      return;
    root.focus({ preventScroll: true });
    return () => {
      if (
        previous instanceof HTMLElement &&
        previous.isConnected &&
        (root.contains(document.activeElement) || document.activeElement === document.body)
      ) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [action, decision]);
  if (!action || !g.teams[side]) return null;
  const { prompt, tick } = g;
  const choose = (accept: boolean) => {
    if (answerDecision(g, side, prompt, tick, accept)) change();
    else report("That change is unavailable. Keep the current setup to continue.");
  };
  return (
    <div
      className="decision bench-decision"
      ref={decision}
      tabIndex={-1}
      role="group"
      aria-label="Manager decision"
      aria-describedby={heading + " " + detail}
    >
      <div className="bench-request">
        <small role="alert">{g.teams[side].abbr} · Your call</small>
        <strong id={heading}>{g.prompt}</strong>
      </div>
      <p id={detail}>{action.detail}</p>
      {error && <p role="alert">{error}</p>}
      <div className="bench-buttons">
        <button onClick={() => choose(false)}>Keep current</button>
        <button className="primary" onClick={() => choose(true)}>
          {action.label}
        </button>
      </div>
      <div className="bench-count">
        <progress
          aria-label="Decision countdown until auto-skip"
          aria-valuetext={count + " seconds remaining" + (held ? ", paused" : "")}
          value={count}
          max={10}
        />
        <span>{held ? "Timer paused" : "Auto-skip in " + count + "s"}</span>
      </div>
    </div>
  );
}

function Range({
  label,
  value,
  onChange,
  ends,
  hint,
  percent = false,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  ends: readonly [string, string, string];
  hint: string;
  percent?: boolean;
}) {
  const id = React.useId();
  const mode = ends[value < 46 ? 0 : value > 54 ? 2 : 1];
  const display = value + (percent ? "%" : "");
  return (
    <div className="bench-range">
      <div className="bench-between">
        <label htmlFor={id}>{label}</label>
        <b>{display}</b>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        list={id + "-ticks"}
        aria-describedby={id + "-scale " + id + "-hint"}
        aria-valuetext={mode + ", " + display}
        onChange={(event) => onChange(+event.target.value)}
      />
      <datalist id={id + "-ticks"}>
        {ends.map((end, i) => (
          <option key={end} value={i * 50} label={end} />
        ))}
      </datalist>
      <div className="bench-scale" id={id + "-scale"}>
        {ends.map((end) => (
          <span key={end} data-active={mode === end}>
            {end}
          </span>
        ))}
      </div>
      <p className="bench-hint" id={id + "-hint"}>
        {hint}
      </p>
    </div>
  );
}

const styles = ["Cautious", "Balanced", "Bold"] as const;
function Tuning({ g, prefs, update, changed }: BenchProps) {
  const watch = g.managed < 0;
  // Another game can change the device preference while this slot is saved.
  const benches = g.coaches.filter((_, side) => side !== g.managed);
  const selectedRisk = benches[0].risk;
  const split = benches.some((coach) => coach.risk !== selectedRisk);
  const [confirming, confirm] = React.useState(false);
  const reset = React.useRef<HTMLButtonElement>(null);
  const cancel = React.useRef<HTMLButtonElement>(null);
  const initial =
    !split &&
    selectedRisk === defaults.aiRisk &&
    (watch || (prefs.threshold === defaults.threshold && !prefs.disabled.length));
  const risk = (value: number) => {
    if (g.phase === "final") return;
    applyAIRisk(g, value);
    update({ aiRisk: value });
    changed();
  };
  const end = (restore: boolean) => {
    if (restore) {
      applyAIRisk(g, defaults.aiRisk);
      update(
        watch
          ? { aiRisk: defaults.aiRisk }
          : { aiRisk: defaults.aiRisk, threshold: defaults.threshold, disabled: [] },
      );
      changed();
    }
    confirm(false);
    requestAnimationFrame(() => reset.current?.focus());
  };
  React.useLayoutEffect(() => {
    if (confirming) cancel.current?.focus();
  }, [confirming]);
  return (
    <section className="bench-tuning">
      <div className="bench-between">
        <h3>{watch ? "AI simulation style" : "Manager and AI decision values"}</h3>
        <small className="bench-setting" role="status">
          {initial ? "Defaults" : "Custom"}
        </small>
      </div>
      <Range
        label="AI risk"
        value={selectedRisk}
        ends={styles}
        onChange={risk}
        hint={
          (split
            ? `Saved values are ${g.teams[0].abbr} ${selectedRisk} and ${g.teams[1].abbr} ${benches[1].risk}. Adjust both benches here.`
            : "Applies to " + (watch ? "both benches." : "the other bench.")) +
          " Bolder teams take more chances and may pull their goalie earlier."
        }
      />
      {!watch && (
        <>
          <Range
            label="Minimum energy loss for matchup prompts"
            value={prefs.threshold}
            percent
            ends={["Any", "Half", "All"]}
            hint="Offer a line match when at least one player on the ice has lost this much energy."
            onChange={(threshold) => update({ threshold })}
          />
          <fieldset className="bench-prompts">
            <legend>Ask before changing</legend>
            {Object.keys(choices).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={!prefs.disabled.includes(key)}
                  disabled={key === g.prompt}
                  onChange={(event) =>
                    update({
                      disabled: event.target.checked
                        ? prefs.disabled.filter((x) => x !== key)
                        : [...prefs.disabled, key],
                    })
                  }
                />
                <span>{key}</span>
              </label>
            ))}
          </fieldset>
          <p className="bench-hint">
            Uncheck a situation to keep your current tactics without a prompt. A decision already
            waiting stays open.
          </p>
        </>
      )}
      {confirming ? (
        <div
          className="bench-confirm"
          role="group"
          aria-label="Reset tuning"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              end(false);
            }
          }}
        >
          <strong>Reset to defaults?</strong>
          <div className="bench-buttons">
            <button ref={cancel} onClick={() => end(false)}>
              Cancel
            </button>
            <button className="primary" onClick={() => end(true)}>
              Reset
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={reset}
          aria-disabled={initial}
          onClick={() => {
            if (!initial) confirm(true);
          }}
        >
          Reset to defaults
        </button>
      )}
    </section>
  );
}

// A penalty-shot result stays on screen after the bench unlocks. A shootout
// keeps the same goaltender between attempts, including during the result.
function goalieControls(g: Game, pulled: boolean, season: boolean) {
  const shot = g.approach;
  const shootout = g.phase === "shootout";
  const committed =
    !!shot && (shot.kind === "shootout" || (shot.stage !== "save" && shot.stage !== "goal"));
  const regularOT = !shootout && overtime(g);
  const liveOT = regularOT && g.phase === "play";
  const returnLocked = liveOT && pulled;
  const final = g.phase === "final";
  const notes: string[] = [];
  if (final) notes.push("The game is over.");
  else if (shootout) {
    notes.push(
      committed
        ? "Goaltenders are locked for the rest of the shootout."
        : "Choose your goaltender before the first shootout attempt.",
      "Shootout attempts always require a goalie.",
    );
  } else {
    if (committed)
      notes.push(
        "You can switch goaltenders after the penalty shot. A pull applies when play resumes.",
      );
    if (g.prompt === "Extra attacker")
      notes.push("Close this panel to answer the extra attacker prompt.");
    if (regularOT) {
      if (season)
        notes.push(
          "An empty-net loss forfeits the overtime point unless a delayed penalty is pending against the opponent.",
        );
      if (returnLocked) notes.push("Wait for a stoppage to return your goalie.");
      else if (!pulled) notes.push("After a pull, your goalie can only return at a stoppage.");
    }
  }
  return {
    selectionLocked: final || committed,
    pullLocked: final || shootout || returnLocked || g.prompt === "Extra attacker",
    note: notes.join(" "),
  };
}

export function Bench(props: BenchProps) {
  const { g, season, changed } = props;
  const [error, report] = React.useState("");
  const [tab, select] = React.useState(0);
  const tabs = ["Game plan", "Lines", "Decision tuning"] as const;
  const id = React.useId();
  const panel = (n: number) => ({
    id: id + "-panel-" + n,
    role: "tabpanel",
    "aria-labelledby": id + "-" + n,
    hidden: n !== tab,
  });
  const side = g.managed as Side;
  const team = g.teams[side],
    staff = g.coaches[side];
  const waiting = g.prompt;
  const goalie = goalieControls(g, !!staff?.pull, season);
  const goalieNote = React.useRef<HTMLParagraphElement>(null);
  const management = React.useRef<HTMLSelectElement>(null);
  const handoff = (next: number) => {
    const activeRisk = g.coaches[side === 0 ? 1 : 0].risk;
    if (setManager(g, next)) {
      select(0);
      applyAIRisk(g, activeRisk);
      report("");
      changed();
      if (waiting) requestAnimationFrame(() => management.current?.focus());
    }
  };
  const change = (patch: Partial<Coach>) => {
    if (coach(g, side, patch)) {
      // Changing a separate tactic isn't an answer to the current prompt.
      if (waiting) g.prompt = waiting;
      report("");
      changed();
    } else report("That change is unavailable until the next legal stoppage.");
  };
  const player = (i: number) => team.players[i].name;
  const unit = (key: "line" | "pair", n: number) => (
    <label>
      {key === "line" ? "Forward line" : "Defense pair"}
      <select value={staff[key]} onChange={(e) => change({ [key]: +e.target.value })}>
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
  const canCall =
    !!staff && !staff.timeout && g.phase !== "play" && g.icing !== side && waiting !== "Timeout";
  return (
    <div className="bench-panel" data-testid="broadcast-manager-panel">
      {waiting && (
        <div className="bench-hold" role="status">
          <strong>{waiting} · Timer paused</strong>
          <p>Close this panel to answer.</p>
        </div>
      )}
      {waiting && !season && (
        <button type="button" onClick={() => handoff(-1)}>
          Keep current and hand both benches to AI
        </button>
      )}
      {!season && (
        <label className="bench-mode">
          Manager Mode
          <select
            ref={management}
            value={side}
            disabled={!!waiting}
            onChange={(e) => handoff(+e.target.value)}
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
      {!staff ? (
        <>
          <p className="bench-hint">Both coaches are running their benches.</p>
          <Tuning {...props} />
        </>
      ) : (
        <>
          <div className="bench-team">
            <Crest name={team.crest} primary={team.primary} secondary={team.secondary} size={40} />
            <div>
              <small>{team.city || team.abbr}</small>
              <h3>{team.name} bench</h3>
            </div>
            <b aria-label={team.abbr + " " + g.score[side] + " to " + g.score[1 - side]}>
              {g.score[side]}–{g.score[1 - side]}
            </b>
          </div>
          {error && (
            <p className="danger" role="alert">
              {error}
            </p>
          )}
          <div className="bench-tabs" role="tablist" aria-label="Bench controls">
            {tabs.map((name, n) => (
              <button
                key={name}
                type="button"
                role="tab"
                id={id + "-" + n}
                aria-selected={tab === n}
                aria-controls={id + "-panel-" + n}
                tabIndex={tab === n ? 0 : -1}
                onClick={() => select(n)}
                onKeyDown={(event) => {
                  const to = (
                    {
                      Home: 0,
                      End: tabs.length - 1,
                      ArrowLeft: (n + tabs.length - 1) % tabs.length,
                      ArrowRight: (n + 1) % tabs.length,
                    } as Record<string, number>
                  )[event.key];
                  if (!Number.isInteger(to)) return;
                  event.preventDefault();
                  select(to);
                  document.getElementById(id + "-" + to)?.focus();
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <section {...panel(0)} className="bench-block">
            <Segments
              label="Strategy"
              values={plans}
              value={gamePlan(staff)}
              change={(plan) => change(planChange(staff, plan))}
            />
            <p className="bench-hint">{outlook[gamePlan(staff)]}</p>
            <label>
              Forecheck
              <select
                value={staff.forecheck}
                onChange={(e) => change({ forecheck: +e.target.value as 1 | 2 | 3 })}
              >
                <option value={1}>1–2–2 · contain</option>
                <option value={2}>2–1–2 · balanced</option>
                <option value={3}>3–2 · aggressive</option>
              </select>
            </label>
            <div className="bench-pair">
              <Pick
                label="Breakout"
                value={staff.breakout}
                values={["Carry", "Stretch", "Chip"] as const}
                change={(breakout) => change({ breakout })}
              />
              <Pick
                label="Power play"
                value={staff.special}
                values={["Crash", "Umbrella"] as const}
                change={(special) => change({ special })}
              />
            </div>
            <Range
              label="Defensive pressure"
              value={staff.pressure}
              ends={["Contain", "Balanced", "Press"]}
              onChange={(pressure) => change({ pressure })}
              hint="Higher pressure sends skaters after the puck sooner."
            />
            <Range
              label="Risk tolerance"
              value={staff.risk}
              ends={styles}
              onChange={(risk) => change({ risk })}
              hint="A bold team attempts more aggressive plays. It can also leave more room behind the puck."
            />
          </section>
          <div {...panel(1)} className="bench-sheet">
            <section className="bench-block">
              {unit("line", 4)}
              {unit("pair", 3)}
              <Toggle
                label="Match opponent lines"
                value={staff.match}
                change={(match) => change({ match })}
              />
              <label>
                Goaltender
                <select
                  value={staff.goalie}
                  disabled={goalie.selectionLocked}
                  aria-describedby={goalie.note ? id + "-goalie" : undefined}
                  onChange={(e) => change({ goalie: +e.target.value })}
                >
                  {[18, 19].map((i) => (
                    <option key={i} value={i}>
                      {player(i)} · {g.stats[side * 20 + i].saves} saves
                    </option>
                  ))}
                </select>
              </label>
              <p className="bench-hint">
                Selections apply on the next safe change. Return to automatic rotation to release a
                locked unit.
              </p>
              {goalie.note && (
                <p
                  className="bench-hint"
                  id={id + "-goalie"}
                  role="status"
                  ref={goalieNote}
                  tabIndex={goalie.selectionLocked || goalie.pullLocked ? 0 : -1}
                >
                  {goalie.note}
                </p>
              )}
              <div className="bench-buttons">
                <button
                  disabled={goalie.pullLocked}
                  aria-describedby={goalie.note ? id + "-goalie" : undefined}
                  onClick={() => {
                    // The button becomes disabled on a live overtime pull.
                    // Keep keyboard focus at the reason, inside the panel.
                    if (!staff.pull && overtime(g) && g.phase === "play")
                      goalieNote.current?.focus();
                    change({ pull: !staff.pull });
                  }}
                >
                  {staff.pull ? "Return goalie" : "Pull goalie"}
                </button>
                <button disabled={!canCall} onClick={() => change({ timeout: true })}>
                  {staff.timeout ? "Timeout used" : "Take timeout"}
                </button>
              </div>
              {!canCall && !staff.timeout && (
                <p className="bench-hint">
                  {waiting === "Timeout"
                    ? "Answer the timeout prompt when this panel closes."
                    : g.icing === side
                      ? "You cannot call timeout after icing the puck."
                      : "Timeouts are available at legal stoppages."}
                </p>
              )}
            </section>
            <section className="bench-block">
              <h3>On the ice</h3>
              {g.active[side].length === 0 && (
                <p className="bench-hint">Players are off the ice.</p>
              )}
              {g.active[side].map((i) => {
                const p = info(g, i),
                  energy = Math.round(g.players[i].energy * 100);
                return (
                  <div className="bench-player" key={i}>
                    <small>
                      {p.position} #{p.number}
                    </small>
                    <span>{p.name}</span>
                    <b data-low={energy < 35}>{energy}%</b>
                    <meter
                      min={0}
                      max={100}
                      low={35}
                      high={70}
                      optimum={100}
                      aria-label={p.name + " energy"}
                      value={energy}
                    />
                  </div>
                );
              })}
            </section>
            <details className="bench-more">
              <summary>Shootout order</summary>
              <p className="bench-hint">Drag, select two names or use the left and right arrows.</p>
              <Order
                items={staff.order}
                label={player}
                move={(a, b) => {
                  if (a === b) return;
                  const order = staff.order.slice();
                  [order[a], order[b]] = [order[b], order[a]];
                  change({ order });
                }}
              />
            </details>
          </div>
          <div {...panel(2)}>{tab === 2 && <Tuning {...props} />}</div>
        </>
      )}
    </div>
  );
}
