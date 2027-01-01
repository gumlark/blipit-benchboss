import { UsageChoice } from "./UsageChoice";
import { BetaNote } from "./BetaNote";
import * as React from "react";
import { tabId, useTabs } from "@gumlark/blipit-components/game";
import { AudioMixer } from "@gumlark/blipit-tv";
import { Pick, Toggle } from "@blipit/sports-core/ui";
import { lightingOptions, type Prefs } from "./store";
import { Downloads } from "./Downloads";
import { channels, setChannel } from "./channelLevels";
import { qualities, type Quality, resolveQuality } from "@blipit/sports-core/quality";

// Keep the stored and renderer values stable for existing browser profiles.
const lightingLabels: Record<Prefs["lighting"], string> = {
  Matinee: "Bright",
  Evening: "Standard",
  Night: "Dim",
};

// The lazy renderer replaces the loading status with a direct canvas child.
// Watch that boundary and the drawing buffer, never the live score or menus.
export function watchPictureSize(report: (size: string) => void) {
  const arena = document.querySelector(".arena");
  const initial = document.querySelector<HTMLCanvasElement>(".picture canvas");
  if (!arena && !initial) return;
  let canvas: HTMLCanvasElement | null | undefined;
  function measure() {
    const next = arena ? arena.querySelector("canvas") : initial;
    if (next !== canvas) {
      observer.disconnect();
      if (arena) observer.observe(arena, { childList: true });
      canvas = next;
      if (canvas)
        observer.observe(canvas, { attributes: true, attributeFilter: ["width", "height"] });
    }
    report(canvas ? canvas.width + " × " + canvas.height : "");
  }
  const observer = new MutationObserver(measure);
  measure();
  return () => observer.disconnect();
}

function PictureInfo({ quality }: { quality: Quality }) {
  const [size, setSize] = React.useState("");
  React.useEffect(() => watchPictureSize(setSize), []);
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
type Audio = Prefs["audio"];
function SoundControls({ audio, change }: { audio: Audio; change: (a: Audio) => void }) {
  return (
    <AudioMixer
      channels={channels.map(([id, label, description]) => ({
        id,
        label,
        sliderLabel: description ?? label + " volume",
        level: Math.round(audio[id] * 100),
        muted: audio[id] === 0,
      }))}
      onChange={(next) => {
        const channel = channels.find(([id]) => id === next.id);
        if (channel) change(setChannel(audio, channel[0], next.level, next.muted));
      }}
    />
  );
}
const shortcuts = (view: Prefs["view"]) => [
  ["K", "Pause or resume"],
  [
    "N",
    view === "Classic"
      ? "Next play or return to live"
      : "Skip intro, advance a play or return to live",
  ],
  ["R", "Replay or return to live"],
  ["Esc", "Close a panel, leave full screen or exit replay"],
  ...(view === "3D" ? [["C", "Change camera or look at the arena screen from a seat"]] : []),
  ["F", "Enter or exit full screen"],
];
const groups = [{ id: "Live" }, { id: "Sound" }, { id: "Picture" }, { id: "Options" }] as const;
type Group = (typeof groups)[number]["id"];
function OnAirSettings({ sections }: { sections: Record<Group, React.ReactNode> }) {
  const [open, setOpen] = React.useState<Group>("Live");
  const panelId = React.useId();
  const getTabProps = useTabs({ tabs: groups, open, panelId, onOpen: setOpen });
  return (
    <>
      <div className="live-settings-tabs" role="tablist" aria-label="Broadcast settings">
        {groups.map(({ id }) => (
          <button key={id} {...getTabProps(id)}>
            {id}
          </button>
        ))}
      </div>
      <div
        className="ice-settings live-settings"
        data-testid="broadcast-settings"
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabId(panelId, open)}
      >
        {groups.map(({ id }) => (
          <div className="live-section" key={id} hidden={open !== id} data-section={id}>
            {sections[id]}
          </div>
        ))}
      </div>
    </>
  );
}

export function Settings({
  backups,
  prefs: p,
  transport,
  update,
}: {
  backups?: boolean;
  prefs: Prefs;
  transport?: React.ReactNode;
  update: (x: Partial<Prefs>) => void;
}) {
  const a = p.audio,
    [note, set] = React.useState("");

  const mix = <SoundControls audio={a} change={(audio) => update({ audio })} />;
  const announcers = (
    <Pick
      label="Announcers"
      values={["TV", "Radio", "Off"] as const}
      value={a.mode}
      change={(mode) => update({ audio: { ...a, mode } })}
    />
  );
  const voices = (
    <Toggle
      label="Use recorded voices"
      value={a.pack}
      change={(pack) => update({ audio: { ...a, pack } })}
    />
  );
  const captions = (
    <Toggle label="Captions" value={p.captions} change={(captions) => update({ captions })} />
  );
  const playback = (
    <>
      {" "}
      <Toggle label="Reduce motion" value={p.reduced} change={(reduced) => update({ reduced })} />
      <Toggle
        label="Automatic goal replays"
        value={p.replays}
        change={(replays) => update({ replays })}
      />
    </>
  );
  const controls = (
    <>
      {" "}
      <Toggle label="Keyboard shortcuts" value={p.keys} change={(keys) => update({ keys })} />
      {p.keys && (
        <details>
          <summary>Shortcut keys</summary>
          <dl>
            {shortcuts(p.view).map(([key, action]) => (
              <div className="row" key={key}>
                <dt>
                  <kbd>{key}</kbd>
                </dt>
                <dd style={{ margin: 0, flex: "1 1 9rem" }}>{action}</dd>
              </div>
            ))}
          </dl>
          <p className="muted">
            Close panels to use playback shortcuts. Single-letter keys pause while you edit a field.
          </p>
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
      {note && <p role="status">{note}</p>}
    </>
  );
  const picture = (
    <>
      {" "}
      <Pick
        label="Graphics quality"
        values={qualities}
        value={p.quality}
        change={(quality) => update({ quality })}
      />
      <PictureInfo quality={p.quality} />
      <Pick
        label="Arena lighting"
        values={lightingOptions.map((mode) => lightingLabels[mode])}
        value={lightingLabels[p.lighting]}
        change={(label) => {
          const lighting = lightingOptions.find((mode) => lightingLabels[mode] === label);
          if (lighting) update({ lighting });
        }}
      />
    </>
  );
  const booth = <p className="muted">Jules &amp; Mara · Two synthetic voices.</p>;
  const radio = a.mode === "Radio" && (
    <p className="muted">Radio describes every play, so you can look away.</p>
  );
  if (transport)
    return (
      <OnAirSettings
        sections={{
          Live: (
            <>
              {announcers}
              {transport}
              {captions}
            </>
          ),
          Sound: mix,
          Picture: (
            <>
              {picture}
              {playback}
            </>
          ),
          Options: (
            <>
              <details>
                <summary>Voices and offline downloads</summary>
                <div className="stack">
                  {booth}
                  {radio}
                  {voices}
                  <Downloads />
                </div>
              </details>
              {controls}
              <UsageChoice settings />
              <BetaNote>
                Choose “Report a bug or idea” at the bottom of the page to send feedback.
              </BetaNote>
            </>
          ),
        }}
      />
    );
  return (
    <div className="stack ice-settings" data-testid="broadcast-settings">
      <BetaNote>We’re still tuning gameplay. Your progress is stored on this device.</BetaNote>
      <UsageChoice settings />
      <h3>Sound</h3>
      {mix}
      <h3>Commentary</h3>
      {booth}
      {announcers}
      {radio}
      {voices}
      {captions}
      <h3>Broadcast</h3>
      {playback}
      {controls}
      <h3>Picture</h3>
      {picture}
      <Downloads />
      {backups && (
        <a className="backup-link" href="/recover.html">
          Back up or restore
        </a>
      )}
    </div>
  );
}
