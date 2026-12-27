import * as React from "react";
import { Toggle } from "@blipit/sports-core/ui";
import { inspectArena, removeArena, saveArena } from "./arenaOffline";
import {
  getPack,
  observePack,
  packMB,
  downloadBroadcast,
  chooseWiFi,
  identifiesNetwork,
  removeBroadcast,
  stopBroadcastDownload,
} from "./offlineBroadcast";
const messages = {
  idle: "Stream voices and arena sounds when connected.",
  saving: "Saving voices and arena sounds…",
  stopping: "Stopping download…",
  paused: "Download paused. Saved files will be reused.",
  ready: "Broadcast saved for offline play.",
  failed: "Download interrupted. Reconnect and retry.",
  removing: "Removing broadcast…",
  unavailable: "Offline storage unavailable. Check browser settings and space.",
  waiting: "Automatic download paused for your connection. You can download now.",
};
export function Downloads() {
  return (
    <>
      <ArenaDownload />
      <BroadcastDownload />
    </>
  );
}

export function ArenaDownload() {
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [stored, setStored] = React.useState(false);
  const changed = React.useRef(false);
  const download3D = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    let current = true;
    void inspectArena()
      .then((result) => {
        if (current && !changed.current && result.cached) {
          setStored(true);
          setNote(
            result.ready
              ? "Arena saved for offline play."
              : result.cached +
                  " of " +
                  result.files +
                  " arena files saved. Download again to resume.",
          );
        }
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  async function arena(remove = false) {
    if (busy) return;
    changed.current = true;
    setBusy(true);
    setNote(remove ? "Removing arena…" : "Downloading arena and faces…");
    try {
      if (remove) await removeArena();
      else await saveArena();
      setStored(!remove);
      setNote(remove ? "Arena removed." : "Arena saved for offline play.");
    } catch {
      if (!remove)
        await inspectArena()
          .then((result) => setStored(result.cached > 0))
          .catch(() => {});
      setNote(
        remove ? "Could not remove the arena." : "Download unavailable. Reconnect and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" ref={download3D} aria-disabled={busy} onClick={() => void arena()}>
        Download 3D for offline play
      </button>
      {stored && (
        <button
          type="button"
          aria-disabled={busy}
          onClick={() => {
            if (busy) return;
            download3D.current?.focus();
            void arena(true);
          }}
        >
          Remove offline arena
        </button>
      )}
      <p role="status">{note}</p>
    </>
  );
}

export function BroadcastDownload({ heading: Heading = "h3" }: { heading?: "h2" | "h3" }) {
  const { phase, cached, total, wifi } = React.useSyncExternalStore(observePack, getPack, getPack);
  const stopping = phase === "stopping",
    saving = phase === "saving" || stopping;
  const broadcast = React.useRef<HTMLButtonElement>(null);
  return (
    <>
      <Heading>Offline broadcast</Heading>
      <p className="muted">
        Jules, Mara and the crowd · {packMB} MB. You can still use device voices and captions
        without the download.
      </p>
      {identifiesNetwork && (
        <Toggle label="Auto-download on Wi-Fi or Ethernet only" value={wifi} change={chooseWiFi} />
      )}
      <p role="status">{messages[phase]}</p>
      {(cached > 0 || saving) && phase !== "ready" && (
        <progress aria-label="Broadcast files saved" value={cached} max={total} />
      )}
      <div className="row">
        <button
          type="button"
          ref={broadcast}
          aria-disabled={stopping || phase === "removing"}
          onClick={() => {
            if (stopping || phase === "removing") return;
            if (saving || phase === "waiting") stopBroadcastDownload();
            else if (phase === "ready") void removeBroadcast();
            else void downloadBroadcast();
          }}
        >
          {saving
            ? "Stop download"
            : phase === "waiting"
              ? "Later"
              : phase === "ready"
                ? "Remove broadcast"
                : phase === "failed"
                  ? "Retry download"
                  : cached
                    ? "Resume download"
                    : "Download broadcast"}
        </button>
        {phase === "waiting" && (
          <button
            type="button"
            onClick={() => {
              broadcast.current?.focus();
              void downloadBroadcast();
            }}
          >
            Download now
          </button>
        )}
        {cached > 0 && !saving && phase !== "ready" && (
          <button
            type="button"
            disabled={phase === "removing"}
            onClick={() => {
              broadcast.current?.focus();
              void removeBroadcast();
            }}
          >
            Remove broadcast
          </button>
        )}
      </div>
    </>
  );
}
