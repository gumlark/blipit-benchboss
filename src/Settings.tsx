import * as React from "react";
import { Pick, Toggle, VolumeRow } from "@blipit/sports-core/ui";
import { lightingOptions, type Prefs } from "./store";
import { Downloads } from "./Downloads";
import { qualities, type Quality, resolveQuality } from "@blipit/sports-core/quality";

function PictureInfo({ quality }: { quality: Quality }) {
  const [size, setSize] = React.useState("");
  React.useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(".arena canvas");
    if (!canvas) return;
    function measure() {
      if (canvas) setSize(canvas.width + " × " + canvas.height);
    }
    const observer = new MutationObserver(measure);
    observer.observe(canvas, { attributes: true, attributeFilter: ["width", "height"] });
    measure();
    return () => observer.disconnect();
  }, []);
  return (
    <p className="muted" data-testid="picture-info">
      {quality === "Auto"
        ? "Auto · " + resolveQuality(quality) + " detail with adaptive resolution"
        : quality === "Ultra"
          ? "Ultra · highest detail, uses more graphics memory"
          : quality === "Low"
            ? "Low · fewer crowd details and effects"
            : quality === "Medium"
              ? "Medium · lighter crowd detail with ice effects"
              : "High · detailed crowd and ice effects"}
      {size ? " · " + size + " px" : ""}
    </p>
  );
}
const channels = [
  ["voice", "Voice"],
  ["crowd", "Crowd"],
  ["effects", "Ice sounds", "Ice sounds and effects volume"],
  ["music", "Music"],
  ["pa", "Arena PA"],
  ["chime", "Alerts", "Alerts and chime volume"],
] as const;
const shortcuts = [
  ["K", "Pause or resume"],
  ["N", "Next play"],
  ["R", "Replay or return to live"],
  ["Esc", "Close a panel or exit replay"],
  ["C", "Change camera or look at the arena screen from a seat"],
  ["F", "Enter or exit full screen"],
];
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
      {p.keys && (
        <details>
          <summary>Shortcut keys</summary>
          <dl>
            {shortcuts.map(([key, action]) => (
              <div className="row" key={key}>
                <dt>
                  <kbd>{key}</kbd>
                </dt>
                <dd style={{ margin: 0, flex: "1 1 9rem" }}>{action}</dd>
              </div>
            ))}
          </dl>
          <p className="muted">Single-letter keys pause while you edit a field.</p>
        </details>
      )}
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
      {channels.map(([k, label, sliderLabel]) => (
        <VolumeRow
          key={k}
          label={label}
          memoryKey={`ice:settings:unmute:${k}`}
          sliderLabel={sliderLabel}
          value={a[k]}
          change={(value) => update({ audio: { ...a, [k]: value } })}
        />
      ))}

      <h3>Picture</h3>
      <Pick
        label="Graphics quality"
        values={qualities}
        value={p.quality}
        change={(quality) => update({ quality })}
      />

      <PictureInfo quality={p.quality} />
      <Pick
        label="3D arena lighting"
        values={lightingOptions}
        value={p.lighting}
        change={(lighting) => update({ lighting })}
      />
      <Downloads />
      <p role="status">{note}</p>
      {transport && p.keys && (
        <p className="muted">
          K play or pause · N next play · R replay · C change camera · F full screen · Esc close
        </p>
      )}
    </div>
  );
}
