import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Club } from "../../packages/league/src/index";
import { newClub, rosterProblem } from "../../packages/league/src/index";
import { dress } from "../../packages/league/src/index";
import { PATHS } from "../routes";

export function ClubHome() {
  return (
    <section className="home-screen" data-testid="home-screen">
      <img src={`${import.meta.env.BASE_URL || "/"}logo.svg`} width={280} height={200} alt="Blipit Ice" />
      <p className="home-sub">Self-playing hockey simulator</p>
      <p className="section-label">Exhibition</p>
      <div className="menu">
        <Link className="btn" data-testid="home-new-game-button" to={PATHS.exhibition}>New Exhibition Game</Link>
        <Link className="btn" data-testid="home-manage-teams-button" to={PATHS.teams}>Manage Teams</Link>
      </div>
      <p className="home-credit">
        <a href="https://gumlark.com/?utm_source=blipit" target="_blank" rel="noopener noreferrer">A Gumlark game</a>
      </p>
    </section>
  );
}

export function ManageTeams({ clubs }: { clubs: Club[] }) {
  return (
    <section className="home-screen" data-testid="manage-teams">
      <h1>Manage Teams</h1>
      <div className="menu">
        <Link className="btn primary" data-testid="create-team" to={PATHS.create}>Create Team</Link>
        {clubs.map((club) => (
          <Link key={club.id} className="btn team-link" to={PATHS.edit(club.id)}>
            <i style={{ background: club.colors.primary }} />
            {club.city} {club.nickname}
            <span>{club.demo ? "Demo" : "Yours"}</span>
          </Link>
        ))}
        <Link className="btn ghost" to={PATHS.home}>Back</Link>
      </div>
    </section>
  );
}

export function ExhibitionForm({ clubs }: { clubs: Club[] }) {
  const navigate = useNavigate();
  const [awayId, setAwayId] = useState(clubs[0]?.id ?? "");
  const [homeId, setHomeId] = useState(clubs[1]?.id ?? clubs[0]?.id ?? "");
  const same = awayId === homeId;
  return (
    <section className="grid" data-testid="exhibition">
      <div className="card">
        <h1>New exhibition</h1>
        <p>Pick two clubs. The same two, in the same buildings, play the same night.</p>
        <label className="muted">Away
          <select className="select" aria-label="Away" value={awayId} onChange={(event) => setAwayId(event.target.value)}>
            {clubs.map((club) => <option key={club.id} value={club.id}>{club.city} {club.nickname}</option>)}
          </select>
        </label>
        <label className="muted">Home
          <select className="select" aria-label="Home" value={homeId} onChange={(event) => setHomeId(event.target.value)}>
            {clubs.map((club) => <option key={club.id} value={club.id}>{club.city} {club.nickname}</option>)}
          </select>
        </label>
        <div className="actions">
          <button className="btn primary" data-testid="drop-puck" disabled={same || clubs.length < 2} onClick={() => navigate(PATHS.play(awayId, homeId))}>
            Drop the puck
          </button>
          <Link className="btn" to={PATHS.home}>Back</Link>
        </div>
        {same && <p>A club cannot play itself.</p>}
      </div>
    </section>
  );
}

const POSITIONS = ["C", "L", "R", "F", "D", "G"];

export function ClubEditor({
  clubs,
  editing,
  onSave,
}: {
  clubs: Club[];
  editing: Club | null;
  onSave: (clubs: Club[]) => void;
}) {
  const navigate = useNavigate();
  const draft = editing ?? newClub({ city: "New", nickname: "Club", abbrev: "NEW" });
  const [club, setClub] = useState<Club>(draft);
  const [problem, setProblem] = useState<string | null>(null);

  const setPlayer = (id: number, patch: Partial<Club["players"][number]>) => {
    setClub({ ...club, players: club.players.map((player) => (player.id === id ? { ...player, ...patch, team: club.abbrev } : player)) });
  };

  const save = () => {
    const abbrev = club.abbrev.trim().toUpperCase();
    if (!club.city.trim() || !club.nickname.trim() || abbrev.length < 2) {
      setProblem("A club needs a city, a name, and a two or three letter mark.");
      return;
    }
    const taken = clubs.some((other) => other.id !== club.id && other.abbrev === abbrev);
    if (taken) {
      setProblem(`${abbrev} is already a club.`);
      return;
    }
    const players = club.players.map((player) => ({ ...player, team: abbrev }));
    const roster = rosterProblem(players);
    if (roster) {
      setProblem(roster);
      return;
    }
    const nextClub = { ...club, city: club.city.trim(), nickname: club.nickname.trim(), abbrev, players };
    const next = clubs.some((other) => other.id === club.id)
      ? clubs.map((other) => (other.id === club.id ? nextClub : other))
      : [...clubs, nextClub];
    onSave(next);
    navigate(PATHS.team(abbrev));
  };

  const remove = () => {
    onSave(clubs.filter((other) => other.id !== club.id));
    navigate(PATHS.home);
  };

  const night = dress(club.players);
  return (
    <section className="grid" data-testid="club-editor">
      <div className="card" style={{ borderColor: club.colors.primary }}>
        <h1>{editing ? `Edit ${editing.city} ${editing.nickname}` : "Make a club"}</h1>
        <div className="row">
          <label className="muted">City
            <input className="select" aria-label="City" value={club.city} onChange={(event) => setClub({ ...club, city: event.target.value })} />
          </label>
          <label className="muted">Name
            <input className="select" aria-label="Name" value={club.nickname} onChange={(event) => setClub({ ...club, nickname: event.target.value })} />
          </label>
          <label className="muted">Mark
            <input className="select" aria-label="Mark" value={club.abbrev} maxLength={3} onChange={(event) => setClub({ ...club, abbrev: event.target.value.toUpperCase() })} />
          </label>
        </div>
        <div className="row">
          <label className="muted">Sweater
            <input aria-label="Sweater color" type="color" value={club.colors.primary} onChange={(event) => setClub({ ...club, colors: { ...club.colors, primary: event.target.value } })} />
          </label>
          <label className="muted">Away
            <input aria-label="Away color" type="color" value={club.colors.secondary} onChange={(event) => setClub({ ...club, colors: { ...club.colors, secondary: event.target.value } })} />
          </label>
          <label className="muted">Trim
            <input aria-label="Trim color" type="color" value={club.colors.accent} onChange={(event) => setClub({ ...club, colors: { ...club.colors, accent: event.target.value } })} />
          </label>
        </div>
        <p className="muted">Dressed tonight: {night.forwards.length} forwards, {night.defense.length} defense, {night.goalies.length} goalies.</p>
        {problem && <p>{problem}</p>}
        <div className="actions">
          <button className="btn primary" data-testid="save-club" onClick={save}>Save club</button>
          {editing && <button className="btn" onClick={remove}>Delete</button>}
          <Link className="btn" to={PATHS.teams}>Back to teams</Link>
        </div>
      </div>
      <div className="list">
        {club.players.map((player) => (
          <div className="game-row" key={player.id}>
            <input className="select" aria-label={`${player.last} first`} value={player.first} onChange={(event) => setPlayer(player.id, { first: event.target.value })} />
            <input className="select" aria-label={`${player.last} last`} value={player.last} onChange={(event) => setPlayer(player.id, { last: event.target.value })} />
            <select className="select" aria-label={`${player.last} position`} value={player.pos} onChange={(event) => setPlayer(player.id, { pos: event.target.value })}>
              {POSITIONS.map((pos) => <option key={pos}>{pos}</option>)}
            </select>
            <input className="select" aria-label={`${player.last} number`} value={player.num ?? ""} onChange={(event) => setPlayer(player.id, { num: Number(event.target.value) || 0 })} />
            <select className="select" aria-label={`${player.last} shoots`} value={player.shoots ?? "R"} onChange={(event) => setPlayer(player.id, { shoots: event.target.value })}>
              <option>L</option>
              <option>R</option>
            </select>
          </div>
        ))}
      </div>
    </section>
  );
}
