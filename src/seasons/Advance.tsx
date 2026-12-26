import { ConfirmWindow, ScheduleDays } from "@gumlark/blipit-components/game";
import * as React from "react";
import { CalendarDays, ChevronRight, FastForward, Play, Square, UserRoundCog } from "lucide-react";
import { start } from "@blipit/engine";
import {
  finalize,
  inGame,
  nextStarter,
  pending,
  type Box,
  type Fixture,
  type Season,
  type Team,
} from "@blipit/league";
import { Crest, Dialog } from "@blipit/sports-core/ui";
import { clock } from "@blipit/sports-core/playback";
import { type SeasonProps, clubPath, root, errorText } from "./shared";
import { applyAIRisk } from "../Coach";
import { resultLabel } from "./Tables";
import { scopedKey } from "../librarySelection";

type Mode = "game" | "day" | "week" | "regular" | "all" | "others";
type Request = { mode: Mode; fixture?: Fixture };
type Run = { worker: Worker; stop: boolean };
type Progress = { count: number; day: number; open: number; stop: boolean; game: string };

function matchup(s: Season, f: Fixture): [Team, Team] {
  const pick = (i: number) => ({ ...s.teams[i], starter: nextStarter(s, i) });
  return [pick(f.away), pick(f.home)];
}
function opening(s: Season, f: Fixture, teams: [Team, Team], managed: number) {
  return start(teams[0], teams[1], f.seed, { id: f.id, managed, playoff: !!f.series });
}
function chooseGame(s: Season, from: number, { mode, fixture }: Request) {
  if (s.champion) return undefined;
  const open = pending(s);
  switch (mode) {
    case "game":
      return open.find((f) => f.id === fixture?.id);
    case "day":
      return s.day === from ? open[0] : undefined;
    case "others":
      return open.find((f) => !inGame(f, s.managed));
    case "week":
      return s.day < from + 7 ? open[0] : undefined;
    case "regular":
      return s.day <= s.days ? open[0] : undefined;
    case "all":
      return open[0];
  }
}

type Props = SeasonProps & { season: Season; schedule: boolean };
export function Advance(props: Props) {
  const { season: s, live, play, go, schedule } = props;
  const [day, show] = React.useState<number | "all">(() => {
    try {
      const saved = sessionStorage.getItem(scopedKey("ice:schedule:" + s.id));
      if (schedule && saved === "all") return "all";
      const value = Number(saved);
      if (Number.isInteger(value) && value > 0 && schedule)
        return Math.min(value, Math.max(s.days, s.day));
    } catch {
      /* Start at today's schedule. */
    }
    return s.day;
  });
  const [request, confirm] = React.useState<Request>();
  const [preview, setPreview] = React.useState<{
    f: Fixture;
    teams: [Team, Team];
    managed: number;
  }>();
  const [status, progress] = React.useState<Progress>();
  const [error, fail] = React.useState("");
  const run = React.useRef<Run | null>(null);
  const current = React.useRef(props);
  current.current = props;
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      run.current?.worker.terminate();
      run.current = null;
    };
  }, []);
  const today = pending(s);
  const managed = today.find((f) => inGame(f, s.managed));
  const visible = schedule ? day : s.day;
  const games =
    visible === "all"
      ? s.games.slice().sort((a, b) => a.day - b.day)
      : s.games.filter((g) => g.day === visible);
  const scheduleDay = (n: number | "all") => {
    show(n);
    try {
      sessionStorage.setItem(scopedKey("ice:schedule:" + s.id), String(n));
    } catch {
      /* Local navigation remains usable. */
    }
  };
  const stop = () => {
    if (run.current) run.current.stop = true;
    progress((p) => p && { ...p, stop: true });
  };
  const simulate = (request: Request) => {
    if (run.current) return;
    fail("");
    confirm(undefined);
    let worker: Worker;
    try {
      worker = new Worker(new URL("../season.worker.ts", import.meta.url), { type: "module" });
    } catch (e) {
      fail(errorText(e));
      return;
    }
    const task = { worker, stop: false };
    run.current = task;
    let state = s,
      count = 0;
    function finish(message = "") {
      worker.terminate();
      if (!mounted.current || run.current !== task) return;
      run.current = null;
      progress(undefined);
      fail(message);
      if (schedule) scheduleDay(state.day);
    }
    worker.onerror = (e) => finish("Season worker failed. " + e.message);
    const next = () => {
      const game = chooseGame(state, s.day, request);
      if (task.stop || !game) {
        finish();
        return;
      }
      const teams = matchup(state, game);
      progress({
        count,
        day: state.day,
        game: teams[0].name + " at " + teams[1].name,
        open: state.games.filter((f) => !f.box).length,
        stop: false,
      });
      worker.onmessage = async ({ data }: MessageEvent<{ box?: Box; error?: string }>) => {
        if (!mounted.current || run.current !== task) return;
        if (!data.box) {
          finish(data.error ?? "No result returned.");
          return;
        }
        try {
          // The persisted schedule may include a newer name, manager or
          // simultaneous result. Use that revision for the next game.
          const saved = await current.current.save(finalize(state, data.box));
          if (!saved) {
            finish();
            return;
          }
          state = saved;
          current.current.record(data.box, teams, state.id);
          if (!mounted.current || run.current !== task) return;
          count++;
          next();
        } catch (e) {
          finish(errorText(e));
        }
      };
      try {
        const simulation = opening(state, game, teams, -1);
        applyAIRisk(simulation, props.aiRisk ?? 50);
        worker.postMessage(simulation);
      } catch (e) {
        finish(errorText(e));
      }
    };
    next();
  };
  const restarts = ({ mode, fixture }: Request) =>
    live.some((g) =>
      today.some(
        (f) =>
          g.id === f.id &&
          (!fixture || fixture.id === f.id) &&
          (mode !== "others" || !inGame(f, s.managed)),
      ),
    );
  const ask = (mode: Mode, fixture?: Fixture) => {
    const request = { mode, fixture };
    const isManaged = s.managed >= 0 && (fixture ? inGame(fixture, s.managed) : mode !== "others");
    const mayReset = restarts(request);
    if (mode === "all" || mode === "regular" || isManaged || mayReset) confirm(request);
    else simulate(request);
  };
  const startPreview = (fixture: Fixture, managed: number) =>
    setPreview({ f: fixture, managed, teams: matchup(s, fixture) });
  const startLive = () => {
    if (!preview) return;
    try {
      const { teams, f, managed } = preview;
      play(opening(s, f, teams, managed), s.id);
      setPreview(undefined);
    } catch (e) {
      fail(errorText(e));
      setPreview(undefined);
    }
  };
  const otherGames = today.some((f) => !inGame(f, s.managed));
  const seasonRemaining = s.games.filter((f) => !f.box).length;
  return (
    <section className="stack card">
      <div className="row between">
        <h2>
          {visible === "all"
            ? "Full schedule"
            : (schedule ? "Schedule" : s.champion ? "Final day" : "Today") + " · Day " + visible}
        </h2>
        {!schedule ? (
          <button
            onClick={() => {
              scheduleDay(s.day);
              go(root(s) + "/schedule");
            }}
          >
            <CalendarDays size={18} /> Schedule
          </button>
        ) : (
          <ScheduleDays
            selected={day}
            active={!s.champion}
            onChange={scheduleDay}
            currentDay={s.day}
            days={Array.from({ length: Math.max(s.day, s.days) }, (_, i) => ({
              day: i + 1,
              label: (i >= s.days ? "Playoffs · " : "") + "Day " + (i + 1),
            }))}
          />
        )}
      </div>
      {visible !== "all" && visible > s.day && (
        <p className="muted">Finish day {s.day} to unlock the next day.</p>
      )}
      {error && (
        <p role="alert" className="danger">
          {error}
        </p>
      )}
      {!s.champion && visible === s.day && (
        <div className="row">
          {s.managed < 0 || !managed ? (
            <button className="primary" onClick={() => ask("day")}>
              <FastForward size={18} />
              Simulate today's games
            </button>
          ) : (
            otherGames && (
              <button className="primary" onClick={() => ask("others")}>
                Simulate the others
              </button>
            )
          )}
          <button onClick={() => ask("week")}>Play a week</button>
          {s.day <= s.days && (
            <button onClick={() => ask("regular")}>
              {s.qualifiers === 2 ? "Play to the final" : "Play to the playoffs"}
            </button>
          )}
          <button onClick={() => ask("all")}>Simulate all the games left</button>
        </div>
      )}
      <div className="fixture-list">
        {games.map((f, i) => {
          const part = live.find((g) => g.id === f.id);
          const mine = inGame(f, s.managed);
          return (
            <React.Fragment key={f.id}>
              {visible === "all" && f.day !== games[i - 1]?.day && (
                <h3 className="schedule-heading">
                  {f.day > s.days ? "Playoffs · " : ""}Day {f.day}
                </h3>
              )}
              <div
                role="group"
                aria-label={
                  s.teams[f.away].name + " at " + s.teams[f.home].name + " · Day " + f.day
                }
                className={"season-fixture" + (mine ? " mine" : "")}
              >
                <div className="fixture-sides">
                  {[f.away, f.home].map((i, side) => {
                    const team = s.teams[i];
                    return (
                      <button className="link" key={team.id} onClick={() => go(clubPath(s, i))}>
                        <Crest
                          name={team.crest}
                          primary={team.primary}
                          secondary={team.secondary}
                          size={30}
                        />
                        {team.name}
                        <small>{!side ? "Away" : "Home"}</small>
                      </button>
                    );
                  })}
                </div>
                {f.box ? (
                  <button className="finished" onClick={() => go(root(s) + "/games/" + f.id)}>
                    <b>{resultLabel(f)}</b> Box score <ChevronRight size={15} />
                  </button>
                ) : f.day !== s.day ? (
                  <small>Upcoming</small>
                ) : (
                  <div className="row">
                    {part ? (
                      <button className="primary" onClick={() => play(part, s.id)}>
                        Continue · {part.score.join("–")} · {clock(part.clock)}
                      </button>
                    ) : (
                      <>
                        {mine && (
                          <button className="primary" onClick={() => startPreview(f, s.managed)}>
                            <UserRoundCog size={17} />
                            Play in Manager Mode
                          </button>
                        )}
                        <button onClick={() => startPreview(f, -1)}>
                          <Play size={16} />
                          Watch
                        </button>
                      </>
                    )}
                    <button onClick={() => ask("game", f)}>Auto-simulate</button>
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>
      {preview && (
        <Dialog title="Starting goalies" onClose={() => setPreview(undefined)}>
          <p>
            Freshness and recent workloads set the default starters. You can choose either dressed
            goalie before the opening draw.
          </p>
          {preview.teams.map((team, side) => (
            <label key={team.id}>
              {team.name}
              <select
                value={team.starter}
                disabled={preview.managed !== -1 && preview.managed !== side}
                onChange={(e) => {
                  const teams: [Team, Team] = [...preview.teams];
                  teams[side] = { ...team, starter: +e.target.value };
                  setPreview({ ...preview, teams });
                }}
              >
                {[18, 19].map((i) => {
                  const ti = side ? preview.f.home : preview.f.away;
                  const last = s.games
                    .slice()
                    .reverse()
                    .find(
                      (f) =>
                        f.box && inGame(f, ti) && f.box.stats[(ti === f.away ? 0 : 20) + i].toi,
                    );
                  return (
                    <option value={i} key={i}>
                      {team.players[i].name} · {last ? "last played day " + last.day : "rested"}
                    </option>
                  );
                })}
              </select>
            </label>
          ))}
          <small>
            {preview.f.series ? "Playoff overtime" : "Regular season"} · Seed {preview.f.seed}
          </small>
          <button className="primary" onClick={startLive}>
            Drop the puck
          </button>
        </Dialog>
      )}
      {request && (
        <ConfirmWindow
          title="Simulate games?"
          goAhead="Start simulation"
          isSafe={!restarts(request)}
          onGoAhead={() => simulate(request)}
          onClose={() => confirm(undefined)}
        >
          <p>
            {request.mode === "others"
              ? "Simulate the other clubs while leaving your own game untouched."
              : request.mode === "game"
                ? "The computer will coach both teams for this game."
                : request.mode === "week"
                  ? "Play up to seven days, including your club."
                  : request.mode === "regular"
                    ? "Play through the end of the regular season."
                    : "Let the coaches play through the selected games, including your club."}
          </p>
          {restarts(request) && (
            <p className="danger">
              Any unfinished game in this selection will restart from the opening draw. Its coaching
              decisions will be discarded.
            </p>
          )}
          <p>{seasonRemaining} scheduled games remain. Later playoff games are added as needed.</p>
        </ConfirmWindow>
      )}
      {status && (
        <Dialog title={"Day " + status.day + " · Simulating"} onClose={stop}>
          <p aria-live="polite">{status.game}</p>
          <progress
            aria-label="Games completed in this simulation"
            value={status.count}
            max={Math.max(1, status.count + status.open)}
          />
          <p>
            {status.count} completed this run · {status.open} still scheduled
          </p>
          <button onClick={status.stop ? undefined : stop} aria-disabled={status.stop}>
            <Square size={17} />
            {status.stop ? "Stopping after this game" : "Stop"}
          </button>
        </Dialog>
      )}
    </section>
  );
}
