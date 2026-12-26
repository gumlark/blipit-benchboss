import * as React from "react";
import { ArrowLeftRight, Dices, LockKeyhole, Check } from "lucide-react";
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

const sources = ["All autogen", "Mixed", "Hand-pick"] as const;
type Source = (typeof sources)[number];
const themes = ["Classic", "Sci-fi", "Whimsical", "Mix"] as const;
const draftKey = "blipit-ice-league-setup-v1";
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
      Array.isArray(data.divisions)
    )
      return { ...initial(), ...data };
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
    let generated = makeTeam(draft.seed, i, draft.theme, draft.parity);
    while (ids.has(generated.id))
      generated = makeTeam(draft.seed + "/" + ++retry, i, draft.theme, draft.parity);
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
  const [step, move] = React.useState(0);
  const [error, fail] = React.useState("");
  const [swap, choose] = React.useState(-1);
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
    selected,
    parity,
    name,
    managed,
    four,
    conferences,
    divisions,
  } = draft;
  const size = days === 60 ? 16 : 8;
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
    draft.order.length === size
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
  const forward = (next: number) => {
    fail("");
    if (next <= step) {
      move(next);
      return;
    }
    if (next > 1 && errors()) {
      move(1);
      fail(errors());
      return;
    }
    if (next > 2 && size === 16 && [...divisions, ...conferences].some((v) => !v.trim())) {
      move(2);
      fail("Name both conferences and all four divisions.");
      return;
    }
    move(next);
  };
  const finish = () => {
    const issue = errors();
    if (issue) {
      fail(issue);
      return;
    }
    if (!name.trim()) {
      fail("Name your league.");
      return;
    }
    try {
      const s = createSeason({
        id: identifier(),
        name,
        days,
        teams: aligned,
        managed: aligned.findIndex((t) => t.id === managed),
        seed,
        conferences,
        divisions,
        qualifiers: size === 16 ? 8 : four ? 4 : 2,
      });
      const updates = s.teams.filter(
        (t) => !teams.some((a) => a.id === t.id) || draft.autoFill.includes(t.id),
      );
      if (updates.length) addTeams(updates);
      save(s);
      clear();
      go(root(s));
    } catch (e) {
      fail(errorText(e));
    }
  };
  const switchClub = (i: number) => {
    if (swap < 0) {
      choose(i);
      return;
    }
    const next = order.slice();
    [next[i], next[swap]] = [next[swap], next[i]];
    change({ order: next });
    choose(-1);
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
    <div className="stack season-setup">
      <div className="row between">
        <h1>Start a league</h1>
        <button
          className="subtle"
          onClick={() => {
            clear();
            go("/leagues");
          }}
        >
          Cancel
        </button>
      </div>
      <Steps current={step} steps={steps} onSelect={forward} />
      {step === 0 && (
        <section className="card stack">
          <small>League size</small>
          <Segments
            label="League size"
            values={["8 teams", "16 teams"]}
            value={size + " teams"}
            change={(v) => {
              change({ days: v === "16 teams" ? 60 : 14, order: [], managed: "", selected: [] });
              choose(-1);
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
          <div className="season-summary">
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
            change={(v) => {
              change({ source: v, order: [], managed: "" });
              choose(-1);
            }}
          />
          <div className="grid">
            <label>
              Season seed
              <div className="row nowrap">
                <input
                  value={seed}
                  maxLength={64}
                  onChange={(e) => change({ seed: e.target.value, order: [] })}
                />
                <button
                  aria-label="Roll a seed"
                  onClick={() => change({ seed: identifier().slice(0, 8), order: [] })}
                >
                  <Dices size={20} />
                </button>
              </div>
            </label>
            {source !== "Hand-pick" && (
              <>
                <Pick
                  label="Club theme"
                  value={theme}
                  values={themes}
                  change={(theme) => change({ theme })}
                />
                <label>
                  Parity · {parity}%
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={parity}
                    onChange={(e) => change({ parity: +e.target.value })}
                  />
                  <span className="muted">Higher keeps generated clubs closer in ability.</span>
                </label>
              </>
            )}
          </div>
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
        <div className="stack">
          <div className="row between">
            <span className="row">
              <ArrowLeftRight /> Select two clubs to trade places.
            </span>
            <button
              onClick={() => {
                change({ order: shuffle(order, identifier()) });
                choose(-1);
              }}
            >
              Draw again
            </button>
          </div>
          {[0, 1].map((c) => (
            <section className="card stack" key={c}>
              <label>
                Conference {c + 1}
                <input
                  value={conferences[c]}
                  maxLength={25}
                  onChange={(e) =>
                    change({
                      conferences: conferences.map((v, i) => (i === c ? e.target.value : v)),
                    })
                  }
                />
              </label>
              <div className="grid">
                {[c * 2, c * 2 + 1].map((d) => (
                  <div className="stack" key={d}>
                    <label>
                      Division {d + 1}
                      <input
                        value={divisions[d]}
                        maxLength={25}
                        onChange={(e) =>
                          change({
                            divisions: divisions.map((v, i) => (i === d ? e.target.value : v)),
                          })
                        }
                      />
                    </label>
                    {aligned.slice(d * 4, d * 4 + 4).map((team, n) => (
                      <button
                        className="season-club"
                        key={team.id}
                        aria-pressed={swap === d * 4 + n}
                        onClick={() => switchClub(d * 4 + n)}
                      >
                        <TeamBadge team={team} size={34} />
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {step === review && (
        <section className="card stack">
          <div className="grid">
            <label>
              League name
              <input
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
            {size} clubs · {days} games each · {seed}
          </small>
          <div className="grid">
            {aligned.map((team, i) => (
              <button
                key={team.id}
                className="season-club"
                aria-pressed={managed === team.id}
                onClick={() => change({ managed: managed === team.id ? "" : team.id })}
              >
                <TeamBadge team={team} size={42} />
                {size === 16 && (
                  <span className="muted">
                    {conferences[Math.floor(i / 8)]} · {divisions[Math.floor(i / 4)]}
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="muted">
            This season keeps its own roster snapshots. Saved club edits apply to future seasons.
          </p>
        </section>
      )}
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      <div className="row between">
        <button onClick={() => (step ? forward(step - 1) : go("/leagues"))}>Back</button>
        {step < review ? (
          <button className="primary" onClick={() => forward(step + 1)}>
            Next
          </button>
        ) : (
          <button className="primary" onClick={finish}>
            Create League
          </button>
        )}
      </div>
    </div>
  );
}
