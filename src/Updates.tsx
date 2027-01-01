import * as React from "react";
import { createPortal, flushSync } from "react-dom";
import {
  ErrorScreen,
  OpenUpdateNotice,
  StatusBanner,
  UpdateBanner,
  UpdateButton,
  UPDATE_BUTTON_ID,
  updateInWords,
  type News,
} from "@gumlark/blipit-components/game";
import { box } from "@blipit/engine";
import type { Season } from "@blipit/league";
import { decode, type openStore, type RecordGame, type Slot } from "./store";
import { same } from "./synchronizedSeason";
import "./updates.css";

type Moment = "opening" | "play" | "decision" | "break" | "over" | "hidden";
type Storage = Awaited<ReturnType<typeof openStore>>;
type Checkpoint = {
  slot?: Slot;
  save: (slot: Slot, explicit: boolean) => Promise<boolean>;
  store: Storage;
};

// The game only subscribes to the hold. A change of phase updates the notice
// without restarting the playback timer or replacing the current game.
const MatchUpdate = React.createContext<{ hold: boolean; report: (moment: Moment) => void }>({
  hold: false,
  report: () => {},
});
const Notice = React.createContext<{ moment: Moment; hold: (active: boolean) => void }>({
  moment: "hidden",
  hold: () => {},
});
export function UpdateProvider({ children }: React.PropsWithChildren) {
  const [moment, report] = React.useState<Moment>("hidden");
  const [hold, setHold] = React.useState(false);
  const game = React.useMemo(() => ({ hold, report }), [hold]);
  const notice = React.useMemo(() => ({ moment, hold: setHold }), [moment]);
  return (
    <Notice.Provider value={notice}>
      <MatchUpdate.Provider value={game}>{children}</MatchUpdate.Provider>
    </Notice.Provider>
  );
}

export function useUpdateMoment(moment: Moment) {
  const { hold, report } = React.useContext(MatchUpdate);
  React.useLayoutEffect(() => {
    report(moment);
    return () => report("hidden");
  }, [moment, report]);
  return hold;
}

// A launch, pause or final may have queued a save already. In particular,
// writing the season may enqueue a record and then remove the live slot.
// Never resurrect a finished fixture by "saving" the old in-memory slot.
export async function keepProgress({ slot, save, store }: Checkpoint) {
  const final = slot?.game.phase === "final";
  if (slot && !final && !(await save(slot, true))) return false;
  await store.flush();
  if (!slot) return true;
  const id = slot.game.id;
  const result = final ? JSON.parse(JSON.stringify(box(slot.game))) : undefined;
  if (!final || !slot.seasonId) {
    // Exhibitions resume through the slot even after the final. A career
    // entry can succeed independently of the write that saves the slot.
    const snapshot = await store.db.items.findOne("slot:" + id).exec();
    if (snapshot?.v !== 1 || snapshot.value !== JSON.stringify(slot)) return false;
  }
  if (slot.seasonId) {
    // openStore filters orphan slots. Check for a concurrent abandonment
    // or a different result from another window before leaving this game.
    const season = await store.db.items.findOne("season:" + slot.seasonId).exec();
    if (!season) return false;
    const fixture = (decode(season) as Season).games.find((game) => game.id === id);
    if (!fixture || !same(fixture.box, result)) return false;
  }
  if (!final) return true;
  const row = await store.db.items.findOne("record:" + id).exec();
  if (!row) return false;
  const record = decode(row) as RecordGame;
  return record.seasonId === slot.seasonId && same(record.box, result);
}

type Release = { version: string; sha: string; notes?: string[] };
const closedKey = "ice:updates:later";
export function releaseInfo(value: unknown): Release | null {
  if (!value || typeof value !== "object") return null;
  const { version, sha } = value as Partial<Release>;
  return typeof version === "string" &&
    /^\d+\.\d+\.\d+$/.test(version) &&
    typeof sha === "string" &&
    /^[0-9a-f]{40}$/i.test(sha)
    ? { version, sha }
    : null;
}

// Read only the matching released game's notes. Staging may be newer
// than the latest release and an installed worker can be available offline.
export function releaseNotes(data: unknown, version: string): string[] {
  if (!Array.isArray(data)) return [];
  const notes: unknown = data.find((item) => item?.version === version)?.notes;
  if (!Array.isArray(notes)) return [];
  return [
    ...new Set(
      notes.filter((value): value is string => typeof value === "string" && !!value.trim()),
    ),
  ];
}
async function release(signal: AbortSignal) {
  const at = "?at=" + Date.now();
  const read = async (file: string) => {
    try {
      const response = await fetch(file + at, { cache: "no-store", signal });
      if (response.ok) return await response.json();
    } catch {
      // The notice and the manual update remain available without the network.
    }
  };
  const [metadata, changes] = await Promise.all([
    read("/version.json"),
    read("/release-notes.json"),
  ]);
  const info = releaseInfo(metadata);
  return info && { ...info, notes: releaseNotes(changes, info.version) };
}

export function activate(worker: ServiceWorker) {
  return new Promise<void>((resolve, reject) => {
    const end = (success: boolean) => {
      clearTimeout(timeout);
      worker.removeEventListener("statechange", changed);
      if (success) resolve();
      else reject(Error("The waiting update could not be activated."));
    };
    const changed = () => {
      if (worker.state === "activated") end(true);
      else if (worker.state === "redundant") end(false);
    };
    const timeout = setTimeout(() => end(false), 15000);
    worker.addEventListener("statechange", changed);
    try {
      if (worker.state === "installed") worker.postMessage("activate");
      changed();
    } catch {
      end(false);
    }
  });
}

export function Updates({ worker, ...checkpoint }: Checkpoint & { worker: ServiceWorker }) {
  const { moment, hold } = React.useContext(Notice);
  const [waiting, setWaiting] = React.useState<{ worker: ServiceWorker; info: Release | null }>();
  const [show, setShow] = React.useState<"later" | "due" | "open">("later");
  const [error, warn] = React.useState<"save" | "activate" | null>(null);
  const [focus, requestFocus] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const progress = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const abort = new AbortController();
    let current = true;
    const timeout = setTimeout(() => abort.abort(), 3500);
    void release(abort.signal).then((info) => {
      if (!current) return;
      let previous: string | null = null;
      try {
        previous = localStorage.getItem(closedKey);
      } catch {
        // Later still works for the rest of this visit.
      }
      setWaiting({ worker, info });
      setShow(previous && (!info || info.sha === previous) ? "later" : "due");
      warn(null);
    });
    return () => {
      current = false;
      abort.abort();
      clearTimeout(timeout);
    };
  }, [worker]);
  const ready = waiting?.worker === worker;
  const inGame = !!checkpoint.slot;
  const hidden = inGame && (moment === "decision" || moment === "hidden" || moment === "opening");
  const visible = ready && !hidden && show === "open";
  // Wait for a whistle once. Hiding at every restart would repeatedly
  // interrupt the audience and steal a focused control from the keyboard.
  React.useEffect(() => {
    if (ready && !hidden && show === "due" && (!inGame || moment !== "play")) setShow("open");
  }, [ready, hidden, show, inGame, moment]);
  React.useEffect(() => {
    if (!visible) requestFocus(false);
  }, [visible]);
  const later = () => {
    if (busy) return;
    try {
      localStorage.setItem(closedKey, waiting?.info?.sha ?? "offline");
    } catch {
      // Optional preference.
    }
    flushSync(() => setShow("later"));
    document.getElementById(UPDATE_BUTTON_ID)?.focus();
  };
  const update = async () => {
    if (busy || !ready) return;
    // Stop the match before serializing. Keep pointer and keyboard actions
    // out of the game until the worker is active or the save fails.
    flushSync(() => {
      hold(true);
      setBusy(true);
      setShow("open");
      warn(null);
    });
    let kept = false;
    try {
      progress.current?.showModal();
      kept = await keepProgress(checkpoint);
      if (kept) {
        await activate(worker);
        location.reload();
        return;
      }
    } catch {
      // A rejected save must never fall through to worker activation.
    }
    progress.current?.close();
    warn(kept ? "activate" : "save");
    hold(false);
    setBusy(false);
  };
  const notes = waiting?.info?.notes ?? [];
  const news: News = {
    version: waiting?.info?.version,
    lines: notes.slice(0, 2),
    hasMore: notes.length > 2,
  };
  const note =
    error === "activate"
      ? "Your progress was saved. The update couldn’t start. Try again later."
      : !inGame
        ? undefined
        : moment === "over"
          ? "We’ll check the final result before reloading."
          : "We’ll save this game before reloading. Resume it from the same play.";
  const open = () => {
    requestFocus(true);
    setShow("open");
  };
  return (
    <>
      <span className="update-status" role="status">
        {visible ? (error === "activate" ? note : updateInWords(news)) : ""}
      </span>
      <OpenUpdateNotice.Provider value={ready && !hidden && !visible ? open : null}>
        <UpdateButton />
      </OpenUpdateNotice.Provider>
      {visible &&
        createPortal(
          <UpdateBanner
            news={news}
            changesUrl={
              notes.length
                ? "https://github.com/gumlark/blipit-benchboss/releases/tag/v" + news.version
                : "/help/whats-new"
            }
            note={note}
            takesFocus={focus}
            hasSaveFailed={error === "save"}
            onLater={later}
            onUpdate={update}
          />,
          document.body,
        )}
      <dialog ref={progress} aria-label="Updating" onCancel={(e) => e.preventDefault()}>
        <p role="status">Saving progress and updating…</p>
      </dialog>
    </>
  );
}

const email = "hello@gumlark.com";
const emailUrl = "mailto:" + email + "?subject=BlipIt%20Bench%20Boss%20Hockey";
export function StorageFailure() {
  return (
    <main className="wrap stack update-recovery">
      <h1>Device storage could not open</h1>
      <StatusBanner
        variant="warn"
        action={<button onClick={() => location.reload()}>Try again</button>}
      >
        Allow site storage and check the available space. Your existing records have been left in
        place.
      </StatusBanner>
      <a className="backup-link" href="/recover.html">
        Back up or restore
      </a>
      <a href={emailUrl}>Contact Gumlark</a>
    </main>
  );
}

// An explicit hard reload refreshes the shell only. Reconnect first and
// check that the server can actually return HTML. Never touch the database,
// unrelated workers or downloaded packs.
export async function refreshShell() {
  if (!navigator.onLine) throw Error("Offline");
  const response = await fetch("/index.html?recover=" + Date.now(), { cache: "reload" });
  if (
    !response.ok ||
    response.redirected ||
    !response.headers.get("content-type")?.includes("text/html")
  )
    throw Error("No replacement shell");
  if ("serviceWorker" in navigator) {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration?.active?.scriptURL === new URL("/sw.js", location.origin).href) {
      await registration.update();
      if (registration.waiting) await activate(registration.waiting);
      else if (!registration.installing && "caches" in window) {
        // Workbox does not refill a missing precache entry without SRI.
        // Refresh only the currently running shell, never a new HTML file
        // with a different set of assets than the active offline worker.
        const current = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
        if (!current || !(await response.clone().text()).includes(new URL(current.src).pathname))
          return;
        const key = "workbox-precache-v2-" + registration.scope;
        if (await caches.has(key)) {
          const shell = await caches.open(key);
          for (const request of await shell.keys()) {
            const url = new URL(request.url);
            if (url.origin === location.origin && url.pathname === "/index.html")
              await shell.put(request, response.clone());
          }
        }
      }
    }
  }
}

function AppError({ chunk }: { chunk: boolean }) {
  const [retry, report] = React.useState(false);
  const refresh = async () => {
    try {
      await refreshShell();
      location.reload();
    } catch {
      report(true);
    }
  };
  return (
    <main className="update-error">
      {retry && (
        <StatusBanner variant="warn">
          Reconnect before refreshing the app. Your saved games are still on this device.
        </StatusBanner>
      )}
      <ErrorScreen
        message={
          chunk
            ? "This screen couldn’t load. Reconnect and reload to return to your last save."
            : "The game stopped unexpectedly. Your saved data has been left in place."
        }
        isChunkLoad={chunk}
        issueUrl="https://github.com/gumlark/blipit-benchboss/issues/new"
        emailUrl={emailUrl}
        contactEmail={email}
        onReload={() => location.reload()}
        onHardReload={refresh}
      />
      <a className="backup-link" href="/recover.html">
        Back up or restore
      </a>
    </main>
  );
}

export class RecoveryBoundary extends React.Component<React.PropsWithChildren> {
  state = { failed: false, chunk: false };
  static getDerivedStateFromError(error: unknown) {
    const chunk =
      error instanceof Error &&
      /ChunkLoadError|dynamically imported module|loading chunk|preload CSS/i.test(
        error.name + " " + error.message,
      );
    return { failed: true, chunk };
  }
  render() {
    return this.state.failed ? <AppError chunk={this.state.chunk} /> : this.props.children;
  }
}
