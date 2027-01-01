import {
  ConfirmWindow,
  LeaguesStyles as Hub,
  EmptyState,
  PrimaryButton,
  SecondaryButton,
} from "@gumlark/blipit-components/game";
import * as React from "react";
import { ArrowLeft, CalendarDays, ChevronRight, Pencil, Plus, Trophy } from "lucide-react";
import { Dialog, TeamBadge } from "@blipit/sports-core/ui";
import {
  createSeason,
  standings,
  pending,
  seasonTeam,
  validate,
  type Season,
} from "@blipit/league";
import { BoxScore } from "./Records";
import { Setup } from "./seasons/Setup";
import { Advance } from "./seasons/Advance";
import {
  type SeasonProps,
  activeLock,
  root,
  identifier,
  errorText,
  clubPath,
  standingsLine,
} from "./seasons/shared";
import { Bracket, Leaders, Memorable, StandingsTable, TeamReport, Winner } from "./seasons/Tables";
import "./seasons.css";

type Detail = SeasonProps & { season: Season };
function NextSeason({ seasons, season: s, teams, save, go }: Detail) {
  const [error, fail] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  if (
    !s.champion ||
    seasons.some((other) => other.franchise === s.franchise && other.year > s.year)
  )
    return null;
  const clubs = s.teams.map((t) => teams.find((newer) => newer.id === t.id) ?? t);
  const blocked = clubs.find((t) => activeLock(seasons, t));
  const next = async () => {
    if (creating) return;
    setCreating(true);
    try {
      for (const club of clubs) {
        const errors = validate(club);
        if (errors.length) throw Error(club.name + " · " + errors[0]);
      }
      const item = createSeason({
        id: identifier(),
        seed: s.seed + "-" + (s.year + 1),
        year: s.year + 1,
        franchise: s.franchise,
        name: s.name,
        days: s.days,
        teams: clubs,
        managed: s.managed,
        qualifiers: s.qualifiers,
        conferences: s.conferences,
        divisions: s.divisions,
      });
      if (await save(item)) go(root(item));
    } catch (e) {
      fail(errorText(e));
    } finally {
      setCreating(false);
    }
  };
  return (
    <div className="stack">
      <button className="primary" disabled={!!blocked || creating} onClick={next}>
        Play season {s.year + 1}
        <ChevronRight size={18} />
      </button>
      {blocked ? (
        <p className="muted">
          {blocked.name} are playing in {activeLock(seasons, blocked)?.name}.
        </p>
      ) : (
        <p className="muted">Same clubs and divisions, latest saved rosters, fresh schedule.</p>
      )}
      {error && (
        <p className="danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
function Rename({ season: s, save }: Detail) {
  const [text, set] = React.useState<string>();
  return (
    <>
      <button className="subtle" aria-label={"Rename " + s.name} onClick={() => set(s.name)}>
        <Pencil size={18} />
      </button>
      {text !== undefined && (
        <Dialog title="Rename this season" onClose={() => set(undefined)}>
          <label>
            League name
            <input value={text} maxLength={48} onChange={(e) => set(e.target.value)} />
          </label>
          <button
            className="primary"
            disabled={!text.trim()}
            onClick={() => {
              save({ ...s, name: text.trim() });
              set(undefined);
            }}
          >
            Save name
          </button>
        </Dialog>
      )}
    </>
  );
}

function History({ seasons, go }: Pick<SeasonProps, "seasons" | "go">) {
  const winners = seasons.filter((s) => s.champion);
  if (!winners.length) return null;
  return (
    <section className="stack">
      <h2>Your champions</h2>
      <div className="grid">
        {winners.map((s) => {
          const team = s.teams[seasonTeam(s, s.champion!)];
          return (
            <button
              className="season-banner"
              key={s.id}
              onClick={() => go(root(s))}
              style={{
                borderColor: team.secondary,
                background: "linear-gradient(145deg," + team.primary + "90, var(--bg))",
              }}
            >
              <Trophy size={30} />
              <TeamBadge team={team} />
              <small>
                {s.name} · Season {s.year}
              </small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function List(props: SeasonProps) {
  const { seasons, go, remove } = props;
  const [abandon, confirm] = React.useState<Season>();
  const active = seasons.filter((s) => !s.champion);
  const finished = seasons.filter(
    (s) =>
      s.champion &&
      !seasons.some((other) => other.franchise === s.franchise && other.year > s.year),
  );
  const describe = (s: Season) => {
    const rows = standings(s);
    const next = pending(s).find(
      (f) => s.managed < 0 || f.away === s.managed || f.home === s.managed,
    );
    const selected = rows.find((row) => row.team === s.managed);
    return (
      <article key={s.id} className="card stack">
        <div className="row between">
          <small>
            Season {s.year} ·{" "}
            {s.champion ? "Final" : s.series.length ? "Playoffs" : "Day " + s.day + " / " + s.days}
          </small>
          <Rename {...props} season={s} />
        </div>
        <h2>{s.name}</h2>
        {selected ? (
          <div className="row between">
            <TeamBadge team={s.teams[selected.team]} size={38} />
            <b>
              {standingsLine(selected.w, selected.l, selected.otl)} · {selected.points} pts
            </b>
          </div>
        ) : (
          <p className="muted">
            {rows[0].played
              ? "Leading · " + s.teams[rows[0].team].name + " · " + rows[0].points + " pts"
              : s.teams.length + " clubs · Just watching"}
          </p>
        )}
        {next && (
          <p>
            Next · {s.teams[next.away].name} at {s.teams[next.home].name}
          </p>
        )}
        <div className="row">
          <button className={s.champion ? "" : "primary"} onClick={() => go(root(s))}>
            {s.champion ? "Season recap" : "Continue"}
            <ChevronRight size={16} />
          </button>
          {!s.champion && (
            <button onClick={() => go(root(s) + "/schedule")}>
              <CalendarDays size={16} />
              Schedule
            </button>
          )}
          {!s.champion && (
            <button className="danger" onClick={() => confirm(s)}>
              Abandon season
            </button>
          )}
        </div>
        <NextSeason {...props} season={s} />
      </article>
    );
  };
  return (
    <div className="stack league-hub">
      <Hub.HubHeading>
        <h1>Leagues</h1>
        <PrimaryButton onClick={() => go("/leagues/new")}>
          <Plus />
          {seasons.length ? "Start a new league" : "Start a league"}
        </PrimaryButton>
      </Hub.HubHeading>
      {!seasons.length && (
        <EmptyState
          panel
          icon={<Trophy size={48} />}
          title="Who takes the Cup?"
          body="Bring a team of your own or generate an entire league. Take the bench or watch the race for the playoffs."
        >
          <Hub.SectionActions>
            <SecondaryButton onClick={() => go("/teams/new")}>Create a team</SecondaryButton>
            <PrimaryButton onClick={() => go("/leagues/new")}>Set up a season</PrimaryButton>
          </Hub.SectionActions>
        </EmptyState>
      )}
      {!!active.length && <div className="grid">{active.map(describe)}</div>}
      {!!finished.length && (
        <>
          <h2>Between seasons</h2>
          <div className="grid">{finished.map(describe)}</div>
        </>
      )}
      <History seasons={seasons} go={go} />
      {abandon && (
        <ConfirmWindow
          title={"Abandon " + abandon.name + "?"}
          goAhead="Abandon permanently"
          onClose={() => confirm(undefined)}
          onGoAhead={() => {
            remove(abandon.id);
            confirm(undefined);
          }}
        >
          <p>
            This removes the schedule, standings and unfinished games. Completed games stay on
            career records.
          </p>
          {abandon.year > 1 && (
            <p>You can restart season {abandon.year} from the previous season.</p>
          )}
        </ConfirmWindow>
      )}
    </div>
  );
}
function Board(props: Detail) {
  const { go, season: s, seasons } = props;
  return (
    <div className="stack">
      <div className="row between">
        <button className="link" onClick={() => go("/leagues")}>
          <ArrowLeft size={17} /> Leagues
        </button>
        <small>
          Season {s.year} · {s.teams.length} clubs · Seed {s.seed}
        </small>
      </div>
      <div className="row between">
        <div className="row">
          <h1>{s.name}</h1>
          <Rename {...props} />
        </div>
        {s.managed < 0 && !s.champion ? (
          <span className="muted">Select a club in the standings to take charge.</span>
        ) : s.managed >= 0 ? (
          <button onClick={() => go(clubPath(s, s.managed))}>
            <TeamBadge team={s.teams[s.managed]} size={36} />
          </button>
        ) : null}
      </div>
      {s.champion ? (
        <>
          <Winner season={s} go={go} />
          <NextSeason {...props} />
          <button onClick={() => go(root(s) + "/schedule")}>
            <CalendarDays size={18} />
            Schedule and box scores
          </button>
        </>
      ) : (
        <Advance {...props} schedule={false} />
      )}
      <Bracket season={s} go={go} />
      <div className="season-columns">
        <StandingsTable season={s} go={go} />
        <Leaders season={s} go={go} />
      </div>
      {s.champion && (
        <>
          <Memorable season={s} go={go} />
          <History seasons={seasons.filter((x) => x.franchise === s.franchise)} go={go} />
        </>
      )}
    </div>
  );
}

export function Seasons(props: SeasonProps) {
  const { path, go, seasons } = props;
  const [, , id, sub, item, view, player] = path.split("/");
  // Keep the origin while moving between the schedule, a club report and a
  // box. Browser Back and the in-app link can both return to the selected row.
  const origin = React.useRef<{ box: string; from: string; y: number } | null>(null);
  React.useLayoutEffect(() => {
    const saved = origin.current;
    if (!saved || saved.box === path) return;
    if (saved.from === path) {
      const frame = requestAnimationFrame(() => {
        if (origin.current === saved) {
          origin.current = null;
          window.scrollTo(0, saved.y);
        }
      });
      return () => cancelAnimationFrame(frame);
    }
    origin.current = null;
  }, [path]);
  if (!id) return <List {...props} />;
  if (id === "new") return <Setup {...props} />;
  const season = seasons.find((s) => s.id === id);
  if (!season)
    return (
      <section className="card stack">
        <h2>League unavailable</h2>
        <button onClick={() => go("/leagues")}>My leagues</button>
      </section>
    );
  const detail = {
    ...props,
    season,
    go: (to: string, replace?: boolean) => {
      if (to.startsWith(root(season) + "/games/"))
        origin.current = { box: to, from: path, y: window.scrollY };
      go(to, replace);
    },
  };
  if (sub === "schedule")
    return (
      <div className="stack" key={id}>
        <button className="link" onClick={() => go(root(season))}>
          <ArrowLeft size={16} /> {season.name}
        </button>
        <Advance {...detail} schedule />
      </div>
    );
  if (sub === "games") {
    const fixture = season.games.find((f) => f.id === item);
    const from = origin.current?.box === path ? origin.current.from : undefined;
    return (
      <div className="stack">
        {from && from !== root(season) + "/schedule" && (
          <button className="link" onClick={() => go(from)}>
            <ArrowLeft size={16} />
            {from.includes("/players/")
              ? "Player report"
              : from.includes("/teams/")
                ? "Club report"
                : season.name}
          </button>
        )}
        <button className="link" onClick={() => go(root(season) + "/schedule")}>
          <ArrowLeft size={16} />
          Schedule
        </button>
        {fixture?.box ? (
          <>
            <h1>Day {fixture.day} · Box score</h1>
            <BoxScore
              box={fixture.box}
              go={go}
              teams={[season.teams[fixture.away], season.teams[fixture.home]]}
            />
          </>
        ) : (
          <p>That game has no final result.</p>
        )}
      </div>
    );
  }
  if (sub === "teams")
    return (
      <TeamReport
        key={path}
        {...detail}
        index={seasonTeam(season, item)}
        playerId={view === "players" ? player : undefined}
      />
    );
  return <Board key={id} {...detail} />;
}
