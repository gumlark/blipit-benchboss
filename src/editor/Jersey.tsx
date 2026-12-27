import * as React from "react";
import { Crest, inkOn } from "@blipit/sports-core/ui";
import type { Player, Team } from "@blipit/league";

const shape =
  "M85 33Q110 49 135 33L186 49L212 154L174 164L158 119L161 202Q110 211 59 202L62 119L46 164L8 154L34 49Z";
export function Drawing({
  t,
  p,
  away,
  mini = false,
}: {
  t: Team;
  p?: Player;
  away: boolean;
  mini?: boolean;
}) {
  const id = React.useId();
  const jersey = away ? t.away : t.home;
  const trim = away ? t.primary : t.secondary;
  const accent = away ? t.secondary : t.primary;
  const front = t.front ?? "Crest",
    sleeves = t.sleeves ?? "Bands";
  const number = p?.number ?? t.players[0]?.number ?? 17;
  const ink = inkOn(jersey);
  const words =
    front === "Number"
      ? String(number)
      : front === "Name"
        ? t.name || "TEAM"
        : t.city || t.abbr || "CITY";
  const side = sleeves === "Bands";
  return (
    <svg
      className="club-drawing"
      viewBox={mini ? "0 22 220 198" : "0 0 220 230"}
      role={mini ? undefined : "img"}
      aria-hidden={mini || undefined}
      aria-label={mini ? undefined : "Uniform preview for " + (p?.name || t.name)}
    >
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#030b26" stopOpacity=".58" />
          <stop offset=".47" stopColor="white" stopOpacity=".12" />
          <stop offset="1" stopColor="#030b26" stopOpacity=".45" />
        </linearGradient>
        <clipPath id={id + "-cut"}>
          <path d={shape} />
        </clipPath>
      </defs>
      <g clipPath={"url(#" + id + "-cut)"}>
        <path d={shape} fill={jersey} />
        {sleeves === "Shoulders" && (
          <path d="M16 35H203V80L171 86L141 61H79L49 86L16 80Z" fill={trim} />
        )}
        <path d="M85 33Q110 84 135 33L145 36Q110 100 75 36Z" fill={trim} />
        {t.stripes !== "Plain" && (
          <path
            d={"M57 177H163" + (side ? "M9 125L55 138M166 138L211 125" : "")}
            strokeWidth="13"
            stroke={trim}
          />
        )}
        {t.stripes === "Double" && (
          <path
            d={"M57 163H163" + (side ? "M14 113L58 125M164 125L206 113" : "")}
            strokeWidth="6"
            stroke={accent}
          />
        )}
        <path d={shape} fill={"url(#" + id + ")"} />
      </g>
      <path d={shape} fill="none" stroke="#aecada" strokeWidth="2" />
      {front === "Crest" ? (
        <g transform="translate(75 79)">
          <Crest name={t.crest} primary={t.primary} secondary={t.secondary} size={70} />
        </g>
      ) : (
        <text
          x="110"
          y="128"
          fill={ink}
          fontSize={front === "Number" ? 53 : 22}
          fontWeight="900"
          textAnchor="middle"
          textLength={words.length > 6 ? 92 : undefined}
          lengthAdjust="spacingAndGlyphs"
        >
          {words.toUpperCase()}
        </text>
      )}
      <text x="46" y="101" fill={ink} fontSize="20" fontWeight="bold" textAnchor="middle">
        {number}
      </text>
    </svg>
  );
}
function Options<K extends "front" | "stripes" | "sleeves">({
  team,
  title,
  field,
  values,
  selected,
  change,
}: {
  team: Team;
  title: string;
  field: K;
  values: readonly NonNullable<Team[K]>[];
  selected: NonNullable<Team[K]>;
  change: (v: NonNullable<Team[K]>) => void;
}) {
  return (
    <fieldset className="club-samples">
      <legend>{title}</legend>
      <div>
        {values.map((v) => (
          <button type="button" key={v} onClick={() => change(v)} aria-pressed={selected === v}>
            <Drawing t={{ ...team, [field]: v }} away={false} mini />
            <span className="club-label-prefix">{title} </span>
            {v === "Crest" ? "Logo" : v}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
export function JerseyChoices({
  team,
  edit,
}: {
  team: Team;
  edit: (patch: Partial<Team>) => void;
}) {
  return (
    <div className="club-styles stack">
      <Options
        team={team}
        title="Front"
        field="front"
        values={["Crest", "City", "Name", "Number"]}
        selected={team.front ?? "Crest"}
        change={(front) => edit({ front })}
      />
      <Options
        team={team}
        title="Sleeves"
        field="sleeves"
        values={["Bands", "Shoulders", "Plain"]}
        selected={team.sleeves ?? "Bands"}
        change={(sleeves) => edit({ sleeves })}
      />
      <Options
        team={team}
        title="Stripes"
        field="stripes"
        values={["Double", "Single", "Plain"]}
        selected={team.stripes}
        change={(stripes) => edit({ stripes })}
      />
    </div>
  );
}
