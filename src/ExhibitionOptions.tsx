import * as React from "react";
import type { Team } from "@blipit/league";
import {
  ChoicesStyles,
  FieldGroup,
  FieldHint,
  FieldLabel,
  Pick,
} from "@gumlark/blipit-components/game";
import { ArenaDownload, BroadcastDownload } from "./Downloads";
import { lightingOptions, type Prefs } from "./store";
import { switchView } from "./viewing";
import "./exhibition.css";

const { RadioRow, RadioOption } = ChoicesStyles;

export function ExhibitionOptions({
  prefs,
  update,
  pair,
  managed,
  manage,
}: {
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
  pair: Team[];
  managed: number;
  manage: (value: number) => void;
}) {
  const id = React.useId();
  const audio = prefs.audio;
  return (
    <>
      <FieldGroup role="radiogroup" aria-labelledby={id + "-manage"}>
        <FieldLabel as="span" id={id + "-manage"}>
          Manage a team?
        </FieldLabel>
        <RadioRow>
          {[-1, 0, 1].map((side) => {
            const club = pair[side];
            const title = club && club.city + " " + club.name;
            const label = side === -1 ? "Watch" : side === 0 ? "Away" : "Home";
            return (
              <RadioOption key={side} title={title}>
                <input
                  type="radio"
                  name="managed"
                  aria-label={side === -1 ? "Watch only" : label + " (" + title + ")"}
                  value={side}
                  checked={managed === side}
                  onChange={() => manage(side)}
                />
                {label}
              </RadioOption>
            );
          })}
        </RadioRow>
      </FieldGroup>
      <FieldGroup
        role="radiogroup"
        aria-labelledby={id + "-time"}
        aria-description="Sets the lighting in the 3D arena."
      >
        <FieldLabel as="span" id={id + "-time"}>
          Time of day
        </FieldLabel>
        <RadioRow>
          {lightingOptions.map((lighting) => (
            <RadioOption key={lighting}>
              <input
                type="radio"
                name="time-of-day"
                value={lighting}
                checked={prefs.lighting === lighting}
                onChange={() => update({ lighting })}
              />
              {lighting}
            </RadioOption>
          ))}
        </RadioRow>
      </FieldGroup>
      <FieldGroup className="exhibition-watch" role="radiogroup" aria-labelledby={id + "-view"}>
        <FieldLabel as="span" id={id + "-view"}>
          How do you want to watch?
        </FieldLabel>
        <RadioRow>
          {(["Classic", "3D", "Radio"] as const).map((view) => (
            <RadioOption key={view}>
              <input
                type="radio"
                name="game-view"
                value={view}
                checked={prefs.view === view}
                onChange={() => update(switchView(prefs, view))}
              />
              {view}
            </RadioOption>
          ))}
        </RadioRow>
        <FieldHint>You can switch at any time during the game.</FieldHint>
      </FieldGroup>
      <FieldGroup className="exhibition-call">
        <Pick
          label="Announcers"
          values={["TV", "Radio", "Off"] as const}
          value={audio.mode}
          change={(mode) => update({ audio: { ...audio, mode } })}
        />
        {audio.mode === "Radio" && (
          <FieldHint>Radio describes every play, so you can look away.</FieldHint>
        )}
      </FieldGroup>
    </>
  );
}

export function ExhibitionDownloads({ prefs }: { prefs: Prefs }) {
  const booth = prefs.view !== "Classic" && prefs.audio.mode !== "Off";
  const arena = prefs.view === "3D";
  if (!booth && !arena) return null;
  return (
    <div className="card stack exhibition-downloads">
      {booth && <BroadcastDownload heading="h2" />}
      {arena && <ArenaDownload />}
    </div>
  );
}
