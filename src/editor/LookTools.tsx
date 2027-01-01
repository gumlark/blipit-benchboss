import * as React from "react";
import { Check, Dice5, Copy, RotateCcw } from "lucide-react";
import { SwatchesRow } from "@gumlark/blipit-components/game";
import { Toggle, ToggleTrack } from "@gumlark/blipit-components/game/TeamEditor/controlStyles";
import { Dialog } from "@blipit/sports-core/ui";
import { faceOptions, type Player } from "@blipit/league";
import {
  colorName,
  palette,
  groups,
  parts,
  plan,
  type Group,
  type Change,
  type Part,
  type Focus,
} from "./appearance";

export function BatchLooks({
  players,
  protectedParts,
  source,
  apply,
  close,
}: {
  players: Player[];
  protectedParts: string[];
  source?: Player;
  apply: (changes: Change[]) => void;
  close: () => void;
}) {
  const [selected, select] = React.useState<Part[]>(source ? ["Gear"] : ["Face"]);
  const [group, setGroup] = React.useState<Group>("Everyone");
  const [include, toggle] = React.useState(false);
  const all = plan(players, protectedParts, group, selected, true, source);
  const untouched = plan(players, protectedParts, group, selected, false, source);
  const eligible = include ? all : untouched;
  const count = eligible.length;
  const guarded = all.filter((a) => {
    const target = untouched.find((t) => t.id === a.id);
    return a.parts.length !== (target?.parts.length ?? 0);
  }).length;
  return (
    <Dialog
      title={source ? "Copy " + (source.name || "this player") + "’s gear" : "New looks for many"}
      onClose={close}
    >
      {!source && (
        <fieldset className="club-options">
          <legend>What changes</legend>
          {parts.map((part) => (
            <button
              type="button"
              key={part}
              aria-pressed={selected.includes(part)}
              onClick={() =>
                select(
                  selected.includes(part)
                    ? selected.filter((v) => v !== part)
                    : [...selected, part],
                )
              }
            >
              {part === "Face" ? "Faces" : part === "Body" ? "Bodies" : "Gear"}
            </button>
          ))}
        </fieldset>
      )}
      <fieldset className="club-options">
        <legend>Who changes</legend>
        {groups.map((g) => (
          <button type="button" key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>
            {g}
          </button>
        ))}
      </fieldset>
      {guarded > 0 && (
        <label className="club-toggle">
          <input type="checkbox" checked={include} onChange={(e) => toggle(e.target.checked)} />
          Include saved or hand-picked looks ({guarded})
        </label>
      )}
      <div className="club-batch-note" role="status">
        {count ? (
          <>
            {count} {count === 1 ? "player" : "players"} will change.{" "}
            {source
              ? "Only matching gear is copied. Visors stay with skaters and pads stay with goalies."
              : "Names, numbers and ratings stay the same."}
          </>
        ) : !selected.length ? (
          "Choose one or more parts."
        ) : guarded ? (
          "All matching looks are protected."
        ) : (
          "No matching players need changes."
        )}
      </div>
      <div className="row">
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={!count} onClick={() => apply(eligible)}>
          {source ? "Copy to " : "Change "}
          {count} {count === 1 ? "player" : "players"}
        </button>
      </div>
    </Dialog>
  );
}

export function PartTools({
  part,
  modified,
  onRoll,
  onReset,
  onCopy,
  canCopy,
}: {
  part: Part;
  modified: boolean;
  onRoll: () => void;
  onReset: () => void;
  onCopy: () => void;
  canCopy: boolean;
}) {
  return (
    <div className="club-part-tools">
      <button type="button" onClick={onRoll}>
        <Dice5 size={16} />
        New {part.toLowerCase()}
      </button>
      <button type="button" disabled={!modified} onClick={onReset}>
        <RotateCcw size={15} />
        Reset {part.toLowerCase()}
      </button>
      {part === "Gear" && canCopy && (
        <button type="button" onClick={onCopy}>
          <Copy size={15} />
          Copy gear
        </button>
      )}
    </div>
  );
}

export function Faces({
  players,
  player,
  choose,
}: {
  players: Player[];
  player: Player;
  choose: (face: number) => void;
}) {
  return (
    <>
      <div className="club-rail">
        <strong>{faceOptions[player.face]?.name}</strong>
        <small className="muted"># marks a teammate</small>
      </div>
      <div role="group" aria-label="Face" className="club-face-picks">
        {faceOptions.map((option, face) => {
          const wearer = players.find((q) => q.id !== player.id && q.face === face);
          const label =
            "Face " +
            (face + 1) +
            ". " +
            option.name +
            (wearer
              ? ". Also worn by #" + wearer.number + " " + (wearer.name || "a teammate")
              : "");
          return (
            <button
              type="button"
              key={face}
              aria-pressed={player.face === face}
              aria-label={label}
              title={label}
              onClick={() => choose(face)}
            >
              <span
                className="club-avatar"
                aria-hidden="true"
                style={{
                  backgroundImage: "url(" + option.thumbnail + ")",
                  backgroundPosition: option.position,
                  backgroundSize: "600% 500%",
                }}
              />
              {wearer && (
                <span className="club-worn" aria-hidden="true">
                  #{wearer.number}
                </span>
              )}
              {player.face === face && <Check size={17} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function Swatches({
  label,
  value,
  change,
  list = palette,
}: {
  label: string;
  value?: string;
  change: (c: string) => void;
  list?: string[];
}) {
  return (
    <div className="club-color">
      <SwatchesRow
        label={label}
        value={value?.toLowerCase() ?? "#000000"}
        options={list.map((color) => ({
          color,
          value: color,
          label: label + " " + colorName(color) + " " + color,
        }))}
        anyColor
        onChange={change}
      />
      <small>{value?.toUpperCase() ?? "Automatic"}</small>
    </div>
  );
}
type Kit = "helmet" | "gloves" | "stick" | "pads" | "skateLaces";
export function Gear({
  player,
  change,
  focus,
}: {
  player: Player;
  change: (patch: Partial<Player>) => void;
  focus: (v: Focus) => void;
}) {
  const goalie = player.position === "G";
  const choices: [Kit, string, Focus][] = [
    ["helmet", goalie ? "Mask" : "Helmet", "head"],
    ["gloves", "Gloves", "gloves"],
    ["stick", "Stick", "gloves"],
    ["skateLaces", "Laces", "skates"],
  ];
  if (goalie) choices.push(["pads", "Pads", "skates"]);
  const [key, setKey] = React.useState<Kit>("helmet");
  const [item, name, target] = choices.find(([k]) => k === key) ?? choices[0];
  const setColor = (color?: string) => {
    change({ [item]: color });
    focus(target);
  };
  return (
    <>
      {!goalie && (
        <Toggle className="club-visor">
          <input
            type="checkbox"
            role="switch"
            checked={player.visor}
            onChange={(e) => {
              change({ visor: e.target.checked });
              focus("head");
            }}
          />
          Helmet visor
          <ToggleTrack />
        </Toggle>
      )}
      <div className="club-kit" role="group" aria-label="Equipment">
        {choices.map(([k, title, frame]) => (
          <button
            type="button"
            key={k}
            aria-pressed={item === k}
            onClick={() => {
              setKey(k);
              focus(frame);
            }}
          >
            <i aria-hidden="true" style={{ background: player[k] }} />
            {title}
          </button>
        ))}
      </div>
      <div className="row" role="group" aria-label="Inspect equipment">
        {goalie && (
          <>
            <button onClick={() => focus("catcher")}>View catcher</button>
            <button onClick={() => focus("blocker")}>View blocker</button>
          </>
        )}
        {!goalie && <button onClick={() => focus("grip")}>View top hand</button>}
        <button onClick={() => focus("blade")}>View blade</button>
        <button onClick={() => focus("curve")}>View curve</button>
        <button onClick={() => focus("full")}>Full kit</button>
      </div>
      <Swatches label={name + " color"} value={player[item]} change={setColor} />
      <button type="button" disabled={!player[item]} onClick={() => setColor()}>
        {player[item] ? "Use team default" : "Using team default"}
      </button>
      <Swatches
        label="Stick tape"
        value={player.tape}
        change={(tape) => {
          change({ tape });
          focus("blade");
        }}
      />
    </>
  );
}
