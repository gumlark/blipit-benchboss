import * as React from "react";
export { CareerCard, type CardColumn, type CardRow } from "./CareerCard";
import { crestLayers } from "./crests";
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
      {crestLayers(name, primary, secondary, size <= 32).map(
        ({ path, color, width, x, y, scale }, index) => (
          <path
            transform={scale === 1 ? undefined : `translate(${x} ${y}) scale(${scale})`}
            key={index}
            d={path}
            fill={width ? "none" : color}
            stroke={width ? color : "none"}
            strokeWidth={width}
            strokeLinejoin="round"
          />
        ),
      )}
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
