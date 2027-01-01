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
  Shield,
  Sparkles,
  Trash2,
  Undo2,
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
import {
  ChoiceRow,
  ConfirmWindow,
  Icon,
  LookControls,
  RangeRow,
  tabId,
  useLookControls,
  useTabs,
  TeamEditorStyles as Form,
  TeamsStyles as Teams,
  WizardStyles as Wizard,
} from "@gumlark/blipit-components/game";
import { Crest } from "@blipit/sports-core/ui";
import { LibraryConflict } from "./synchronizedLibrary";
import { scopedKey } from "./librarySelection";
import { Drawing, JerseyChoices } from "./editor/Jersey";
import { BatchLooks, Faces, Gear, PartTools, Swatches } from "./editor/LookTools";
import {
  copyPart,
  differs,
  hair,
  palette as colors,
  parts,
  remix,
  skin,
  token,
  type Focus,
  type Part,
  type Change,
} from "./editor/appearance";
import { editablePlayer } from "./editor/playerFile";
import { ExportPlayer, ImportPlayer } from "./editor/PlayerFiles";
import "./clubs.css";

interface Props {
  teams: Team[];
  busy: string[];
  id: string;
  save: (team: Team) => Promise<void>;
  remove: (id: string) => Promise<void>;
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
// Like Legends' editorHistory, keep the description with both sides of an
// edit. Only Draft goes into session storage, never the undo stack.
type HistoryEntry = { draft: Draft; what: string; player?: string };
type Confirm = { title: string; body: string; action: string; accept: () => void };
const draftKey = (id: string) => scopedKey("blipit-ice:draft:v1:" + id);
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
const lookTabs = ["Colors", "Jersey", "Logo"];
const stepNames = ["Name", "Look", "Players"];
const identityField = (error: string) =>
  error.includes("team name")
    ? "club-name"
    : error.includes("abbreviation")
      ? "club-abbr"
      : undefined;

// Core Steps accepts plain text labels and always represents a sequence.
// Use the same Progress list for Legends' StepNav, including saved-team pages.
function TeamParts({
  guide,
  current,
  problems,
  jump,
}: {
  guide: boolean;
  current: number;
  problems: (string | undefined)[];
  jump: (step: number) => void;
}) {
  return (
    <nav aria-label={guide ? "Steps" : "Parts of the team"}>
      <Wizard.Progress className="club-parts">
        {stepNames.map((label, i) => {
          const problem = i === current ? undefined : problems[i];
          return (
            <li key={label} data-done={guide && i < current && !problem ? true : undefined}>
              <button
                type="button"
                aria-current={i === current ? (guide ? "step" : "page") : undefined}
                aria-description={problem}
                title={problem}
                onClick={() => jump(i)}
              >
                {guide && <span aria-hidden="true">{i + 1}. </span>}
                {label}
                {problem && <Icon name="warning" />}
              </button>
            </li>
          );
        })}
      </Wizard.Progress>
    </nav>
  );
}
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
// A draft can still have an empty name, an incomplete lineup or over-budget
// ratings. Check the shape independently of the rules for saving a finished club.
function editable(t: Team) {
  const text = (v: unknown) => typeof v === "string";
  const color = (v: unknown) => typeof v === "string" && /^#[\da-f]{6}$/i.test(v);
  const inRange = (n: number, min: number, max: number) =>
    Number.isInteger(n) && n >= min && n <= max;
  const units = defaultUnits();
  return (
    t &&
    [t.id, t.name, t.city, t.abbr, t.revision].every(text) &&
    (t.playerSerial === undefined ||
      (Number.isSafeInteger(t.playerSerial) && t.playerSerial >= 0)) &&
    t.id.length > 0 &&
    [t.home, t.away, t.primary, t.secondary].every(color) &&
    crests.includes(t.crest) &&
    ["Double", "Single", "Plain"].includes(t.stripes) &&
    ["Crest", "City", "Name", "Number"].includes(t.front ?? "Crest") &&
    ["Bands", "Shoulders", "Plain"].includes(t.sleeves ?? "Bands") &&
    t.units &&
    Object.keys(t.units).length === 4 &&
    (Object.keys(units) as (keyof Units)[]).every((k) => {
      const list = t.units[k];
      return (
        Array.isArray(list) &&
        list.length === units[k].length &&
        list.every((i) => inRange(i, 0, 17))
      );
    }) &&
    Array.isArray(t.players) &&
    t.players.length <= rosterLimit &&
    t.players.every(editablePlayer)
  );
}
function readDraft(id: string): Draft | undefined {
  try {
    const d = JSON.parse(sessionStorage.getItem(draftKey(id)) ?? "null");
    if (
      editable(d?.club) &&
      Array.isArray(d.customLooks) &&
      d.customLooks.every((v: unknown) => typeof v === "string") &&
      d.place &&
      [0, 1, 2].includes(d.place.step) &&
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
    <ConfirmWindow
      title={question.title}
      onClose={() => setQuestion(null)}
      goAhead={question.action}
      isSafe={question.action === "Trade positions"}
      onGoAhead={() => {
        setQuestion(null);
        question.accept();
      }}
    >
      <p>{question.body}</p>
    </ConfirmWindow>
  );
}

// Keep drafts and the current route intact until the browser has committed the write.
type TeamAction = "save" | "delete";
function useTeamSave() {
  const [action, setAction] = React.useState<TeamAction | null>(null);
  const saving = action !== null;
  const [failure, reportFailure] = React.useReducer((n: number) => n + 1, 0);
  const announced = React.useRef(0);
  const pending = React.useRef(false);
  const page = React.useRef<HTMLElement>(null);
  // Wait for the commit that mounts the alert and removes inert. An animation
  // frame can run before either change, particularly on a busy device.
  React.useLayoutEffect(() => {
    if (saving || failure === announced.current) return;
    const alert = page.current?.querySelector<HTMLElement>("[data-save-error]");
    if (!alert) return;
    announced.current = failure;
    alert.focus();
  }, [saving, failure]);
  const commit = async (
    operation: TeamAction,
    write: () => Promise<void>,
    onFailure: (message: string) => void,
  ) => {
    if (pending.current) return false;
    pending.current = true;
    setAction(operation);
    try {
      await write();
      return !!page.current;
    } catch (e) {
      if (e instanceof LibraryConflict) onFailure(e.message);
      else {
        const quota = e instanceof Error && /quota|storage is full/i.test(e.name + " " + e.message);
        const advice = quota ? "Free space on this device" : "Check browser storage";
        onFailure(`Could not ${operation} this team. ${advice} and try again.`);
      }
      reportFailure();
      return false;
    } finally {
      pending.current = false;
      setAction(null);
    }
  };
  return { action, saving, commit, page };
}

export function Clubs(props: Props) {
  const { teams, id, go } = props;
  const previous = teams.find((t) => t.id === id);
  if (id === "new" || previous) return <Editor key={id} {...props} previous={previous} />;
  if (id)
    return (
      <div className="stack">
        <Teams.ScreenTitle>Team not found</Teams.ScreenTitle>
        <Teams.TeamListLink onClick={() => go("/teams")}>Back to team list</Teams.TeamListLink>
      </div>
    );
  return <TeamList {...props} />;
}

// Keep the destination in this history entry, like the editor step. A saved
// team can move in the list, so find its page by ID instead of remembering a row.
type TeamVisit = { saved?: string; editing?: string };
const pageSize = 8;
const editButton = (id: string) => "club-edit-" + id;
function TeamList({ teams, busy, remove, go, save }: Props) {
  const [question, setQuestion] = React.useState<Confirm | null>(null);
  const [message, setMessage] = React.useState("");
  const [problem, setProblem] = React.useState("");
  const { action, saving, commit, page } = useTeamSave();
  const [visit] = React.useState<TeamVisit>(() =>
    typeof history === "undefined" ? {} : (history.state?.teamVisit ?? {}),
  );
  const [query, setQuery] = React.useState("");
  const [requested, setRequested] = React.useState<number | null>(null);
  const [anchor, setAnchor] = React.useState(visit.saved ?? visit.editing);
  const term = query.trim().toLocaleLowerCase();
  const matches = term
    ? teams.filter((t) => [t.city, t.name, t.abbr].join(" ").toLocaleLowerCase().includes(term))
    : teams;
  const last = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const at = matches.findIndex((t) => t.id === anchor);
  const current = Math.min(requested ?? Math.max(0, Math.floor(at / pageSize)), last);
  const visible = matches.slice(current * pageSize, (current + 1) * pageSize);
  const saved = teams.find((t) => t.id === visit.saved);
  const nextFocus = React.useRef(
    saved
      ? "club-saved"
      : visit.editing === "new"
        ? "club-create"
        : visit.editing && editButton(visit.editing),
  );
  React.useLayoutEffect(() => {
    if (!nextFocus.current || saving) return;
    (document.getElementById(nextFocus.current) ?? document.getElementById("club-title"))?.focus();
    nextFocus.current = undefined;
  }, [saving, message, teams, current]);
  const turnPage = (next: number) => {
    if (next === last) nextFocus.current = "clubs-prev";
    if (next === 0) nextFocus.current = "clubs-next";
    setRequested(next);
  };
  return (
    <section className="club-page stack" ref={page} aria-busy={saving}>
      <Teams.ScreenHeader className="club-rail">
        <div>
          <Teams.ScreenTitle id="club-title" tabIndex={-1}>
            Manage teams
          </Teams.ScreenTitle>
          <Teams.InfoBanner>
            Saved in this browser. Start with a roster or build your own.
          </Teams.InfoBanner>
        </div>
        <Teams.CreateBtn id="club-create" disabled={saving} onClick={() => go("/teams/new")}>
          <Plus size={18} />
          {readDraft("new") ? "Continue draft" : "Create new team"}
        </Teams.CreateBtn>
      </Teams.ScreenHeader>
      {problem && (
        <Form.ErrorMsg className="club-warn" data-save-error role="alert" tabIndex={-1}>
          {problem}
        </Form.ErrorMsg>
      )}
      {(message || saving) && (
        <p role="status">
          {action === "delete" ? "Deleting team…" : saving ? "Saving team…" : message}
        </p>
      )}
      {saved && !message && !saving && !problem && (
        <Teams.PlayRow className="club-rail">
          <Teams.SuccessMessage id="club-saved" tabIndex={-1} role="status">
            {[saved.city, saved.name].filter(Boolean).join(" ")} is saved.
          </Teams.SuccessMessage>
          <Teams.ManageTeamsActionBtn
            onClick={() => go("/exhibition/new?team=" + encodeURIComponent(saved.id))}
          >
            Play a game
          </Teams.ManageTeamsActionBtn>
        </Teams.PlayRow>
      )}
      {(teams.length > 3 || !!query) && (
        <Teams.TeamSearch className="club-search">
          <input
            type="search"
            aria-label="Find a team"
            placeholder="Find a team"
            value={query}
            disabled={saving}
            onChange={(event) => {
              setQuery(event.target.value);
              setRequested(0);
            }}
          />
          <span role="status">
            {matches.length} {matches.length === 1 ? "team" : "teams"}
          </span>
        </Teams.TeamSearch>
      )}
      {last > 0 && (
        <Teams.TeamPages className="club-pages" aria-label="Team pages">
          <button
            id="clubs-prev"
            disabled={saving || !current}
            onClick={() => turnPage(current - 1)}
          >
            <ArrowLeft size={16} /> Previous
          </button>
          <span aria-live="polite">
            {current + 1} of {last + 1}
          </span>
          <button
            id="clubs-next"
            disabled={saving || current === last}
            onClick={() => turnPage(current + 1)}
          >
            Next <ArrowRight size={16} />
          </button>
        </Teams.TeamPages>
      )}
      {!!teams.length && !matches.length && (
        <Teams.EmptyState>
          No matching teams. Try a city, team name or abbreviation.
        </Teams.EmptyState>
      )}
      {!teams.length && (
        <div className="card">
          <h2>Your first club</h2>
          <p>
            Create two clubs for an exhibition. You can also generate a league and keep all its
            teams here.
          </p>
          <Teams.ActionBtn onClick={() => go("/leagues/new")}>Start a league</Teams.ActionBtn>
        </div>
      )}
      <Teams.TeamList as="div" className="clubs-grid" inert={saving}>
        {visible.map((t, row) => {
          const locked = busy.includes(t.id),
            draft = readDraft(t.id);
          const edit = () => go("/teams/" + t.id + "/edit");
          return (
            <Teams.TeamListItemCard
              as="article"
              key={t.id}
              className="club-tile"
              $stripe={t.primary}
              style={{ "--team": t.primary, "--trim": t.secondary } as React.CSSProperties}
            >
              <button
                className="club-identity"
                onClick={edit}
                aria-label={["Open", t.city || t.abbr, t.name].join(" ")}
              >
                <Crest name={t.crest} primary={t.primary} secondary={t.secondary} size={68} />
                <span>
                  <small>{t.city || t.abbr}</small>{" "}
                  <Teams.TeamName as="strong">{t.name}</Teams.TeamName>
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
              <Teams.TeamActions className="row">
                <Teams.ActionBtn id={editButton(t.id)} onClick={edit}>
                  <Pencil size={15} />
                  {draft ? "Continue draft" : "Edit"}
                </Teams.ActionBtn>
                <Teams.ActionBtn onClick={() => go("/stats/" + t.id)}>Career stats</Teams.ActionBtn>
                <Teams.ActionBtn
                  $danger
                  aria-label={"Delete " + t.name}
                  disabled={locked}
                  onClick={() =>
                    setQuestion({
                      title: "Delete " + t.name + "?",
                      body: "This removes the club and its draft from this device. You cannot undo this.",
                      action: "Delete team",
                      accept: async () => {
                        setProblem("");
                        setMessage("");
                        if (!(await commit("delete", () => remove(t.id), setProblem))) return;
                        clearDraft(t.id);
                        const i = current * pageSize + row;
                        const neighbor = matches[i + 1] ?? matches[i - 1];
                        setAnchor(neighbor?.id);
                        setRequested(null);
                        nextFocus.current = neighbor ? editButton(neighbor.id) : "club-title";
                        setMessage(t.name + " deleted.");
                      },
                    })
                  }
                >
                  <Trash2 size={16} />
                </Teams.ActionBtn>
              </Teams.TeamActions>
              {t.players.length < target && !locked && !draft && (
                <Teams.ActionBtn
                  disabled={saving}
                  onClick={async () => {
                    setProblem("");
                    setMessage("");
                    if (await commit("save", () => save(lock(fill(t), t)), setProblem)) {
                      nextFocus.current = editButton(t.id);
                      setAnchor(t.id);
                      setRequested(null);
                      setMessage("Filled open spots for " + t.name + ".");
                    }
                  }}
                >
                  Fill to {target}
                </Teams.ActionBtn>
              )}
            </Teams.TeamListItemCard>
          );
        })}
      </Teams.TeamList>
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
function Preview({
  t,
  player,
  aim,
  onAim,
}: {
  t: Team;
  player?: Player;
  aim?: Focus;
  onAim?: (target: Focus) => void;
}) {
  const [away, setAway] = React.useState(false);
  const [defer, setDefer] = React.useState(
    () =>
      typeof navigator !== "undefined" &&
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData ===
        true,
  );
  const [failure, setFailure] = React.useState("");
  const fallback = React.useMemo(() => makePlayer(t.id, 0), [t.id]);
  const p = player ?? t.players[0] ?? fallback;
  const look = useLookControls<Focus>({
    focus: aim,
    onFocusChange: onAim,
    minZoom: 0.75,
    maxZoom: 1.85,
    disabled: defer || !!failure,
  });
  const { setFocus } = look;
  // Gear and tab changes also select presets from outside the shared toolbar.
  React.useLayoutEffect(() => {
    if (aim) setFocus(aim);
  }, [aim, setFocus]);
  const drawing = (
    <div className="club-portrait">
      <Drawing t={t} p={p} away={away} />
    </div>
  );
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
        {defer && <button onClick={() => setDefer(false)}>Load 3D</button>}
      </div>
      {failure || defer ? (
        drawing
      ) : (
        <PreviewBoundary fallback={drawing}>
          <React.Suspense fallback={drawing}>
            <LookControls controls={look} className="club-look-controls" />
            <div className="club-portrait">
              <Portrait
                team={t}
                player={p}
                away={away}
                surface={look.surfaceProps}
                focus={look.focus}
                turn={look.turn}
                scale={look.zoom}
                onError={setFailure}
              />
            </div>
          </React.Suspense>
        </PreviewBoundary>
      )}
      <div className="club-view-bottom">
        <strong>
          {player ? "#" + p.number + " " + p.name : (t.city + " " + t.name).trim() || "New team"}
        </strong>
        <span>
          {failure || defer ? "Drawn uniform" : player ? positionName[p.position] : t.abbr}
        </span>
      </div>
    </aside>
  );
}
function Tabs({
  options,
  value,
  onPick,
  label,
  marked = [],
  children,
  trailing,
}: {
  options: string[];
  value: number;
  onPick: (n: number) => void;
  label: string;
  marked?: boolean[];
  children: React.ReactNode;
  trailing?: React.ReactNode;
}) {
  const panelId = React.useId();
  const tabs = options.map((label, index) => ({ id: String(index), label }));
  const open = String(value);
  const getTabProps = useTabs({
    tabs,
    panelId,
    open,
    onOpen: (tab) => onPick(Number(tab)),
  });
  const bar = (
    <div className="club-tabs" role="tablist" aria-label={label}>
      {tabs.map(({ id, label }, i) => (
        <button key={id} {...getTabProps(id)} aria-description={marked[i] ? "Changed" : undefined}>
          {label}
          {marked[i] && <span aria-hidden="true" className="club-change" />}
        </button>
      ))}
    </div>
  );
  return (
    <>
      {trailing ? (
        <div className="club-rail">
          {bar}
          {trailing}
        </div>
      ) : (
        bar
      )}
      <div
        className="club-tabpanel stack"
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabId(panelId, open)}
      >
        {children}
      </div>
    </>
  );
}
function luminance(hex: string) {
  return [0.2126, 0.7152, 0.0722].reduce((l, k, i) => {
    const x = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return l + k * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  }, 0);
}
type Edit = (patch: Partial<Team>, what: string, meta?: Partial<Draft>, group?: string) => void;
function lowContrast(t: Team) {
  const a = luminance(t.primary),
    b = luminance(t.secondary);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 2;
}
function Look({ t, edit }: { t: Team; edit: Edit }) {
  const [page, setPage] = React.useState(0);
  const [opened] = React.useState(t);
  return (
    <div className="club-fields stack">
      <Tabs
        options={lookTabs}
        value={page}
        onPick={setPage}
        label="Team appearance"
        marked={[
          t.primary !== opened.primary || t.secondary !== opened.secondary,
          t.home !== opened.home ||
            t.away !== opened.away ||
            t.front !== opened.front ||
            t.stripes !== opened.stripes ||
            t.sleeves !== opened.sleeves,
          t.crest !== opened.crest,
        ]}
      >
        {page === 0 && (
          <>
            <Swatches
              label="Main color"
              value={t.primary}
              change={(primary) =>
                edit({ primary, home: t.home === t.primary ? primary : t.home }, "the main color")
              }
            />
            <Swatches
              label="Accent color"
              value={t.secondary}
              change={(secondary) => edit({ secondary }, "the accent color")}
            />
            {lowContrast(t) && (
              <p className="club-warn" role="status">
                These colors are hard to tell apart. Choose a lighter accent for dark jerseys or a
                darker one for light jerseys.
              </p>
            )}
            <button
              onClick={() =>
                edit(
                  { primary: colors[1], secondary: colors[9], home: colors[1] },
                  "the color reset",
                )
              }
            >
              Reset colors
            </button>
          </>
        )}
        {page === 1 && (
          <>
            <small className="muted">
              Choose the home and road colors, then compare the fronts and trim on your home jersey.
            </small>
            <Swatches
              label="Home uniform"
              value={t.home}
              change={(home) => edit({ home }, "the home uniform")}
            />
            <Swatches
              label="Road uniform"
              value={t.away}
              change={(away) => edit({ away }, "the road uniform")}
            />
            <JerseyChoices team={t} edit={(patch) => edit(patch, "the jersey")} />
            <button
              onClick={() =>
                edit(
                  {
                    home: t.primary,
                    away: "#f4f8fb",
                    stripes: "Double",
                    front: "Crest",
                    sleeves: "Bands",
                  },
                  "the automatic jersey",
                )
              }
            >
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
                  onClick={() => edit({ crest: name }, "the logo", { manualCrest: true })}
                >
                  <Crest name={name} primary={t.primary} secondary={t.secondary} size={50} />
                  {name}
                </button>
              ))}
            </div>
            <button
              onClick={() =>
                edit({ crest: crestFor(t.name) }, "the automatic logo", { manualCrest: false })
              }
            >
              Use the logo from the name
            </button>
          </>
        )}
      </Tabs>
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
  describe,
}: {
  title: string;
  value: number;
  min?: number;
  max?: number;
  change: (n: number) => void;
  locked?: boolean;
  describe?: (n: number) => string;
}) {
  const id = React.useId();
  const step = (by: 1 | -1) => (
    <Form.SmallIconBtn
      type="button"
      aria-label={(by < 0 ? "Decrease " : "Increase ") + title}
      disabled={by < 0 ? value <= min : value >= max}
      onClick={() => change(value + by)}
    >
      {by < 0 ? "−" : "+"}
    </Form.SmallIconBtn>
  );
  // Keep precise touch adjustments alongside Core's descriptive body sliders.
  // Ratings can be locked, so use the shared stat controls with native disabled.
  if (describe && !locked)
    return (
      <div className="club-body-range">
        <RangeRow
          label={title}
          value={value}
          min={min}
          max={max}
          step={1}
          describe={describe}
          onChange={change}
        />
        {step(-1)}
        {step(1)}
      </div>
    );
  return (
    <Form.StatRow className="club-slider">
      <Form.StatLabel>
        <span>{title}</span>
        <Form.StatInput
          id={id}
          aria-label={title}
          type="range"
          min={min}
          max={max}
          value={value}
          disabled={locked}
          onChange={(e) => change(e.target.valueAsNumber)}
        />
      </Form.StatLabel>
      <div>
        {locked ? <LockKeyhole size={15} aria-label="Locked" /> : step(-1)}
        <output htmlFor={id} aria-label={title + " value"}>
          {value}
        </output>
        {!locked && step(1)}
      </div>
    </Form.StatRow>
  );
}
type Ask = (q: Confirm) => void;
function PlayerForm({
  open,
  t,
  index,
  edit,
  remove,
  ask,
  copy,
  page,
  setPage,
  aim,
  protectedParts,
}: {
  t: Team;
  index: number;
  edit: Edit;
  remove: () => void;
  ask: Ask;
  copy: () => void;
  page: number;
  setPage: (page: number) => void;
  open: (i: number) => void;
  aim: (focus: Focus) => void;
  protectedParts: string[];
}) {
  const p = t.players[index],
    core = coreSkills(p),
    spent = total(p);
  const [opened] = React.useState(p);
  const conflict = t.players.find((q) => q.id !== p.id && q.number === p.number);
  const original = React.useRef(p.number);
  const available = (n: number) =>
    n >= 0 && !t.players.some((q) => q.id !== p.id && q.number === n);
  const priorNumber = available(original.current) ? original.current : freeNumber(t.players);
  const numberFocus = () => document.getElementById("club-player-number")?.focus();
  const [prior] = React.useState(protectedParts);
  const playerName = p.name.trim() || "New player";
  const replacePlayer = (next: Player, part?: Part, field?: string) => {
    const players = t.players.slice();
    players[index] = next;
    const label = part?.toLowerCase() ?? (field === "hand" ? "handedness" : field);
    const what = playerName + "’s " + label;
    const group = field && (!part || part === "Body") ? p.id + ":" + field : undefined;
    if (!part) {
      edit({ players }, what, {}, group);
      return;
    }
    const key = token(p.id, part);
    const customLooks = protectedParts.filter((value) => value !== key);
    if (differs(next, opened, part) || prior.includes(key)) customLooks.push(key);
    edit({ players }, what, { customLooks }, group);
  };
  const update = (patch: Partial<Player>, part?: Part) =>
    replacePlayer({ ...p, ...patch }, part, Object.keys(patch)[0]);
  const changed = parts.map((part) => differs(p, opened, part));
  const marked = [
    p.name !== opened.name ||
      p.number !== opened.number ||
      p.hand !== opened.hand ||
      p.position !== opened.position,
    ...changed,
    skills.some((k) => p[k] !== opened[k]) ||
      p.aggression !== opened.aggression ||
      p.creativity !== opened.creativity,
  ];
  const part = parts[page - 1];
  const restore = () => {
    const players = t.players.slice();
    players[index] = parts.reduce((current, k) => copyPart(current, opened, k), p);
    const mine = (key: string) => key === p.id || key.startsWith(p.id + "|");
    edit({ players }, "restoring " + playerName + "’s opening look", {
      customLooks: [...protectedParts.filter((key) => !mine(key)), ...prior.filter(mine)],
    });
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
        edit({ players }, "the position trade with " + (other.name.trim() || "another player"));
      },
    });
  };
  const swapEligible = (q: Player, i: number) =>
    i !== index &&
    (q.position === "G") === (p.position === "G") &&
    (index >= 20 || i >= 20 || (q.position === "D") === (p.position === "D"));
  return (
    <div className="club-fields stack">
      <Form.FieldLabel className="club-picker">
        Jump to player
        <Form.SelectInput value={index} onChange={(e) => open(Number(e.target.value))}>
          {t.players.map((q, i) => (
            <option key={q.id} value={i}>
              {q.position} · #{q.number} {q.name || "Unnamed player"}
            </option>
          ))}
        </Form.SelectInput>
      </Form.FieldLabel>
      <Tabs
        options={playerTabs}
        value={page}
        onPick={setPage}
        label="Player details"
        marked={marked}
      >
        {part && (
          <PartTools
            part={part}
            modified={marked[page]}
            canCopy={t.players.length > 1}
            onCopy={copy}
            onRoll={() =>
              replacePlayer(remix(t.players, [{ id: p.id, parts: [part] }])[index], part)
            }
            onReset={() => replacePlayer(copyPart(p, opened, part), part)}
          />
        )}

        {page === 0 && (
          <>
            <div className="club-name-number">
              <Form.FieldLabel>
                Player name
                <Form.TextInput
                  id="club-player-name"
                  aria-invalid={!p.name.trim()}
                  aria-describedby={!p.name.trim() ? "missing-name" : undefined}
                  maxLength={42}
                  value={p.name}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </Form.FieldLabel>
              <Form.FieldLabel>
                Number
                <Form.TextInput
                  id="club-player-number"
                  aria-invalid={!!conflict}
                  aria-describedby={conflict ? "number-owner" : undefined}
                  onFocus={() => {
                    if (available(p.number)) original.current = p.number;
                  }}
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
                  onBlur={() => p.number < 0 && update({ number: priorNumber })}
                />
              </Form.FieldLabel>
            </div>
            {!p.name.trim() && (
              <small id="missing-name" role="alert">
                Enter a player name.
              </small>
            )}
            {conflict && (
              <div className="club-warn stack">
                <span id="number-owner" role="alert">
                  {conflict.name.trim() || "A teammate"} already wears #{p.number}.
                </span>
                <div className="row">
                  {t.players.filter((q) => q.number === p.number).length === 2 && (
                    <button
                      onClick={() => {
                        edit(
                          {
                            players: t.players.map((q) =>
                              q === conflict ? { ...q, number: priorNumber } : q,
                            ),
                          },
                          "the jersey number swap",
                        );
                        numberFocus();
                      }}
                    >
                      Give #{priorNumber} to {conflict.name.trim() || "teammate"}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      update({ number: freeNumber(t.players) });
                      numberFocus();
                    }}
                  >
                    Assign free number
                  </button>
                </div>
              </div>
            )}
            <div className="club-two">
              <Form.FieldLabel>
                Position
                <Form.SelectInput
                  value={p.position}
                  onChange={(e) => pos(e.target.value as Position)}
                >
                  {positions.map((r) => (
                    <option
                      value={r}
                      key={r}
                      disabled={p.locked && (r === "G") !== (p.position === "G")}
                    >
                      {positionName[r]}
                    </option>
                  ))}
                </Form.SelectInput>
              </Form.FieldLabel>
              <div className="club-hand">
                <ChoiceRow<Player["hand"]>
                  label={p.position === "G" ? "Catches" : "Shoots"}
                  value={p.hand}
                  options={[
                    { value: "L", label: "Left" },
                    { value: "R", label: "Right" },
                  ]}
                  onChange={(hand) => update({ hand })}
                />
              </div>
            </div>
            {ready(t) && (
              <Form.FieldLabel>
                Trade lineup places
                <Form.SelectInput
                  value=""
                  onChange={(e) => {
                    if (e.target.value !== "")
                      edit(swap(t, index, Number(e.target.value)), playerName + "’s lineup swap");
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
                </Form.SelectInput>
              </Form.FieldLabel>
            )}
            {p.locked && (
              <small className="muted">
                Saved goalies and skaters keep their role and main ratings.
              </small>
            )}
            <ExportPlayer player={p} />
            <Form.RemoveBtn onClick={remove}>
              <Trash2 size={16} /> Remove player
            </Form.RemoveBtn>
          </>
        )}
        {page === 1 && (
          <>
            <Faces
              players={t.players}
              player={p}
              choose={(face) => {
                update({ face }, "Face");
                aim("head");
              }}
            />
            <Swatches
              label="Skin tone"
              list={skin}
              value={p.skin}
              change={(skin) => update({ skin }, "Face")}
            />
            <Swatches
              label="Hair"
              list={hair}
              value={p.hair}
              change={(hair) => update({ hair }, "Face")}
            />
          </>
        )}
        {page === 2 && (
          <>
            <Slider
              title="Height"
              min={65}
              max={82}
              value={p.height}
              change={(height) => update({ height }, "Body")}
              describe={(n) => Math.floor(n / 12) + "′" + (n % 12) + "″"}
            />
            <Slider
              title="Build"
              min={1}
              max={5}
              value={p.build}
              describe={(n) => ["Very slim", "Slim", "Medium", "Broad", "Very broad"][n - 1]}
              change={(build) => update({ build }, "Body")}
            />
            <Slider
              title="Muscle"
              min={1}
              max={5}
              value={p.muscle ?? 3}
              describe={(n) => ["Soft", "Lean", "Medium", "Defined", "Muscular"][n - 1]}
              change={(muscle) => update({ muscle }, "Body")}
            />
            <small className="muted">
              Estimated weight ·{" "}
              {Math.round(
                (p.height * 0.0254) ** 2 *
                  (21 + 1.55 * p.build + ((p.muscle ?? 3) - 3) * 0.65) *
                  2.205,
              )}{" "}
              lb
            </small>
            <small className="muted">
              A heavier build slightly reduces skating speed. Face, skin tone and hair have no
              effect on play.
            </small>
          </>
        )}
        {page === 3 && <Gear player={p} change={(patch) => update(patch, "Gear")} focus={aim} />}
        {part && changed.some(Boolean) && (
          <button type="button" className="subtle" onClick={restore}>
            Restore opening look
          </button>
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
              <progress aria-label="Main rating points spent" value={spent} max={budget} />
              <small>
                {spent > budget
                  ? "Reduce the main ratings by " + (spent - budget) + " to save."
                  : p.locked
                    ? "Main ratings locked after saving."
                    : "Spend up to " + budget + " points. Maximum " + cap + " per rating."}
              </small>
            </div>
            <details className="club-skills">
              <summary>What do ratings do?</summary>
              <p>
                Skating affects speed. Passing helps connect with teammates. Awareness helps the
                player read the developing play.
              </p>
              <p>
                {p.position === "G"
                  ? "Reflexes help the goalie react to shots."
                  : "Shot improves finishing. Defense helps win the puck."}{" "}
                Stamina helps with longer shifts. Disciplined players take fewer risks.
              </p>
              <p>
                Aggression favors contact. Creativity encourages more passing options. These
                tendencies and supporting skills are outside the main budget.
              </p>
              <a href="/help/teams" target="_blank" rel="noreferrer">
                Team and skill guide (opens a new tab)
              </a>
            </details>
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
      </Tabs>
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
    edit(
      { units: { ...t.units, [key]: unit } },
      "the " + unitName[key].toLowerCase() + " assignment",
    );
  }
  return (
    <div className="stack">
      <div className="club-rail">
        <div>
          <h3>Starting goalie</h3>
          <small className="muted">The other goalie is the backup.</small>
        </div>
        <Form.SelectInput
          aria-label="Starting goalie"
          value={t.starter}
          onChange={(e) => edit({ starter: Number(e.target.value) }, "the starting goalie")}
        >
          {[18, 19].map((i) => (
            <option key={i} value={i}>
              #{t.players[i].number} {t.players[i].name}
            </option>
          ))}
        </Form.SelectInput>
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
                <Form.SelectInput
                  value={index}
                  aria-label={unitName[k] + " " + (i + 1)}
                  onChange={(e) => assign(k, i, Number(e.target.value))}
                >
                  {t.players.slice(0, 18).map((p, j) => (
                    <option value={j} key={p.id}>
                      {p.position} · #{p.number} {p.name}
                    </option>
                  ))}
                </Form.SelectInput>
              </label>
            ))}
          </section>
        ))}
      </div>
      <button
        onClick={() => edit({ units: defaultUnits(), starter: 18 }, "the special units reset")}
      >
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
  importPlayer,
  fillTeam,
  look,
  units,
  setUnits,
}: {
  t: Team;
  edit: Edit;
  open: (i: number) => void;
  add: () => void;
  importPlayer: (player: Player) => void;
  fillTeam: () => void;
  look: () => void;
  units: boolean;
  setUnits: (flag: boolean) => void;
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
      edit(swap(t, from, to), "the lineup swap");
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
      <Tabs
        label="Roster"
        options={["Lineup", "Special units"]}
        value={units ? 1 : 0}
        onPick={(i) => setUnits(i === 1)}
        trailing={
          <span>
            {isReady
              ? "20 dressed · " + (t.players.length - 20) + " scratched"
              : t.players.length + " players · " + Math.max(0, target - t.players.length) + " open"}
          </span>
        }
      >
        {units ? (
          <UnitsPanel t={t} edit={edit} />
        ) : (
          <>
            <div className="row">
              <Form.AddPlayerBtn
                className="club-add"
                onClick={add}
                disabled={t.players.length >= rosterLimit}
              >
                <Plus size={16} /> Add player
              </Form.AddPlayerBtn>
              <ImportPlayer
                add={importPlayer}
                disabled={t.players.length >= rosterLimit}
                newId={requestID}
              />
              {!isReady || t.players.length < target ? (
                <Form.GenerateBtn
                  onClick={() => {
                    cancelDrag();
                    say("");
                    fillTeam();
                  }}
                >
                  <Sparkles size={16} /> Fill them for me
                </Form.GenerateBtn>
              ) : null}
              {t.players.length > 0 && (
                <>
                  <Form.GenerateBtn
                    onClick={() => {
                      hold(null);
                      const next = arrange(t);
                      edit(next, "the automatic lines");
                      say(
                        ready(next)
                          ? "Lines arranged."
                          : "Open positions remain. Check player positions or fill missing spots.",
                      );
                    }}
                  >
                    Auto-arrange
                  </Form.GenerateBtn>
                  <Form.GenerateBtn onClick={look}>New looks</Form.GenerateBtn>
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
            {!!t.players.length && (
              <button
                type="button"
                className="club-skip-lines"
                onClick={(event) =>
                  event.currentTarget
                    .closest(".club-page")
                    ?.querySelector<HTMLButtonElement>(".club-actions button:enabled")
                    ?.focus()
                }
              >
                Jump to team actions
              </button>
            )}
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
      </Tabs>
    </div>
  );
}

// Chromium can focus a control that's inside the viewport but behind a sticky panel.
function revealFocus(event: React.FocusEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>) {
  const { target, currentTarget } = event;
  if (!(target instanceof HTMLElement)) return;
  // A slider or swatch picked with the pointer can subsequently be adjusted
  // by keyboard without another focus event. Never move a drag in progress.
  const keyAdjustment = "key" in event;
  if (
    keyAdjustment &&
    !(target.matches('input[type="range"]') && /^(Arrow|Page|Home|End)/.test(event.key)) &&
    !(target.matches('input[type="radio"]') && (event.key === " " || event.key.startsWith("Arrow")))
  )
    return;
  if (
    !currentTarget.contains(target) ||
    (!keyAdjustment && !target.matches(":focus-visible")) ||
    target.tagName === "H1"
  )
    return;
  revealControl(currentTarget, target);
}

function revealControl(currentTarget: HTMLElement, target: HTMLElement) {
  const rect = target.getBoundingClientRect();
  const header = document.querySelector(".sports-header");
  const viewport = window.visualViewport;
  const start = viewport?.offsetTop ?? 0;
  const clearTop = Math.max(start, header?.getBoundingClientRect().bottom ?? 0) + 7;
  const clearBottom = start + (viewport?.height ?? window.innerHeight) - 7;
  const cluster = ".club-color,.club-body-range";
  const related = target.closest(cluster);
  let top = clearTop,
    bottom = clearBottom;
  const overlays = currentTarget.querySelectorAll<HTMLElement>(
    ".club-actions,.club-tabs,.club-view,.club-hint.active",
  );
  for (const overlay of Array.from(overlays)) {
    if (overlay.contains(target)) continue;
    const style = getComputedStyle(overlay);
    if (style.position !== "sticky") continue;
    const box = overlay.getBoundingClientRect();
    if (box.left >= rect.right || box.right <= rect.left) continue;
    if (overlay.classList.contains("club-actions")) {
      bottom = Math.min(bottom, box.top - 7);
    } else if (box.top <= parseFloat(style.top) + 1) {
      top = Math.max(top, box.bottom + 7);
    } else if (related && box.bottom <= rect.top) {
      // Revealing the next row can pin a preview or tab strip that is
      // still in flow. Reserve its final position before choosing a group.
      top = Math.max(top, parseFloat(style.top) + box.height + 7);
    }
  }
  // Keep related choices and their labels together when the whole group fits.
  const group = (related ?? target.closest(".club-styles,.club-slider"))?.getBoundingClientRect();
  let view: Pick<DOMRect, "top" | "bottom"> = group && group.height <= bottom - top ? group : rect;
  if (related) {
    // Show all body measurements or both color palettes together when they fit.
    // Otherwise show the active row, so a sticky header can't cover its controls.
    const choices = related.parentElement?.querySelectorAll(":scope > :is(" + cluster + ")");
    if (choices && choices.length > 1) {
      const first = choices[0].getBoundingClientRect();
      const last = choices[choices.length - 1].getBoundingClientRect();
      if (last.bottom - first.top <= bottom - top) view = { top: first.top, bottom: last.bottom };
    }
  }
  // On a phone place the complete uniform options below the sticky tabs, with
  // a clean break between the color palette and the first group of samples.
  const alignUniforms = top > clearTop && group === view && target.closest(".club-styles");
  let offset = alignUniforms || view.top < top ? view.top - top : Math.max(0, view.bottom - bottom);
  // When jumping through ratings, avoid leaving a sliver of another row's
  // buttons under the header. Keep the focused row and its label together.
  const rating = target.closest(".club-slider");
  if (rating && group === view) {
    const list = rating.parentElement!;
    for (const row of Array.from(list.querySelectorAll(".club-slider"))) {
      if (row === rating) break;
      const prior = row.getBoundingClientRect();
      const visible = prior.bottom - offset - (top - 7);
      if (visible <= 0 || visible >= 24) continue;
      // Keep the whole group when possible. In the narrow space between
      // pinned bars, start flush with a row instead of cutting through it.
      const first = !row.previousElementSibling?.matches(".club-slider");
      if ((first || bottom < clearBottom) && view.bottom - prior.top <= bottom - top)
        offset = prior.top - top + (first ? 0 : 7);
      else if (view.top - offset - visible - 12 >= top) offset += visible + 12;
    }
  }
  if (Math.abs(offset) >= 1) window.scrollBy({ top: offset, behavior: "instant" });
}

function Editor({ teams, busy, id, save, go, previous }: Props & { previous?: Team }) {
  const { saving, commit, page } = useTeamSave();
  // The pinned workspace fits between two bars. Either can grow when type
  // scales, the device rotates or the action buttons wrap onto a new row.
  React.useLayoutEffect(() => {
    const root = page.current;
    const header = document.querySelector(".sports-header");
    const actions = root?.querySelector(".club-actions");
    if (!root || !header || !actions) return;
    const viewport = window.visualViewport;
    let frame = 0;
    const measure = () => {
      root.style.setProperty("--club-top", header.getBoundingClientRect().height + "px");
      root.style.setProperty("--club-bottom", actions.getBoundingClientRect().height + "px");
      // A soft keyboard can shrink only the visible part of the page. In that
      // case height media queries still describe the full layout viewport.
      cancelAnimationFrame(frame);
      if (viewport && viewport.scale !== 1) return;
      const height = viewport?.height ?? window.innerHeight;
      root.toggleAttribute("data-short-view", height < 620);
      // Even a short form needs enough scroll range to clear the keyboard.
      root.style.setProperty("--club-inset", Math.max(0, window.innerHeight - height) + "px");
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (
          field instanceof HTMLInputElement &&
          (field.type === "text" || field.type === "number") &&
          root.contains(field)
        )
          revealControl(root, field);
      });
    };
    measure();
    window.addEventListener("resize", measure);
    viewport?.addEventListener("resize", measure);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(header);
    observer?.observe(actions);
    return () => {
      window.removeEventListener("resize", measure);
      viewport?.removeEventListener("resize", measure);
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [page]);
  const locked = busy.includes(id);
  const [cached] = React.useState(() => {
    const draft = readDraft(id);
    return !previous && teams.some((t) => t.id === draft?.club.id) ? undefined : draft;
  });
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
  const [batch, setBatch] = React.useState<"all" | Player>();
  const [aim, setAim] = React.useState<Focus>("full");
  const [notice, setNotice] = React.useState(
    cached && draft === base
      ? "This draft belongs to an earlier roster. Your latest saved team is shown."
      : "",
  );
  const [playerTab, setPlayerTab] = React.useState(0),
    [units, setUnits] = React.useState(false);
  const [submitted, submit] = React.useState(false);
  const [past, setPast] = React.useState<HistoryEntry[]>([]),
    [future, setFuture] = React.useState<HistoryEntry[]>([]);
  const [announcement, announce] = React.useState("");
  const [importNotice, setImportNotice] = React.useState("");
  const typing = React.useRef<{ key: string; input: Element; at: number } | null>(null);
  const undoButton = React.useRef<HTMLButtonElement>(null);
  const redoButton = React.useRef<HTMLButtonElement>(null);
  const t = draft.club,
    index = t.players.findIndex((p) => p.id === place.player),
    p = t.players[index];
  const canSave = !!previous || place.step === 2 || ready(t);
  const dirty = draft.club !== base.club;
  const errors = validate(t, teams);
  const issueRef = React.useRef<HTMLDivElement>(null);
  const editorTitle = React.useRef<HTMLHeadingElement>(null);
  // Start each editor at its heading, including direct and restored drafts.
  // A selector redirects focus after the corresponding edit or step commits.
  const pendingFocus = React.useRef<string | null>("");
  const focus = (selector = "") => {
    pendingFocus.current = selector;
  };
  React.useLayoutEffect(() => {
    const selector = pendingFocus.current;
    if (selector === null) return;
    pendingFocus.current = null;
    const element = selector ? document.querySelector<HTMLElement>(selector) : editorTitle.current;
    element?.focus();
    if (!selector) editorTitle.current?.scrollIntoView({ block: "start" });
  }, [place, draft]);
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
  }, [id, locked, place]);
  const move = (next: Place, replace = false, selector?: string) => {
    if (locked && next.step !== 1) return;
    if (!replace && next.step === place.step && next.player === place.player) return;
    const state = { ...history.state, clubRoute: id, clubPlace: next };
    typing.current = null;
    if (replace) history.replaceState(state, "");
    else history.pushState(state, "");
    setPlace(next);
    setImportNotice("");
    setNotice("");
    if (!next.player) {
      setPlayerTab(0);
      setAim("full");
    }
    focus(selector);
  };
  const jump = (step: number) => move({ step }, step < place.step);
  const edit: Edit = (patch, what, meta = {}, group) => {
    setNotice("");
    announce("");
    setImportNotice("");
    // Legends treats a continuous drag or run of typing as one edit. Leave
    // choices, resets and individual button presses as separate actions.
    const input = document.activeElement;
    const next = group && input?.matches("input") ? { key: group, input, at: Date.now() } : null;
    const last = typing.current;
    if (
      !next ||
      !last ||
      last.input !== next.input ||
      last.key !== next.key ||
      next.at - last.at > 1500
    )
      setPast([...past.slice(-49), { draft, what, player: place.player }]);
    typing.current = next;
    setFuture([]);
    setDraft({
      ...draft,
      ...meta,
      customLooks: meta.customLooks ?? draft.customLooks,
      club: { ...t, ...patch },
    });
  };
  const travel = (undo: boolean) => {
    const stack = undo ? past : future,
      change = stack.at(-1);
    if (!change) return;
    typing.current = null;
    setNotice("");
    setPast(undo ? past.slice(0, -1) : [...past, { ...change, draft }]);
    setFuture(undo ? [...future, { ...change, draft }] : future.slice(0, -1));
    setDraft(change.draft);
    setImportNotice("");
    announce((undo ? "Undone: " : "Redone: ") + change.what + ".");
    if (place.player) {
      const players = change.draft.club.players;
      if (change.player && players.some((q) => q.id === change.player)) {
        if (place.player !== change.player) move({ step: 2, player: change.player }, true);
      } else if (!players.some((q) => q.id === place.player)) move({ step: 2 }, true);
    }
  };
  // When the last step disables the focused button, keep keyboard focus on
  // the opposite action. A player change takes priority and focuses its title.
  const focusHistory = React.useRef<"undo" | "redo" | null>(null);
  React.useLayoutEffect(() => {
    if (focusHistory.current)
      (focusHistory.current === "undo" ? undoButton : redoButton).current?.focus();
    focusHistory.current = null;
  }, [past, future]);
  const historyAction = (undo: boolean) => {
    const entries = undo ? past : future;
    const name = undo ? "Undo" : "Redo";
    const what = entries.at(-1)?.what;
    const action = undo ? undoButton : redoButton;
    return (
      <Form.SmallIconBtn
        ref={action}
        aria-label={name}
        aria-description={what}
        title={what ? name + " " + what : name}
        disabled={!entries.length}
        onClick={() => {
          travel(undo);
          if (
            entries.length === 1 &&
            document.activeElement === action.current &&
            pendingFocus.current === null
          )
            focusHistory.current = undo ? "redo" : "undo";
        }}
      >
        {undo ? <Undo2 size={18} /> : <Redo2 size={18} />}
      </Form.SmallIconBtn>
    );
  };
  const leave = (visit: TeamVisit) => {
    go("/teams");
    history.replaceState({ ...history.state, teamVisit: visit }, "");
  };
  const cancel = () =>
    dirty
      ? setQuestion({
          title: "Discard your changes?",
          body: "The saved roster stays as it was. This draft will be removed from this tab.",
          action: "Discard changes",
          accept: () => {
            clearDraft(id);
            leave({ editing: id });
          },
        })
      : leave({ editing: id });
  const saveTeam = async () => {
    if (errors.length) {
      submit(true);
      requestAnimationFrame(() => issueRef.current?.focus());
      return;
    }
    setNotice("");
    const saved = await commit(
      "save",
      () =>
        save(
          lock(
            {
              ...t,
              name: t.name.trim(),
              city: t.city.trim(),
              players: t.players.map((q) => ({ ...q, name: q.name.trim() })),
            },
            previous,
          ),
        ),
      (message) => setNotice(message + " Your draft remains open."),
    );
    if (saved) {
      clearDraft(id);
      leave({ saved: t.id });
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
    edit(next, "the new players");
    focus(".club-open");
    announce(
      "Roster filled. " + next.players.length + " players. Undo restores your previous roster.",
    );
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
    edit(full, "the new team");
    // The generate button leaves the form. Keep the next action reachable.
    focus("#club-review");
    announce(full.players.length + " players are ready. Review them or save your team.");
  };
  function refresh(changes: Change[]) {
    const copy = batch === "all" ? undefined : batch;
    const players = remix(t.players, changes, copy);
    const customLooks = copy
      ? [...new Set([...draft.customLooks, ...changes.map((c) => token(c.id, "Gear"))])]
      : draft.customLooks;
    edit({ players }, copy ? "copying gear" : "the new player looks", { customLooks });
    setNotice(
      (copy ? "Copied gear to " : "Updated looks for ") +
        changes.length +
        " " +
        (changes.length === 1 ? "player." : "players."),
    );
    setBatch(undefined);
  }
  const open = (i: number) => {
    if (t.players[i]) {
      if (playerTab === 3) setAim("head");
      move({ step: 2, player: t.players[i].id }, !!p);
    }
  };
  const add = () => {
    const q = { ...makePlayer(requestID(), firstOpen(t) ?? 20), number: freeNumber(t.players) };
    edit(arrange({ ...t, players: [...t.players, q] }), "the new player");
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
        edit(
          arrange({ ...t, players: t.players.filter((q) => q.id !== p.id) }),
          "removing " + (p.name.trim() || "the player"),
        );
        move({ step: 2 }, true);
      },
    });
  const identityProps = (id: "club-name" | "club-abbr") => {
    const issue = submitted ? errors.findIndex((error) => identityField(error) === id) : -1;
    return {
      id,
      "aria-invalid": issue >= 0 || undefined,
      "aria-describedby": issue >= 0 ? "club-error-" + issue : "club-identity-hint",
    };
  };
  const solve = (error: string) => {
    const field = identityField(error);
    if (field) {
      move({ step: 0 }, true, "#" + field);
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
    <section
      className="club-page stack"
      ref={page}
      aria-busy={saving}
      inert={saving}
      onFocusCapture={revealFocus}
      onKeyDownCapture={revealFocus}
    >
      <div className="club-rail">
        <div>
          <Form.EditorTitle ref={editorTitle} tabIndex={-1}>
            {p ? p.name || "Unnamed player" : t.name || "New team"}
          </Form.EditorTitle>
          <Form.EditorKicker>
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
          </Form.EditorKicker>
        </div>
        <div className="row">
          {historyAction(true)}
          {historyAction(false)}
          <span aria-live="polite" aria-atomic="true" className="club-label-prefix">
            {announcement}
          </span>
        </div>
      </div>
      {locked ? (
        <div className="club-hint">
          <LockKeyhole size={16} /> In season. You can update colors, logo and uniforms. Names and
          players unlock when the season ends.
        </div>
      ) : (
        !p && (
          <TeamParts
            guide={!previous}
            current={place.step}
            jump={jump}
            problems={[
              errors.find(identityField),
              lowContrast(t) ? "The team colors are hard to tell apart." : undefined,
              submitted || previous || t.players.length
                ? errors.find((error) => !identityField(error))
                : undefined,
            ]}
          />
        )
      )}
      {p && importNotice && (
        <p role="status" className="club-hint">
          {importNotice}
        </p>
      )}
      {notice && (
        <Form.ErrorMsg role="alert" className="club-warn" data-save-error tabIndex={-1}>
          {notice}
        </Form.ErrorMsg>
      )}
      {submitted && !!errors.length && (
        <Form.ErrorMsg ref={issueRef} className="club-errors" tabIndex={-1} role="alert">
          <strong>Before you save</strong>
          {errors.map((e, i) => (
            <Form.ProblemLink key={e} id={"club-error-" + i} onClick={() => solve(e)}>
              {e}
            </Form.ProblemLink>
          ))}
        </Form.ErrorMsg>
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
          <Preview t={t} player={p} aim={aim} onAim={setAim} />
          <PlayerForm
            open={open}
            key={p.id}
            t={t}
            index={index}
            edit={edit}
            ask={setQuestion}
            remove={remove}
            copy={() => setBatch(p)}
            protectedParts={draft.customLooks}
            aim={setAim}
            page={playerTab}
            setPage={(page) => {
              setPlayerTab(page);
              setAim(page === 1 || page === 3 ? "head" : "full");
            }}
          />
        </div>
      ) : place.step === 2 ? (
        <Roster
          t={t}
          edit={edit}
          open={open}
          add={add}
          importPlayer={(player) => {
            const taken = t.players.some((q) => q.number === player.number);
            const q = taken ? { ...player, number: freeNumber(t.players) } : player;
            edit(arrange({ ...t, players: [...t.players, q] }), "importing " + q.name, {
              customLooks: [...draft.customLooks, ...parts.map((part) => token(q.id, part))],
            });
            setPlayerTab(0);
            move({ step: 2, player: q.id }, false, "#club-player-name");
            setImportNotice(
              "Imported " +
                q.name +
                (taken
                  ? ". Number " + player.number + " was taken. Assigned " + q.number + "."
                  : "."),
            );
          }}
          fillTeam={fillTeam}
          look={() => setBatch("all")}
          units={units}
          setUnits={setUnits}
        />
      ) : (
        <div className="club-workspace">
          <Preview t={t} />
          {place.step === 0 ? (
            <Form.TeamInfoGrid className="club-fields">
              <Form.FieldLabel>
                Team name
                <Form.TextInput
                  {...identityProps("club-name")}
                  autoComplete="off"
                  required
                  placeholder="e.g. Comets"
                  value={t.name}
                  maxLength={32}
                  onChange={(e) => {
                    const name = e.target.value;
                    edit(
                      {
                        name,
                        abbr: draft.manualCode ? t.abbr : abbreviation(name),
                        crest: draft.manualCrest ? t.crest : crestFor(name),
                      },
                      "the team name",
                      {},
                      "team:name",
                    );
                  }}
                />
              </Form.FieldLabel>
              <div className="club-name-number">
                <Form.FieldLabel>
                  City (optional)
                  <Form.TextInput
                    value={t.city}
                    placeholder="e.g. Crestwood"
                    maxLength={32}
                    onChange={(e) =>
                      edit({ city: e.target.value }, "the team city", {}, "team:city")
                    }
                  />
                </Form.FieldLabel>
                <Form.FieldLabel>
                  Short name
                  <Form.TextInput
                    {...identityProps("club-abbr")}
                    required
                    minLength={2}
                    maxLength={3}
                    value={t.abbr}
                    placeholder="COM"
                    onChange={(e) =>
                      edit(
                        { abbr: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") },
                        "the short name",
                        { manualCode: true },
                        "team:abbr",
                      )
                    }
                  />
                </Form.FieldLabel>
              </div>
              <Form.FieldHint id="club-identity-hint">
                The scoreboard uses two or three letters. Use a unique team name without the city.
              </Form.FieldHint>
              {!previous && (!ready(t) || !t.name) && (
                <div className="club-quick">
                  <Form.GenerateBtn onClick={generate}>
                    <Dices size={18} /> Make the whole team for me
                  </Form.GenerateBtn>
                  <p>
                    Keep what you typed and fill open spots with fictional players. You can edit
                    them before saving.
                  </p>
                </div>
              )}
              {!!t.players.length && (
                <button id="club-review" onClick={() => jump(2)}>
                  <Shield size={16} /> Review {t.players.length} players <ChevronRight size={15} />
                </button>
              )}
            </Form.TeamInfoGrid>
          ) : (
            <Look t={t} edit={edit} />
          )}
        </div>
      )}
      <div className="club-actions">
        {p ? (
          <>
            <Form.CancelBtn onClick={done}>
              <Check size={16} /> Done
            </Form.CancelBtn>
            <Form.CancelBtn disabled={index === 0} onClick={() => open(index - 1)}>
              <ArrowLeft size={16} /> Previous
            </Form.CancelBtn>
            <Form.SaveBtn disabled={index + 1 === t.players.length} onClick={() => open(index + 1)}>
              Next <ArrowRight size={16} />
            </Form.SaveBtn>
          </>
        ) : (
          <>
            <Form.CancelBtn onClick={cancel}>Cancel</Form.CancelBtn>
            {!previous && place.step > 0 && (
              <Form.CancelBtn onClick={() => jump(place.step - 1)}>Back</Form.CancelBtn>
            )}
            {!previous && place.step < 2 && (
              <Form.SaveBtn $quiet={canSave} onClick={() => jump(place.step + 1)}>
                Next <ArrowRight size={16} />
              </Form.SaveBtn>
            )}
            {canSave && (
              <Form.SaveBtn disabled={saving} onClick={saveTeam}>
                {saving ? "Saving team…" : "Save team"}
              </Form.SaveBtn>
            )}
          </>
        )}
      </div>
      {batch && (
        <BatchLooks
          players={t.players}
          protectedParts={draft.customLooks}
          source={batch === "all" ? undefined : batch}
          apply={refresh}
          close={() => setBatch(undefined)}
        />
      )}
      {promptBox(question, setQuestion)}
    </section>
  );
}
