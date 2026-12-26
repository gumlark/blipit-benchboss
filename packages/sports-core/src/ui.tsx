import * as React from "react";
export { CareerCard, type CardColumn, type CardRow } from "./CareerCard";
import { crestPath } from "./crests";
export { useMediaQuery } from "./media";
import { ModalShell } from "@gumlark/blipit-components/game";
export { AppHeader, SaveName } from "./controls";
export {
  Pick,
  Toggle,
  Segments,
  Table,
  Order,
  Steps,
  VolumeRow,
  GameThemeProvider,
} from "@gumlark/blipit-components/game";
export function Dialog({
  title,
  onClose,
  children,
}: React.PropsWithChildren<{ title: string; onClose: () => void }>) {
  return (
    <ModalShell title={title} onClose={onClose} open>
      <div className="stack">{children}</div>
    </ModalShell>
  );
}
export function Crest({
  name,
  primary,
  secondary,
  size = 48,
}: {
  name: string;
  primary: string;
  secondary: string;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="47" stroke={secondary} strokeWidth="5" fill={primary} />
      <path
        transform="translate(10,10) scale(.8)"
        fill="#fff"
        stroke="#0a1b32"
        strokeWidth="2"
        d={crestPath(name)}
      />
    </svg>
  );
}
export function TeamBadge({
  team,
  size = 50,
}: {
  team: { crest: string; primary: string; secondary: string; city: string; name: string };
  size?: number;
}) {
  return (
    <div className="row team-badge">
      <Crest {...team} name={team.crest} size={size} />
      <div>
        <small>{team.city}</small>
        <strong>{team.name}</strong>
      </div>
    </div>
  );
}
export { inkOn } from "./ink";
