import * as React from "react";
import { Pick, Toggle, VolumeRow } from "@blipit/sports-core/ui";
import type { Prefs } from "./store";
export function Settings({
  prefs: p,
  transport,
  update,
}: {
  prefs: Prefs;
  transport?: React.ReactNode;
  update: (x: Partial<Prefs>) => void;
}) {
  const a = p.audio,
    [note, set] = React.useState("");
  return (
    <div className="stack ice-settings" data-testid="broadcast-settings">
      <h3>Commentary</h3>
      <p className="muted">Jules &amp; Mara · Two synthetic voices.</p>
      <Pick
        label="Announcers"
        values={["TV", "Radio", "Off"] as const}
        value={a.mode}
        change={(mode) => update({ audio: { ...a, mode } })}
      />
      {a.mode === "Radio" && (
        <p className="muted">Radio describes every play, so you can look away.</p>
      )}
      <Toggle
        label="Use recorded voices"
        value={a.pack}
        change={(pack) => update({ audio: { ...a, pack } })}
      />
      <Toggle label="Captions" value={p.captions} change={(captions) => update({ captions })} />
      <h3>Broadcast</h3>
      {transport}
      <Toggle label="Reduce motion" value={p.reduced} change={(reduced) => update({ reduced })} />
      <Toggle
        label="Automatic goal replays"
        value={p.replays}
        change={(replays) => update({ replays })}
      />
      <Toggle label="Keyboard shortcuts" value={p.keys} change={(keys) => update({ keys })} />
      <button
        onClick={async () => {
          if (p.alerts) {
            update({ alerts: false });
            return;
          }
          try {
            if (!("Notification" in window)) throw Error();
            const ok = (await Notification.requestPermission()) === "granted";
            update({ alerts: ok });
            set(
              ok
                ? "Decision alerts enabled."
                : "Permission denied. You can change notifications in site settings.",
            );
          } catch {
            set("Notifications unavailable. In-game prompts still work.");
          }
        }}
      >
        {p.alerts ? "Disable" : "Enable"} decision alerts
      </button>
      <h3>Sound</h3>
      {(["voice", "crowd", "effects", "music", "pa", "chime"] as const).map((k, i) => (
        <VolumeRow
          key={k}
          label={["Voice", "Crowd", "Ice sounds", "Music", "Arena PA", "Alerts"][i]}
          sliderLabel={k + " volume"}
          value={a[k]}
          change={(value) => update({ audio: { ...a, [k]: value } })}
        />
      ))}

      <h3>Picture</h3>
      <Pick
        label="Graphics quality"
        values={["Auto", "High", "Low"] as const}
        value={p.quality}
        change={(quality) => update({ quality })}
      />

      <button
        onClick={async () => {
          try {
            set("Downloading arena and faces…");
            await import("@blipit/scene3d");
            const list: string[] = await (await fetch("/arena-files.json")).json();
            const cache = await caches.open("ice-arena-v1");
            await cache.addAll(list);
            set("Arena saved for offline play.");
          } catch {
            set("Download unavailable. Reconnect and try again.");
          }
        }}
      >
        Download 3D for offline play
      </button>
      <p role="status">{note}</p>
      {transport && p.keys && (
        <p className="muted">
          K play or pause · N next play · R replay · C change camera · F full screen · Esc close
        </p>
      )}
    </div>
  );
}
