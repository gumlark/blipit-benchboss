import {
  WizardStyles as W,
  PrimaryButton,
  SecondaryButton,
  TextInput,
  FieldLabel,
  FieldHint,
  FooterActions,
  ConfirmWindow,
} from "@gumlark/blipit-components/game";
import * as React from "react";
import { LockKeyhole, Check } from "lucide-react";
import {
  createSeason,
  defaultConferences,
  defaultDivisions,
  fill,
  lock,
  makeTeam,
  shuffle,
  validate,
  type Team,
  type Season,
} from "@blipit/league";
import { Pick, Segments, Steps, TeamBadge } from "@blipit/sports-core/ui";
import { type SeasonProps, activeLock, clubName, identifier, root, errorText } from "./shared";
import { Alignment } from "./Alignment";
import { groupNames } from "./groupNames";
import { scopedKey } from "../librarySelection";

const sources = ["All autogen", "Mixed", "Hand-pick"] as const;
type Source = (typeof sources)[number];
const themes = ["Classic", "Sci-fi", "Whimsical", "Mix"] as const;
const draftKey = scopedKey("blipit-ice-league-setup-v1");
const initial = () => ({
  days: 14 as Season["days"],
  four: true,
  source: "All autogen" as Source,
  selected: [] as string[],
  autoFill: [] as string[],
  theme: "Classic" as (typeof themes)[number],
  parity: 80,
  name: "Northern League",
  seed: identifier().slice(0, 8),
  autogenSeed: identifier().slice(0, 8),
  step: 0,
  order: [] as number[],
  managed: "",
  conferences: defaultConferences,
  divisions: defaultDivisions,
});
type Draft = ReturnType<typeof initial>;
function load(): Draft {
  try {
    const data = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
    if (
      data &&
      typeof data.seed === "string" &&
      Array.isArray(data.selected) &&
      Array.isArray(data.order) &&
      Array.isArray(data.autoFill) &&
      Array.isArray(data.conferences) &&
      data.conferences.length === 2 &&
      data.conferences.every((v: unknown) => typeof v === "string") &&
      Array.isArray(data.divisions) &&
      data.divisions.length === 4 &&
      data.divisions.every((v: unknown) => typeof v === "string")
    )
      return {
        ...initial(),
        ...data,
        // Existing in-progress drafts used the same seed for clubs and games.
        autogenSeed:
          typeof data.autogenSeed === "string" && data.autogenSeed ? data.autogenSeed : data.seed,
        step:
          Number.isInteger(data.step) && data.step >= 0 && data.step <= (data.days === 60 ? 3 : 2)
            ? data.step
            : 0,
      };
  } catch {
    /* A private session can still create a season. */
  }
  return initial();
}

function makeField(draft: Draft, teams: Team[], selected: Team[], size: number): Team[] {
  const names = new Set(teams.map((t) => t.name.trim().toLowerCase()));
  const ids = new Set(teams.map((t) => t.id));
  const used = new Set(selected.map((t) => t.primary));
  const field = selected.slice();
  for (let i = 0; field.length < size && i < 32; i++) {
    let retry = 0;
    let generated = makeTeam(draft.autogenSeed, i, draft.theme, draft.parity);
    while (ids.has(generated.id))
      generated = makeTeam(draft.autogenSeed + "/" + ++retry, i, draft.theme, draft.parity);
    if (used.has(generated.primary) && i < 16) continue;
    // Prefer unused names in the theme while there are still enough clubs.
    if (i < 16 && names.has(generated.name.toLowerCase()) && field.length + 15 - i >= size)
      continue;
    const base = generated.name;
    let n = 1;
    while (names.has(generated.name.toLowerCase())) generated.name = base + " " + ++n;
    names.add(generated.name.toLowerCase());
    ids.add(generated.id);
    used.add(generated.primary);
    field.push(lock(generated));
  }
  return field;
}

export function Setup({ teams, seasons, go, addTeams, save }: SeasonProps) {
  const [draft, set] = React.useState(load);
  const { step } = draft;
  const move = (next: number) => set((prev) => ({ ...prev, step: next }));
  const [error, fail] = React.useState("");
  const progress = React.useRef<HTMLOListElement>(null);
  const lastStep = React.useRef<number | null>(null);
  const setup = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const wizard = setup.current;
    const entering = lastStep.current === null;
    lastStep.current = step;
    if (!wizard) return;
    if (entering && step === 0) {
      wizard.querySelector("h1")?.focus({ preventScroll: true });
      return;
    }
    progress.current?.focus({ preventScroll: true });
    wizard.scrollIntoView({ block: "start", behavior: "instant" });
  }, [step]);
  const change = (patch: Partial<Draft>) => {
    fail("");
    set((prev) => ({ ...prev, ...patch }));
  };
  React.useEffect(() => {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {
      /* Nonessential draft. */
    }
  }, [draft]);
  const clear = () => {
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      /* Storage may be disabled. */
    }
  };
  const {
    source,
    theme,
    days,
    seed,
    autogenSeed,
    selected,
    parity,
    name,
    managed,
    four,
    conferences,
    divisions,
  } = draft;
  const size = days === 60 ? 16 : 8;
  // Match the Legends labels while retaining hockey's continuous rating spread.
  const parityLabel = parity <= 25 ? "Lopsided" : parity < 50 ? "Uneven" : "Balanced";
  const steps =
    size === 16 ? ["Format", "Clubs", "Divisions", "Review"] : ["Format", "Clubs", "Review"];
  const review = steps.length - 1;
  const chosen = React.useMemo(
    () =>
      source === "All autogen"
        ? []
        : selected.flatMap((id) => {
            const team = teams.find((t) => t.id === id);
            if (!team) return [];
            return [draft.autoFill.includes(id) ? fill(team) : team];
          }),
    [source, teams, selected, draft.autoFill],
  );
  const field = React.useMemo(
    () => makeField(draft, teams, chosen, size),
    [draft, teams, chosen, size],
  );
  const order =
    draft.order.length === size &&
    new Set(draft.order).size === size &&
    draft.order.every((i) => Number.isInteger(i) && i >= 0 && i < size)
      ? draft.order
      : shuffle(
          field.map((_, i) => i),
          seed + "/divisions",
        );
  const aligned = size === 16 ? order.map((i) => field[i]) : field;
  const errors = () => {
    if (!seed.trim()) return "Enter a seed or roll one.";
    if (source === "Mixed" && (chosen.length < 1 || chosen.length >= size))
      return "Choose between 1 and " + (size - 1) + " of your clubs.";
    if (source === "Hand-pick" && chosen.length !== size)
      return "Select exactly " + size + " clubs.";
    for (const team of chosen) {
      const owner = activeLock(seasons, team);
      if (owner) return team.name + " already plays in " + owner.name + ".";
      const problems = validate(team);
      if (problems.length) return team.name + " · " + problems[0];
    }
    return "";
  };
  const showSeedError = () => {
    move(1);
    fail(errors());
    requestAnimationFrame(() => {
      const options = setup.current?.querySelector("details.season-options");
      if (options instanceof HTMLDetailsElement) options.open = true;
      document.getElementById("master-seed")?.focus();
    });
  };
  const { names, problem } = groupNames(conferences, divisions);
  const showGroupError = () => {
    if (size !== 16 || !problem) return false;
    move(2);
    fail(problem.message);
    requestAnimationFrame(() =>
      setup.current?.querySelector<HTMLInputElement>('.alignment [aria-invalid="true"]')?.focus(),
    );
    return true;
  };
  const forward = (next: number) => {
    fail("");
    if (next <= step) {
      move(next);
      return;
    }
    if (next > 1 && !seed.trim()) return showSeedError();
    if (next > 1 && errors()) {
      move(1);
      fail(errors());
      return;
    }
    if (next === review && showGroupError()) return;
    move(next);
  };
  const [creating, setCreating] = React.useState(false);
  const [discard, askDiscard] = React.useState(false);
  const finish = async () => {
    if (creating) return;
    const issue = errors();
    if (issue) {
      if (!seed.trim()) return showSeedError();
      fail(issue);
      return;
    }
    if (showGroupError()) return;
    if (!name.trim()) {
      fail("Name your league.");
      requestAnimationFrame(() => document.getElementById("league-name")?.focus());
      return;
    }
    setCreating(true);
    try {
      const s = createSeason({
        id: identifier(),
        name,
        days,
        teams: aligned,
        managed: aligned.findIndex((t) => t.id === managed),
        seed,
        ...names,
        qualifiers: size === 16 ? 8 : four ? 4 : 2,
      });
      const updates = s.teams.filter(
        (t) => !teams.some((a) => a.id === t.id) || draft.autoFill.includes(t.id),
      );
      if (updates.length) await addTeams(updates);
      if (!(await save(s))) return;
      clear();
      go(root(s));
    } catch (e) {
      fail(errorText(e));
    } finally {
      setCreating(false);
    }
  };
  const switchClub = (a: number, b: number) => {
    const next = order.slice();
    [next[a], next[b]] = [next[b], next[a]];
    change({ order: next });
  };
  const select = (id: string) => {
    change({
      selected: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id],
      order: [],
      managed: "",
    });
  };
  const short = chosen.filter((t) => t.players.length < 23);
  return (
    <div
      ref={setup}
      className={"stack season-setup" + (size === 16 && step >= 2 ? " alignment-step" : "")}
    >
      <div className="row between">
        <h1 tabIndex={-1}>Start a league</h1>
        <button
          type="button"
          className="subtle"
          disabled={creating}
          onClick={() => askDiscard(true)}
        >
          Discard draft
        </button>
      </div>
      <Steps ref={progress} position={step} steps={steps} onBack={forward} disabled={creating} />
      {step === 0 && (
        <section className="card stack">
          <small>League size</small>
          <Segments
            label="League size"
            values={["8 teams", "16 teams"]}
            value={size + " teams"}
            change={(v) => {
              change({ days: v === "16 teams" ? 60 : 14, order: [], managed: "", selected: [] });
            }}
          />
          {size === 8 ? (
            <>
              <small>Games per team</small>
              <Segments
                label="Games per team"
                values={["14", "28", "42"]}
                value={String(days)}
                change={(v) => change({ days: Number(v) as Season["days"] })}
              />
              <small>Postseason</small>
              <Segments
                label="Postseason"
                values={["Final", "Four-team playoffs"]}
                value={four ? "Four-team playoffs" : "Final"}
                change={(v) => change({ four: v !== "Final" })}
              />
            </>
          ) : (
            <>
              <h2>Two conferences · Four divisions</h2>
              <p>
                60 games per club. Division winners and two wild cards from each conference reach
                the playoffs.
              </p>
            </>
          )}
          <div className="season-summary" role="status" aria-atomic="true">
            <strong>{(days * size) / 2} regular-season games</strong>
            <span>
              {size === 16
                ? "Best of 3, 5 and 7"
                : four
                  ? "Best of 3 semifinals and best of 5 final"
                  : "Top two meet in a best of 3 final"}
            </span>
          </div>
        </section>
      )}
      {step === 1 && (
        <section className="stack card">
          <Segments
            label="Club source"
            values={sources}
            value={source}
            change={(v) => change({ source: v, order: [], managed: "" })}
          />
          {source !== "Hand-pick" && (
            <div className="grid">
              <Pick
                label="Club theme"
                value={theme}
                values={themes}
                change={(theme) => change({ theme })}
              />
              <div>
                <FieldLabel htmlFor="team-parity">Team parity ({parityLabel})</FieldLabel>
                <W.SeedRow className="team-parity">
                  <span>Lopsided</span>
                  <W.RangeInput
                    id="team-parity"
                    aria-label="Team parity"
                    aria-valuetext={parityLabel + ", " + parity + "%"}
                    aria-describedby="parity-hint"
                    type="range"
                    min={0}
                    max={100}
                    value={parity}
                    onChange={(e) => change({ parity: +e.target.value })}
                  />
                  <span>Balanced</span>
                </W.SeedRow>
                <FieldHint id="parity-hint">
                  {parity}% · Higher keeps generated clubs closer in ability.
                </FieldHint>
              </div>
            </div>
          )}
          <details className="season-options">
            <summary>Advanced options</summary>
            <div className="grid">
              <div className="stack">
                <FieldLabel htmlFor="master-seed">Master seed</FieldLabel>
                <W.SeedRow>
                  <TextInput
                    id="master-seed"
                    data-testid="master-seed-input"
                    value={seed}
                    maxLength={64}
                    aria-invalid={(!!error && !seed.trim()) || undefined}
                    aria-describedby={
                      error && !seed.trim() ? "setup-error master-seed-hint" : "master-seed-hint"
                    }
                    onChange={(e) => change({ seed: e.target.value, order: [] })}
                  />
                  <SecondaryButton
                    type="button"
                    aria-label="Re-roll master seed"
                    onClick={() => change({ seed: identifier().slice(0, 8), order: [] })}
                  >
                    Re-roll
                  </SecondaryButton>
                </W.SeedRow>
                <FieldHint id="master-seed-hint">
                  Each season gets a new seed automatically. Reuse a seed with the same clubs and
                  settings to repeat the draw. Coaching decisions can change the result.
                </FieldHint>
              </div>
              {source !== "Hand-pick" && (
                <>
                  <div className="stack">
                    <FieldLabel htmlFor="autogen-seed">Autogen seed</FieldLabel>
                    <W.SeedRow>
                      <TextInput
                        id="autogen-seed"
                        value={autogenSeed}
                        readOnly
                        aria-describedby="autogen-seed-hint"
                      />
                      <SecondaryButton
                        type="button"
                        aria-label="Re-roll autogen seed"
                        onClick={() =>
                          change({
                            autogenSeed: identifier().slice(0, 8),
                            order: [],
                            managed: chosen.some((t) => t.id === managed) ? managed : "",
                          })
                        }
                      >
                        Re-roll
                      </SecondaryButton>
                    </W.SeedRow>
                    <FieldHint id="autogen-seed-hint">
                      Generate different clubs without changing the schedule seed.
                    </FieldHint>
                  </div>
                </>
              )}{" "}
            </div>
          </details>
          {source !== "All autogen" && (
            <>
              <h2>
                {chosen.length} selected ·{" "}
                {source === "Mixed"
                  ? Math.max(0, size - chosen.length) + " generated"
                  : size + " required"}
              </h2>
              <div className="grid">
                {teams.map((t) => {
                  const owner = activeLock(seasons, t);
                  const checked = selected.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      aria-pressed={checked}
                      className="season-club"
                      disabled={!!owner && !checked}
                      onClick={() => select(t.id)}
                    >
                      <TeamBadge team={t} size={36} />
                      {owner ? (
                        <span className="row">
                          <LockKeyhole size={16} />
                          {owner.name}
                        </span>
                      ) : checked ? (
                        <Check />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {short.length > 0 && (
                <div className="stack">
                  <button
                    onClick={() =>
                      change({ autoFill: [...draft.autoFill, ...short.map((t) => t.id)] })
                    }
                  >
                    Fill every roster
                  </button>
                  {short.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => change({ autoFill: [...draft.autoFill, t.id] })}
                    >
                      Fill {t.name} · {t.players.length} / 23
                    </button>
                  ))}
                  <p>
                    To play as is, each club must dress 20. Filling adds missing players when you
                    create this league.
                  </p>
                </div>
              )}
              <button className="link" onClick={() => go("/teams/new")}>
                Create another team
              </button>
            </>
          )}
        </section>
      )}
      {size === 16 && step === 2 && (
        <Alignment
          clubs={aligned}
          conferences={conferences}
          divisions={divisions}
          editor={{
            rename: change,
            reorder: switchClub,
            redraw: () => change({ order: shuffle(order, identifier()) }),
            invalid: error ? problem?.field : undefined,
          }}
        />
      )}
      {step === review && (
        <section className="card stack">
          <div className="grid">
            <label>
              League name
              <input
                id="league-name"
                aria-invalid={(!!error && !name.trim()) || undefined}
                aria-describedby={error && !name.trim() ? "setup-error" : undefined}
                value={name}
                maxLength={48}
                onChange={(e) => change({ name: e.target.value })}
              />
            </label>
            <label>
              Who will you manage?
              <select value={managed} onChange={(e) => change({ managed: e.target.value })}>
                <option value="">Nobody, just watch</option>
                {aligned.map((t) => (
                  <option value={t.id} key={t.id}>
                    {clubName(t)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small>
            {size} clubs · {days} games each
          </small>
          {size === 16 ? (
            <Alignment
              clubs={aligned}
              {...names}
              managed={managed}
              manage={(id) => change({ managed: id })}
            />
          ) : (
            <div className="grid">
              {aligned.map((team) => (
                <button
                  key={team.id}
                  className="season-club"
                  aria-pressed={managed === team.id}
                  onClick={() => change({ managed: managed === team.id ? "" : team.id })}
                >
                  <TeamBadge team={team} size={42} />
                </button>
              ))}
            </div>
          )}
          <p className="muted">
            This season keeps its own roster snapshots. Saved club edits apply to future seasons.
          </p>
        </section>
      )}
      {error && (
        <p id="setup-error" role="alert" className="danger">
          {error}
        </p>
      )}
      <FooterActions className="row season-actions">
        <SecondaryButton
          disabled={creating}
          onClick={() => (step ? forward(step - 1) : go("/leagues"))}
        >
          Back
        </SecondaryButton>
        {step < review ? (
          <PrimaryButton onClick={() => forward(step + 1)}>Next</PrimaryButton>
        ) : (
          <PrimaryButton disabled={creating} onClick={finish}>
            Create League
          </PrimaryButton>
        )}
      </FooterActions>
      {discard && (
        <ConfirmWindow
          title="Discard this league setup?"
          goAhead="Discard setup"
          onClose={() => askDiscard(false)}
          onGoAhead={() => {
            clear();
            go("/leagues");
          }}
        >
          This removes the draft for this tab. Your saved clubs and existing leagues will stay on
          this device.
        </ConfirmWindow>
      )}
    </div>
  );
}
