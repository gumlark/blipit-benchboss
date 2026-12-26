import * as React from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Check,
  ChevronRight,
  Dices,
  GripVertical,
  LockKeyhole,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Shield,
  Sparkles,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  arrange,
  budget,
  cap,
  coreSkills,
  crests,
  defaultUnits,
  fill,
  lock,
  makePlayer,
  makeTeam,
  positions,
  role,
  skills,
  swap,
  validate,
  type Player,
  type Team,
  type Units,
  type Position,
} from "@blipit/league";
import { Crest, Dialog, Steps } from "@blipit/sports-core/ui";
import "./clubs.css";

interface Props {
  teams: Team[];
  busy: string[];
  id: string;
  save: (team: Team) => void;
  remove: (id: string) => void;
  go: (path: string) => void;
}
type Place = { step: number; player?: string };
type Draft = {
  club: Team;
  place: Place;
  manualCode: boolean;
  manualCrest: boolean;
  customLooks: string[];
};
type Confirm = { title: string; body: string; action: string; accept: () => void };
const draftKey = (id: string) => "blipit-ice:draft:v1:" + id;
const rosterLimit = 30;
const starters = 20;
const target = 23;
const requestID = () => crypto.randomUUID();
const positionName: Record<Position, string> = {
  C: "Center",
  LW: "Left wing",
  RW: "Right wing",
  D: "Defense",
  G: "Goalie",
};
const unitName: Record<keyof Units, string> = {
  pp: "Power play",
  pk: "Penalty kill",
  ot: "Overtime",
  so: "Shootout",
};
const playerTabs = ["Info", "Face", "Body", "Gear", "Ratings"];
const lookTabs = ["Colors", "Jersey", "Crest"];
const stepNames = ["Name", "Look", "Players"];
const colors = [
  "#071d3c",
  "#134a98",
  "#006a88",
  "#099788",
  "#1c6950",
  "#8948ae",
  "#8b1642",
  "#c51b34",
  "#e95e20",
  "#f3b933",
  "#9cf7de",
  "#9edff9",
  "#f6f8ff",
  "#a1b3bd",
  "#3e5065",
  "#161b27",
];
const skin = [
  "#f9d9b6",
  "#edbd98",
  "#d59771",
  "#b87951",
  "#935c43",
  "#6d4233",
  "#4e3023",
  "#34201a",
];
const hair = [
  "#191818",
  "#523621",
  "#7b5338",
  "#c9915b",
  "#e6c68f",
  "#9d421d",
  "#8d9699",
  "#d9e5e7",
];
const slot = (i: number) =>
  i < 12
    ? "Line " + (1 + Math.floor(i / 3))
    : i < 18
      ? "Pair " + (1 + Math.floor((i - 12) / 2))
      : i < 20
        ? "Goalies"
        : "Scratches";
const ready = (t: Team) =>
  t.players.length >= starters &&
  t.players.slice(0, starters).every((p, i) => p.position === role(i));
const firstOpen = (team: Team) =>
  Array.from({ length: starters }, (_, i) => i).find(
    (i) =>
      team.players.filter((p) => p.position === role(i)).length <=
      Array.from({ length: i }, (_, j) => role(j)).filter((r) => r === role(i)).length,
  );
const freeNumber = (list: Player[]) =>
  Array.from({ length: 100 }, (_, i) => (i + 1) % 100).find(
    (n) => !list.some((p) => p.number === n),
  ) ?? 0;
const total = (p: Player) => coreSkills(p).reduce((n, s) => n + p[s], 0);
function readDraft(id: string): Draft | undefined {
  try {
    const d = JSON.parse(sessionStorage.getItem(draftKey(id)) ?? "null");
    if (
      d?.club &&
      Array.isArray(d.club.players) &&
      Array.isArray(d.customLooks) &&
      d.place &&
      Number.isInteger(d.place.step) &&
      (id === "new" || d.club.id === id)
    )
      return d;
  } catch {
    /* Keep the editor usable when session storage is disabled. */
  }
}
function clearDraft(id: string) {
  try {
    sessionStorage.removeItem(draftKey(id));
  } catch {
    /* storage disabled */
  }
}
function freshTeam(teams: Team[]) {
  const seed = requestID(),
    offset = parseInt(seed.slice(0, 4), 16);
  const t = makeTeam(seed, offset % 16);
  let name = t.name,
    n = 1;
  while (teams.some((x) => x.name.toLowerCase() === name.toLowerCase())) name = t.name + " " + ++n;
  return { ...t, name };
}
function blankTeam(teams: Team[]): Team {
  return { ...freshTeam(teams), name: "", city: "", abbr: "", players: [] };
}
function abbreviation(name: string) {
  const parts = name
    .normalize("NFD")
    .toUpperCase()
    .replace(/[^A-Z ]/g, "")
    .split(/ +/)
    .filter(Boolean);
  return (parts.length > 1 ? parts.map((s) => s[0]).join("") : parts.join("")).slice(0, 3);
}
function crestFor(name: string) {
  const groups = [
    /peak|mount|summit|ice|rock/i,
    /bolt|thunder|light|shock/i,
    /star|nova|comet|spark/i,
    /bird|hawk|wing|eagle|falcon|talon/i,
    /king|queen|regal|royal|lion|monarch/i,
    /wave|sea|tide|shark|orca|water|whale/i,
    /moon|night|eclipse|orbit/i,
    /pine|wood|forest|spruce/i,
  ];
  const match = groups.findIndex((re) => re.test(name));
  return crests[match < 0 ? 0 : match];
}
function promptBox(question: Confirm | null, setQuestion: (q: Confirm | null) => void) {
  if (!question) return null;
  return (
    <Dialog title={question.title} onClose={() => setQuestion(null)}>
      <p>{question.body}</p>
      <div className="row">
        <button onClick={() => setQuestion(null)}>Cancel</button>
        <button
          className="primary"
          onClick={() => {
            setQuestion(null);
            question.accept();
          }}
        >
          {question.action}
        </button>
      </div>
    </Dialog>
  );
}

export function Clubs(props: Props) {
  const { teams, busy, id, remove, go, save } = props;
  const [question, setQuestion] = React.useState<Confirm | null>(null);
  const [message, setMessage] = React.useState("");
  const previous = teams.find((t) => t.id === id);
  if (id === "new" || previous) return <Editor key={id} {...props} previous={previous} />;
  if (id)
    return (
      <div className="stack">
        <h1>Team not found</h1>
        <button onClick={() => go("/teams")}>Back to team list</button>
      </div>
    );
  return (
    <section className="club-page stack">
      <div className="club-rail">
        <div>
          <h1>Manage teams</h1>
          <p className="muted">Saved in this browser. Start with a roster or build your own.</p>
        </div>
        <button className="primary" onClick={() => go("/teams/new")}>
          <Plus size={18} />
          {readDraft("new") ? "Continue draft" : "Create new team"}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {!teams.length && (
        <div className="card">
          <h2>Your first club</h2>
          <p>
            Create two clubs for an exhibition. You can also generate a league and keep all its
            teams here.
          </p>
          <button onClick={() => go("/leagues/new")}>Start a league</button>
        </div>
      )}
      <div className="clubs-grid">
        {teams.map((t) => {
          const locked = busy.includes(t.id),
            draft = readDraft(t.id);
          const edit = () => go("/teams/" + t.id + "/edit");
          return (
            <article
              key={t.id}
              className="card club-tile"
              style={{ "--team": t.primary, "--trim": t.secondary } as React.CSSProperties}
            >
              <button className="club-identity" onClick={edit} aria-label={"Open " + t.name}>
                <Crest name={t.crest} primary={t.primary} secondary={t.secondary} size={68} />
                <span>
                  <small>{t.city || t.abbr}</small>
                  <strong>{t.name}</strong>
                </span>
                <ChevronRight size={18} />
              </button>
              <div className="club-rail">
                <span>
                  {t.players.length} players · {t.players.filter((p) => p.position === "G").length}{" "}
                  goalies
                </span>
                {locked ? (
                  <small>
                    <LockKeyhole size={13} /> In season
                  </small>
                ) : null}
              </div>
              <div className="row">
                <button onClick={edit}>
                  <Pencil size={15} />
                  {draft ? "Continue draft" : "Edit"}
                </button>
                <button onClick={() => go("/stats/" + t.id)}>Career stats</button>
                <button
                  className="danger"
                  aria-label={"Delete " + t.name}
                  disabled={locked}
                  onClick={() =>
                    setQuestion({
                      title: "Delete " + t.name + "?",
                      body: "This removes the club and its draft from this device. You cannot undo this.",
                      action: "Delete team",
                      accept: () => {
                        clearDraft(t.id);
                        remove(t.id);
                        setMessage(t.name + " deleted.");
                      },
                    })
                  }
                >
                  <Trash2 size={16} />
                </button>
              </div>
              {t.players.length < target && !locked && !draft && (
                <button
                  onClick={() => {
                    try {
                      save(lock(fill(t), t));
                      setMessage("Filled open spots for " + t.name + ".");
                    } catch (e) {
                      setMessage(String(e));
                    }
                  }}
                >
                  Fill to {target}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {promptBox(question, setQuestion)}
    </section>
  );
}
export default Clubs;

const Portrait = React.lazy(async () => ({ default: (await import("@blipit/scene3d")).Portrait }));
class PreviewBoundary extends React.Component<{
  children: React.ReactNode;
  fallback: React.ReactNode;
}> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
function Drawing({ t, p, away }: { t: Team; p: Player; away: boolean }) {
  const jersey = away ? t.away : t.home;
  return (
    <svg
      className="club-drawing"
      viewBox="0 0 220 230"
      role="img"
      aria-label={"Uniform preview for " + (p.name || t.name)}
    >
      <defs>
        <linearGradient id="fabric">
          <stop stopColor="#030b26" stopOpacity=".58" />
          <stop offset=".47" stopColor="white" stopOpacity=".12" />
          <stop offset="1" stopColor="#030b26" stopOpacity=".45" />
        </linearGradient>
      </defs>
      <path
        d="M85 33Q110 49 135 33L186 49L212 154L174 164L158 119L161 202Q110 211 59 202L62 119L46 164L8 154L34 49Z"
        stroke="#aecada"
        strokeWidth="2"
        fill={jersey}
      />
      <path d="M85 33Q110 84 135 33L145 36Q110 100 75 36Z" fill={t.secondary} />
      {t.stripes !== "Plain" && (
        <path
          d="M60 177H160M16 127L52 137M168 137L204 127"
          fill="none"
          strokeWidth="13"
          stroke={t.secondary}
        />
      )}
      {t.stripes === "Double" && (
        <path
          d="M60 163H160M19 114L56 124M164 124L201 114"
          fill="none"
          strokeWidth="6"
          stroke={t.primary}
        />
      )}
      <path
        d="M85 33Q110 49 135 33L186 49L212 154L174 164L158 119L161 202Q110 211 59 202L62 119L46 164L8 154L34 49Z"
        fill="url(#fabric)"
      />
      <g transform="translate(75 79)">
        <Crest name={t.crest} primary={t.primary} secondary={t.secondary} size={70} />
      </g>
      <text
        x="46"
        y="90"
        fill="white"
        stroke="black"
        strokeWidth=".8"
        fontSize="20"
        fontWeight="bold"
        textAnchor="middle"
      >
        {p.number}
      </text>
    </svg>
  );
}
function Preview({ t, player }: { t: Team; player?: Player }) {
  const [away, setAway] = React.useState(false),
    [zoom, setZoom] = React.useState(false),
    [turn, setTurn] = React.useState(0);
  const [failure, setFailure] = React.useState("");
  const fallback = React.useMemo(() => makePlayer(t.id, 0), [t.id]);
  const p = player ?? t.players[0] ?? fallback;
  const drawing = <Drawing t={t} p={p} away={away} />;
  return (
    <aside className="club-view">
      <div className="club-view-top">
        <div className="club-chips">
          {["Home", "Road"].map((s, i) => (
            <button key={s} aria-pressed={away === !!i} onClick={() => setAway(!!i)}>
              {s}
            </button>
          ))}
        </div>
        {!failure && (
          <button
            aria-label={zoom ? "Show full uniform" : "Zoom in on face"}
            onClick={() => setZoom(!zoom)}
          >
            {zoom ? <ZoomOut size={19} /> : <ZoomIn size={19} />}
          </button>
        )}
      </div>
      <div className="club-portrait">
        {failure ? (
          drawing
        ) : (
          <PreviewBoundary fallback={drawing}>
            <React.Suspense fallback={drawing}>
              <Portrait
                team={t}
                player={p}
                away={away}
                zoom={zoom}
                turn={turn}
                onError={setFailure}
              />
            </React.Suspense>
          </PreviewBoundary>
        )}
      </div>
      {!failure && (
        <>
          {[-1, 1].map((d) => (
            <button
              className={"turn-" + (d === 1 ? "right" : "left")}
              aria-label={"Turn " + (d === 1 ? "right" : "left")}
              key={d}
              onClick={() => setTurn((v) => v + (d * Math.PI) / 4)}
            >
              {d === 1 ? <RotateCw size={17} /> : <RotateCcw size={17} />}
            </button>
          ))}
        </>
      )}
      <div className="club-view-bottom">
        <strong>
          {player ? "#" + p.number + " " + p.name : (t.city + " " + t.name).trim() || "New team"}
        </strong>
        <span>{failure ? "Drawn uniform" : player ? positionName[p.position] : t.abbr}</span>
      </div>
    </aside>
  );
}
function Tabs({
  options,
  value,
  onPick,
  label,
}: {
  options: string[];
  value: number;
  onPick: (i: number) => void;
  label: string;
}) {
  return (
    <div className="club-tabs" role="group" aria-label={label}>
      {options.map((option, i) => (
        <button key={option} aria-pressed={value === i} onClick={() => onPick(i)}>
          {option}
        </button>
      ))}
    </div>
  );
}
function Swatches({
  label,
  value,
  change,
  list = colors,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  list?: string[];
}) {
  return (
    <div className="club-color">
      <label>
        {label}
        <input
          aria-label={label}
          type="color"
          value={value}
          onChange={(e) => change(e.target.value)}
        />
        <small>{value.toUpperCase()}</small>
      </label>
      <div>
        {list.map((color) => (
          <button
            key={color}
            aria-label={label + " " + color}
            aria-pressed={color === value}
            onClick={() => change(color)}
          >
            <span style={{ background: color }} />
          </button>
        ))}
      </div>
    </div>
  );
}
function luminance(hex: string) {
  return [0.2126, 0.7152, 0.0722].reduce((l, k, i) => {
    const x = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return l + k * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  }, 0);
}
type Edit = (patch: Partial<Team>, meta?: Partial<Draft>) => void;
function Look({ t, edit }: { t: Team; edit: Edit }) {
  const [page, setPage] = React.useState(0);
  const a = luminance(t.primary),
    b = luminance(t.secondary);
  return (
    <div className="club-fields stack">
      <Tabs options={lookTabs} value={page} onPick={setPage} label="Team appearance" />
      {page === 0 && (
        <>
          <Swatches
            label="Main color"
            value={t.primary}
            change={(primary) => edit({ primary, home: t.home === t.primary ? primary : t.home })}
          />
          <Swatches
            label="Accent color"
            value={t.secondary}
            change={(secondary) => edit({ secondary })}
          />
          {(Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 2 && (
            <p className="club-warn" role="status">
              These colors are hard to tell apart. Choose a lighter accent for dark jerseys or a
              darker one for light jerseys.
            </p>
          )}
          <button
            onClick={() => edit({ primary: colors[1], secondary: colors[9], home: colors[1] })}
          >
            Reset colors
          </button>
        </>
      )}
      {page === 1 && (
        <>
          <Swatches label="Home uniform" value={t.home} change={(home) => edit({ home })} />
          <Swatches label="Road uniform" value={t.away} change={(away) => edit({ away })} />
          <label>
            Stripes
            <select
              value={t.stripes}
              onChange={(e) => edit({ stripes: e.target.value as Team["stripes"] })}
            >
              {["Double", "Single", "Plain"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button onClick={() => edit({ home: t.primary, away: "#f4f8fb", stripes: "Double" })}>
            Use automatic jersey
          </button>
        </>
      )}
      {page === 2 && (
        <>
          <div className="crest-picks">
            {crests.map((name) => (
              <button
                key={name}
                aria-pressed={t.crest === name}
                onClick={() => edit({ crest: name }, { manualCrest: true })}
              >
                <Crest name={name} primary={t.primary} secondary={t.secondary} size={50} />
                {name}
              </button>
            ))}
          </div>
          <button onClick={() => edit({ crest: crestFor(t.name) }, { manualCrest: false })}>
            Use the crest from the name
          </button>
        </>
      )}
    </div>
  );
}
function Slider({
  title,
  value,
  min = 1,
  max = cap,
  change,
  locked = false,
  format,
}: {
  title: string;
  value: number;
  min?: number;
  max?: number;
  change: (n: number) => void;
  locked?: boolean;
  format?: string;
}) {
  return (
    <div className="club-slider">
      <label>
        <span>{title}</span>
        <input
          aria-label={title}
          type="range"
          min={min}
          max={max}
          value={value}
          disabled={locked}
          onChange={(e) => change(e.target.valueAsNumber)}
        />
      </label>
      <div>
        {locked ? (
          <LockKeyhole size={15} aria-label="Locked" />
        ) : (
          <button
            aria-label={"Decrease " + title}
            disabled={value <= min}
            onClick={() => change(value - 1)}
          >
            −
          </button>
        )}
        <output>{format ?? value}</output>
        {!locked && (
          <button
            aria-label={"Increase " + title}
            disabled={value >= max}
            onClick={() => change(value + 1)}
          >
            +
          </button>
        )}
      </div>
    </div>
  );
}
type Ask = (q: Confirm) => void;
function PlayerForm({
  t,
  index,
  edit,
  remove,
  ask,
  look,
  page,
  setPage,
}: {
  t: Team;
  index: number;
  edit: Edit;
  remove: () => void;
  ask: Ask;
  look: (pid: string) => void;
  page: number;
  setPage: (page: number) => void;
}) {
  const p = t.players[index];
  const core = coreSkills(p);
  const spent = total(p);
  const update = (patch: Partial<Player>, appearance = false) => {
    const players = t.players.slice();
    players[index] = { ...p, ...patch };
    edit({ players }, appearance ? { customLooks: [p.id] } : {});
  };
  const pos = (position: Position) => {
    if (position === p.position) return;
    const i = t.players.findIndex((q, i) => q.position === position && i < starters);
    if (i < 0 || !ready(t) || index >= starters) {
      update({ position });
      return;
    }
    const other = t.players[i];
    if (position === "G" || p.position === "G") {
      update({ position });
      return;
    }
    ask({
      title: "Trade positions?",
      body:
        p.name +
        " will move to " +
        slot(i) +
        " and " +
        other.name +
        " will take the open " +
        positionName[p.position].toLowerCase() +
        " spot on " +
        slot(index) +
        ".",
      action: "Trade positions",
      accept: () => {
        const players = t.players.slice();
        players[index] = { ...other, position: p.position };
        players[i] = { ...p, position };
        edit({ players });
      },
    });
  };
  const swapEligible = (q: Player, i: number) =>
    i !== index &&
    (q.position === "G") === (p.position === "G") &&
    (index >= 20 || i >= 20 || (q.position === "D") === (p.position === "D"));
  return (
    <div className="club-fields stack">
      <Tabs options={playerTabs} value={page} onPick={setPage} label="Player details" />
      {page === 0 && (
        <>
          <div className="club-name-number">
            <label>
              Player name
              <input
                id="club-player-name"
                maxLength={42}
                value={p.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label>
              Number
              <input
                id="club-player-number"
                type="number"
                min="0"
                max="99"
                value={p.number < 0 ? "" : p.number}
                onChange={(e) =>
                  update({
                    number:
                      e.target.value === ""
                        ? -1
                        : Math.max(0, Math.min(99, Math.round(e.target.valueAsNumber))),
                  })
                }
                onBlur={() => p.number < 0 && update({ number: freeNumber(t.players) })}
              />
            </label>
          </div>
          {t.players.some((q, i) => i !== index && q.number === p.number) && (
            <p role="alert" className="club-warn">
              Another player wears #{p.number}.{" "}
              <button onClick={() => update({ number: freeNumber(t.players) })}>
                Assign free number
              </button>
            </p>
          )}
          <div className="club-two">
            <label>
              Position
              <select value={p.position} onChange={(e) => pos(e.target.value as Position)}>
                {positions.map((r) => (
                  <option
                    value={r}
                    key={r}
                    disabled={p.locked && (r === "G") !== (p.position === "G")}
                  >
                    {positionName[r]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {p.position === "G" ? "Catches" : "Shoots"}
              <select
                value={p.hand}
                onChange={(e) => update({ hand: e.target.value as Player["hand"] })}
              >
                <option value="L">Left</option>
                <option value="R">Right</option>
              </select>
            </label>
          </div>
          {ready(t) && (
            <label>
              Trade lineup places
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value !== "") edit(swap(t, index, Number(e.target.value)));
                }}
              >
                <option value="">Choose teammate</option>
                {t.players.map(
                  (q, i) =>
                    swapEligible(q, i) && (
                      <option key={q.id} value={i}>
                        {slot(i)} · {q.position} · #{q.number} {q.name}
                      </option>
                    ),
                )}
              </select>
            </label>
          )}
          {p.locked && (
            <small className="muted">
              Saved goalies and skaters keep their role and main ratings.
            </small>
          )}
          <button className="danger" onClick={remove}>
            <Trash2 size={16} /> Remove player
          </button>
        </>
      )}
      {page === 1 && (
        <>
          <div role="group" aria-label="Face" className="club-face-picks">
            {Array.from({ length: 8 }, (_, face) => (
              <button
                key={face}
                aria-label={"Face " + (face + 1)}
                aria-pressed={p.face === face}
                onClick={() => update({ face }, true)}
              >
                {face + 1}
              </button>
            ))}
          </div>
          <Swatches
            label="Skin tone"
            list={skin}
            value={p.skin}
            change={(skin) => update({ skin }, true)}
          />
          <Swatches
            label="Hair"
            list={hair}
            value={p.hair}
            change={(hair) => update({ hair }, true)}
          />
          <button onClick={() => look(p.id)}>
            <Dices size={15} /> New look
          </button>
        </>
      )}
      {page === 2 && (
        <>
          <Slider
            title="Height"
            min={65}
            max={82}
            value={p.height}
            change={(height) => update({ height }, true)}
            format={Math.floor(p.height / 12) + "′" + (p.height % 12) + "″"}
          />
          <Slider
            title="Build"
            min={1}
            max={5}
            value={p.build}
            change={(build) => update({ build }, true)}
          />
          <small className="muted">
            Estimated weight ·{" "}
            {Math.round((p.height * 0.0254) ** 2 * (21 + 1.55 * p.build) * 2.205)} lb
          </small>
        </>
      )}
      {page === 3 && (
        <>
          <label className="club-toggle">
            <input
              type="checkbox"
              checked={p.visor}
              onChange={(e) => update({ visor: e.target.checked }, true)}
            />{" "}
            Helmet visor
          </label>
          <Swatches label="Stick tape" value={p.tape} change={(tape) => update({ tape }, true)} />
        </>
      )}
      {page === 4 && (
        <>
          <div aria-live="polite" className={"club-cost" + (spent > budget ? " over" : "")}>
            <div className="club-rail">
              <strong>{p.position === "G" ? "Goalie" : "Skater"} ratings</strong>
              <span>
                {spent} / {budget} points
              </span>
            </div>
            <progress value={spent} max={budget} />
            <small>
              {spent > budget
                ? "Reduce the main ratings by " + (spent - budget) + " to save."
                : p.locked
                  ? "Main ratings locked after saving."
                  : "Spend up to " + budget + " points. Maximum " + cap + " per rating."}
            </small>
          </div>
          {core.map((s) => (
            <Slider
              key={s}
              title={s}
              locked={p.locked}
              value={p[s]}
              change={(n) => update({ [s]: n })}
            />
          ))}
          <h3>Supporting skills</h3>
          {skills
            .filter(
              (s) =>
                !core.includes(s) &&
                (s !== "reflexes" || p.position === "G") &&
                (s !== "shot" || p.position !== "G"),
            )
            .map((s) => (
              <Slider key={s} title={s} value={p[s]} change={(n) => update({ [s]: n })} />
            ))}
          <h3>Tendencies</h3>
          {(["aggression", "creativity"] as const).map((s) => (
            <Slider key={s} max={100} title={s} value={p[s]} change={(n) => update({ [s]: n })} />
          ))}
        </>
      )}
    </div>
  );
}

function UnitsPanel({ t, edit }: { t: Team; edit: Edit }) {
  if (!ready(t))
    return (
      <p role="status" className="club-warn">
        Dress four forward lines, three defense pairs and two goalies before assigning units. Try
        Auto-arrange or fill open spots.
      </p>
    );
  function assign(key: keyof Units, i: number, next: number) {
    const unit = [...t.units[key]],
      other = unit.indexOf(next);
    if (other >= 0) unit[other] = unit[i];
    unit[i] = next;
    edit({ units: { ...t.units, [key]: unit } });
  }
  return (
    <div className="stack">
      <div className="club-rail">
        <div>
          <h3>Starting goalie</h3>
          <small className="muted">The other goalie is the backup.</small>
        </div>
        <select
          aria-label="Starting goalie"
          value={t.starter}
          onChange={(e) => edit({ starter: Number(e.target.value) })}
        >
          {[18, 19].map((i) => (
            <option key={i} value={i}>
              #{t.players[i].number} {t.players[i].name}
            </option>
          ))}
        </select>
      </div>
      <p className="muted">
        Assignments follow lineup slots. Choosing a skater already in this unit swaps the two
        places.
      </p>
      <div className="club-units">
        {(Object.keys(unitName) as (keyof Units)[]).map((k) => (
          <section className="card" key={k}>
            <h3>{unitName[k]}</h3>
            {t.units[k].map((index, i) => (
              <label className="club-unit" key={i}>
                <span>{i + 1}</span>
                <select
                  value={index}
                  aria-label={unitName[k] + " " + (i + 1)}
                  onChange={(e) => assign(k, i, Number(e.target.value))}
                >
                  {t.players.slice(0, 18).map((p, j) => (
                    <option value={j} key={p.id}>
                      {p.position} · #{p.number} {p.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </section>
        ))}
      </div>
      <button onClick={() => edit({ units: defaultUnits(), starter: 18 })}>
        Reset assignments
      </button>
    </div>
  );
}

function Roster({
  t,
  edit,
  open,
  add,
  fillTeam,
  look,
  units,
  setUnits,
  ask,
}: {
  t: Team;
  edit: Edit;
  open: (i: number) => void;
  add: () => void;
  fillTeam: () => void;
  look: () => void;
  units: boolean;
  setUnits: (flag: boolean) => void;
  ask: Ask;
}) {
  const [held, hold] = React.useState<number | null>(null);
  const [movingSlot, setMovingSlot] = React.useState<number | null>(null);
  const [note, say] = React.useState("");
  const [over, setOver] = React.useState(-1);
  const isReady = ready(t);
  const items = React.useRef<(HTMLButtonElement | null)[]>([]);
  const drag = React.useRef<{ pointer: number; x: number; y: number; moving: boolean } | null>(
    null,
  );
  const ignoreClick = React.useRef(false);
  const hit = (e: React.PointerEvent) => {
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-line-slot]");
    return Number(target?.getAttribute("data-line-slot") ?? -1);
  };
  const cancelDrag = () => {
    drag.current = null;
    setMovingSlot(null);
    hold(null);
    setOver(-1);
  };
  function trade(from: number, to: number) {
    try {
      edit(swap(t, from, to));
      say(t.players[from].name + " traded places with " + t.players[to].name + ".");
    } catch (e) {
      say(e instanceof Error ? e.message : "Invalid swap.");
    }
    hold(null);
    setOver(-1);
    requestAnimationFrame(() => items.current[to]?.focus());
  }
  const pick = (i: number) => {
    if (held === null) {
      hold(i);
      say("");
    } else if (held === i) hold(null);
    else trade(held, i);
  };
  const navigate = (e: React.KeyboardEvent, i: number) => {
    const dir = (
      { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>
    )[e.key];
    if (e.key === "Escape") cancelDrag();
    if (dir) {
      e.preventDefault();
      items.current[i + dir]?.focus();
    }
  };
  const grouped = t.players.reduce<Record<string, number[]>>((groups, p, i) => {
    const group = isReady
      ? slot(i)
      : p.position === "G"
        ? "Goalies"
        : p.position === "D"
          ? "Defense"
          : "Forwards";
    (groups[group] ??= []).push(i);
    return groups;
  }, {});
  return (
    <div className="stack">
      <div className="club-rail">
        <Tabs
          label="Roster"
          options={["Lineup", "Special units"]}
          value={units ? 1 : 0}
          onPick={(i) => setUnits(i === 1)}
        />
        <span>
          {isReady
            ? "20 dressed · " + (t.players.length - 20) + " scratched"
            : t.players.length + " players · " + Math.max(0, target - t.players.length) + " open"}
        </span>
      </div>
      {units ? (
        <UnitsPanel t={t} edit={edit} />
      ) : (
        <>
          <div className="row">
            <button onClick={add} disabled={t.players.length >= rosterLimit}>
              <Plus size={16} /> Add player
            </button>
            {!isReady || t.players.length < target ? (
              <button className="primary" onClick={fillTeam}>
                <Sparkles size={16} /> Fill them for me
              </button>
            ) : null}
            {t.players.length > 0 && (
              <>
                <button
                  onClick={() => {
                    hold(null);
                    const next = arrange(t);
                    edit(next);
                    say(
                      ready(next)
                        ? "Lines arranged."
                        : "Open positions remain. Check player positions or fill missing spots.",
                    );
                  }}
                >
                  Auto-arrange
                </button>
                <button
                  onClick={() =>
                    ask({
                      title: "New looks?",
                      body: "Refresh generated faces, hair and body types. Hand-edited and saved players keep their appearance.",
                      action: "New looks",
                      accept: look,
                    })
                  }
                >
                  New looks
                </button>
              </>
            )}
          </div>
          <div className={"club-hint" + (held !== null ? " active" : "")} role="status">
            {held !== null ? (
              <>
                <ArrowLeftRight size={17} /> Swap {t.players[held]?.name} with another player.{" "}
                <button onClick={() => hold(null)}>Cancel swap</button>
              </>
            ) : (
              note ||
              (isReady
                ? "Drag or tap two grips to swap. With a keyboard, press Space, use the arrows, then Space."
                : "Add a player to the first open position or fill only the missing spots.")
            )}
          </div>
          <div className="club-lines">
            {Object.entries(grouped).map(([title, entries]) => (
              <section key={title} className="club-group">
                <h3>{title}</h3>
                {entries.map((i) => {
                  const p = t.players[i];
                  return (
                    <div
                      key={p.id}
                      className={
                        "club-person" +
                        (held === i || movingSlot === i ? " held" : "") +
                        (over === i ? " over" : "")
                      }
                      data-line-slot={i}
                    >
                      <button
                        className="club-grip"
                        ref={(el) => {
                          items.current[i] = el;
                        }}
                        aria-label={"Swap " + p.name}
                        aria-pressed={held === i}
                        disabled={!isReady}
                        onPointerDown={(e) => {
                          if (!isReady || !e.isPrimary || e.button !== 0) return;
                          ignoreClick.current = false;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          drag.current = {
                            pointer: e.pointerId,
                            x: e.clientX,
                            y: e.clientY,
                            moving: false,
                          };
                        }}
                        onPointerMove={(e) => {
                          const start = drag.current;
                          if (!start || start.pointer !== e.pointerId) return;
                          if (!start.moving) {
                            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
                            start.moving = true;
                            ignoreClick.current = true;
                            // Keep the tap instructions at their current height so the drop target stays put.
                            setMovingSlot(i);
                          }
                          if (e.clientY < 80) window.scrollBy(0, -16);
                          else if (e.clientY > innerHeight - 72) window.scrollBy(0, 16);
                          setOver(hit(e));
                        }}
                        onPointerUp={(e) => {
                          const start = drag.current;
                          if (!start || start.pointer !== e.pointerId) return;
                          drag.current = null;
                          setMovingSlot(null);
                          if (!start.moving) return;
                          const to = hit(e);
                          if (to >= 0 && to !== i) trade(i, to);
                          else cancelDrag();
                        }}
                        onLostPointerCapture={() => {
                          if (drag.current) cancelDrag();
                        }}
                        onKeyDown={(e) => navigate(e, i)}
                        onClick={(e) => {
                          if (!e.detail || !ignoreClick.current) pick(i);
                          ignoreClick.current = false;
                        }}
                      >
                        <GripVertical size={18} />
                      </button>
                      <button
                        className="club-open"
                        data-person={p.id}
                        onClick={() => (held !== null ? pick(i) : open(i))}
                      >
                        <b>{p.position}</b>
                        <span>
                          <strong>{p.name || "Unnamed player"}</strong>
                          <small>
                            {i === t.starter && isReady
                              ? "Starter · "
                              : i >= 18 && i < 20 && isReady
                                ? "Backup · "
                                : ""}
                            {p.hand} ·{" "}
                            {p.position === "G"
                              ? "REF " + p.reflexes
                              : "SKT " + p.skating + " · SHT " + p.shot}{" "}
                            · PAS {p.passing}
                          </small>
                        </span>
                        <span className="club-num">#{p.number}</span>
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Editor({ teams, busy, id, save, go, previous }: Props & { previous?: Team }) {
  const locked = busy.includes(id);
  const [cached] = React.useState(() => readDraft(id));
  const [base] = React.useState<Draft>(() => ({
    club: previous ?? blankTeam(teams),
    place: { step: 0 },
    manualCode: !!previous,
    manualCrest: !!previous,
    customLooks: [],
  }));
  const [draft, setDraft] = React.useState<Draft>(() =>
    cached && cached.club.revision === base.club.revision && !locked ? cached : base,
  );
  const [place, setPlace] = React.useState<Place>(locked ? { step: 1 } : draft.place);
  const [question, setQuestion] = React.useState<Confirm | null>(null);
  const [notice, setNotice] = React.useState(
    cached && draft === base
      ? "This draft belongs to an earlier roster. Your latest saved team is shown."
      : "",
  );
  const [playerTab, setPlayerTab] = React.useState(0),
    [units, setUnits] = React.useState(false);
  const [submitted, submit] = React.useState(false);
  const [past, setPast] = React.useState<Draft[]>([]),
    [future, setFuture] = React.useState<Draft[]>([]);
  const t = draft.club,
    index = t.players.findIndex((p) => p.id === place.player),
    p = t.players[index];
  const canSave = !!previous || place.step === 2 || ready(t);
  const dirty = draft.club !== base.club;
  const errors = validate(t, teams);
  const issueRef = React.useRef<HTMLDivElement>(null);
  const editorTitle = React.useRef<HTMLHeadingElement>(null);
  const focus = (selector?: string) =>
    requestAnimationFrame(() => {
      const element = selector
        ? document.querySelector<HTMLElement>(selector)
        : editorTitle.current;
      element?.focus();
      if (!selector) editorTitle.current?.scrollIntoView({ block: "start" });
    });
  React.useEffect(() => {
    if (!dirty) {
      if (!cached || draft !== base) clearDraft(id);
      return;
    }
    try {
      sessionStorage.setItem(draftKey(id), JSON.stringify({ ...draft, place }));
    } catch {
      setNotice("This tab cannot store drafts. Save your changes before leaving.");
    }
  }, [draft, dirty, place, id, base, cached]);
  React.useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (e.state?.clubRoute === id && !locked) {
        setPlace(e.state.clubPlace);
        setPlayerTab(0);
        focus();
      }
    };
    history.replaceState({ ...history.state, clubRoute: id, clubPlace: place }, "");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [id, locked]);
  const move = (next: Place, replace = false, selector?: string) => {
    if (locked && next.step !== 1) return;
    if (!replace && next.step === place.step && next.player === place.player) return;
    const state = { ...history.state, clubRoute: id, clubPlace: next };
    if (replace) history.replaceState(state, "");
    else history.pushState(state, "");
    setPlace(next);
    setNotice("");
    if (!next.player) setPlayerTab(0);
    focus(selector);
  };
  const jump = (step: number) => move({ step }, step < place.step);
  const edit: Edit = (patch, meta = {}) => {
    setNotice("");
    setPast([...past.slice(-49), draft]);
    setFuture([]);
    setDraft({
      ...draft,
      ...meta,
      customLooks: [...new Set([...draft.customLooks, ...(meta.customLooks ?? [])])],
      club: { ...t, ...patch },
    });
  };
  const travel = (undo: boolean) => {
    const stack = undo ? past : future,
      change = stack.at(-1);
    if (!change) return;
    if (undo) {
      setPast(stack.slice(0, -1));
      setFuture([...future, draft]);
    } else {
      setFuture(stack.slice(0, -1));
      setPast([...past, draft]);
    }
    setDraft(change);
    if (place.player && !change.club.players.some((q) => q.id === place.player))
      move({ step: 2 }, true);
  };
  const exit = () => {
    clearDraft(id);
    go("/teams");
  };
  const cancel = () =>
    dirty
      ? setQuestion({
          title: "Discard your changes?",
          body: "The saved roster stays as it was. This draft will be removed from this tab.",
          action: "Discard changes",
          accept: exit,
        })
      : go("/teams");
  const saveTeam = () => {
    if (errors.length) {
      submit(true);
      requestAnimationFrame(() => issueRef.current?.focus());
      return;
    }
    try {
      const team = {
        ...t,
        name: t.name.trim(),
        city: t.city.trim(),
        players: t.players.map((q) => ({ ...q, name: q.name.trim() })),
      };
      save(lock(team, previous));
      exit();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not save this team.");
    }
  };
  const fillTeam = () => {
    const next = fill(t);
    if (next.players.length > rosterLimit) {
      setNotice(
        "Filling this roster would exceed 30 players. Change positions or remove a scratch first.",
      );
      return;
    }
    edit(next);
  };
  const generate = () => {
    const generated = freshTeam(teams);
    const name = t.name.trim() ? t.name : generated.name;
    const next = {
      ...t,
      name,
      abbr: t.abbr || abbreviation(name) || generated.abbr,
      city: t.city || generated.city,
      crest: draft.manualCrest || t.name ? t.crest : generated.crest,
    };
    const full = fill(next);
    if (full.players.length > rosterLimit) {
      setNotice(
        "Filling this roster would exceed 30 players. Change positions or remove a scratch first.",
      );
      return;
    }
    edit(full);
  };
  function refresh(pid?: string) {
    const seed = requestID();
    const players = t.players.map((q, i) => {
      if (pid ? q.id !== pid : q.locked || draft.customLooks.includes(q.id)) return q;
      const { face, skin, hair, height, build } = makePlayer(seed, i);
      return { ...q, face, skin, hair, height, build };
    });
    edit({ players }, pid ? { customLooks: [pid] } : {});
  }
  const open = (i: number) => {
    if (t.players[i]) move({ step: 2, player: t.players[i].id }, !!p);
  };
  const add = () => {
    const q = { ...makePlayer(requestID(), firstOpen(t) ?? 20), number: freeNumber(t.players) };
    edit({ ...arrange({ ...t, players: [...t.players, q] }) });
    setPlayerTab(0);
    move({ step: 2, player: q.id }, false, "#club-player-name");
  };
  const done = () => move({ step: 2 }, true, 'button[data-person="' + p.id + '"]');
  const remove = () =>
    setQuestion({
      title: "Remove " + (p.name || "player") + "?",
      body: "You can undo this until you save the team. Fill any empty lineup spots before saving.",
      action: "Remove player",
      accept: () => {
        edit(arrange({ ...t, players: t.players.filter((q) => q.id !== p.id) }));
        move({ step: 2 }, true);
      },
    });
  const solve = (error: string) => {
    if (error.includes("team name") || error.includes("abbreviation")) {
      move({ step: 0 }, true, error.includes("team name") ? "#club-name" : "#club-abbr");
      return;
    }
    const i = t.players.findIndex((q, n) =>
      error.includes("rating")
        ? total(q) > budget || skills.some((k) => q[k] > cap || q[k] < 1)
        : error.includes("number")
          ? error.includes("unique")
            ? t.players.some((other, j) => n !== j && q.number === other.number)
            : !q.name.trim() || q.number < 0 || q.number > 99
          : false,
    );
    if (i >= 0) {
      setPlayerTab(error.includes("rating") ? 4 : 0);
      move(
        { step: 2, player: t.players[i].id },
        true,
        error.includes("rating")
          ? undefined
          : t.players[i].name.trim()
            ? "#club-player-number"
            : "#club-player-name",
      );
    } else {
      setUnits(error.includes("goalie.") || error.includes("distinct"));
      move({ step: 2 }, true);
    }
  };
  return (
    <section className="club-page stack">
      <div className="club-rail">
        <div>
          <h1 ref={editorTitle} tabIndex={-1}>
            {p ? p.name || "Unnamed player" : t.name || "New team"}
          </h1>
          <small className="muted">
            {p
              ? positionName[p.position] +
                " · #" +
                p.number +
                " · " +
                (index + 1) +
                " of " +
                t.players.length
              : previous
                ? "Edit team"
                : "New team"}
          </small>
        </div>
        <div className="row">
          <button aria-label="Undo" disabled={!past.length} onClick={() => travel(true)}>
            <Undo2 size={18} />
          </button>
          <button aria-label="Redo" disabled={!future.length} onClick={() => travel(false)}>
            <Redo2 size={18} />
          </button>
        </div>
      </div>
      {locked ? (
        <div className="club-hint">
          <LockKeyhole size={16} /> In season. You can update colors, crest and uniforms. Names and
          players unlock when the season ends.
        </div>
      ) : (
        !p && <Steps current={place.step} onSelect={jump} steps={stepNames} />
      )}
      {notice && (
        <p role="alert" className="club-warn">
          {notice}
        </p>
      )}
      {submitted && !!errors.length && (
        <div ref={issueRef} className="club-errors" tabIndex={-1} role="alert">
          <strong>Before you save</strong>
          {errors.map((e) => (
            <button key={e} onClick={() => solve(e)}>
              {e}
            </button>
          ))}
        </div>
      )}
      {p ? (
        <div className="club-workspace player-edit">
          <aside className="club-shortlist" aria-label="Team roster">
            {t.players.map((q, i) => (
              <button key={q.id} aria-current={i === index} onClick={() => open(i)}>
                <b>{q.position}</b>
                <span>{q.name}</span>
                <small>#{q.number}</small>
              </button>
            ))}
          </aside>
          <Preview t={t} player={p} />
          <PlayerForm
            t={t}
            index={index}
            edit={edit}
            ask={setQuestion}
            remove={remove}
            look={refresh}
            page={playerTab}
            setPage={setPlayerTab}
          />
        </div>
      ) : place.step === 2 ? (
        <Roster
          t={t}
          edit={edit}
          open={open}
          add={add}
          fillTeam={fillTeam}
          look={() => refresh()}
          units={units}
          setUnits={setUnits}
          ask={setQuestion}
        />
      ) : (
        <div className="club-workspace">
          <Preview t={t} />
          {place.step === 0 ? (
            <div className="club-fields stack">
              <label>
                Team name
                <input
                  id="club-name"
                  autoComplete="off"
                  required
                  placeholder="e.g. Comets"
                  value={t.name}
                  maxLength={32}
                  onChange={(e) => {
                    const name = e.target.value;
                    edit({
                      name,
                      abbr: draft.manualCode ? t.abbr : abbreviation(name),
                      crest: draft.manualCrest ? t.crest : crestFor(name),
                    });
                  }}
                />
              </label>
              <div className="club-name-number">
                <label>
                  City (optional)
                  <input
                    value={t.city}
                    placeholder="e.g. Crestwood"
                    maxLength={32}
                    onChange={(e) => edit({ city: e.target.value })}
                  />
                </label>
                <label>
                  Short name
                  <input
                    id="club-abbr"
                    required
                    minLength={2}
                    maxLength={3}
                    value={t.abbr}
                    placeholder="COM"
                    onChange={(e) =>
                      edit(
                        { abbr: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") },
                        { manualCode: true },
                      )
                    }
                  />
                </label>
              </div>
              <small className="muted">
                The scoreboard uses two or three letters. Use a unique team name without the city.
              </small>
              {!previous && (!ready(t) || !t.name) && (
                <div className="club-quick">
                  <button onClick={generate}>
                    <Dices size={18} /> Make the whole team for me
                  </button>
                  <p>
                    Keep what you typed and fill open spots with fictional players. You can edit
                    them before saving.
                  </p>
                </div>
              )}
              {!!t.players.length && (
                <button onClick={() => jump(2)}>
                  <Shield size={16} /> Review {t.players.length} players <ChevronRight size={15} />
                </button>
              )}
            </div>
          ) : (
            <Look t={t} edit={edit} />
          )}
        </div>
      )}
      <div className="club-actions">
        {p ? (
          <>
            <button onClick={done}>
              <Check size={16} /> Done
            </button>
            <button disabled={index === 0} onClick={() => open(index - 1)}>
              <ArrowLeft size={16} /> Previous
            </button>
            <button
              className="primary"
              disabled={index + 1 === t.players.length}
              onClick={() => open(index + 1)}
            >
              Next <ArrowRight size={16} />
            </button>
          </>
        ) : (
          <>
            <button onClick={cancel}>Cancel</button>
            {!locked && place.step > 0 && (
              <button onClick={() => jump(place.step - 1)}>Back</button>
            )}
            {!locked && place.step < 2 && (
              <button className={canSave ? "" : "primary"} onClick={() => jump(place.step + 1)}>
                Next <ArrowRight size={16} />
              </button>
            )}
            {canSave && (
              <button className="primary" onClick={saveTeam}>
                Save team
              </button>
            )}
          </>
        )}
      </div>
      {promptBox(question, setQuestion)}
    </section>
  );
}
