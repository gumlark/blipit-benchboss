import { Icon, NavigationHeader, type ThemeOverrides } from "@gumlark/blipit-components/game";
import { Brand } from "@gumlark/blipit-components/react";
import type { ReactNode } from "react";
import { dynasty } from "./identity";

// The shared hero blends these background colors with alpha stops, so keep
// those tokens as six-digit hex values. Other colors follow Ice's UI palette.
export const dynastyTheme = {
  colors: {
    bgGame: "#061121",
    bgDeep: "#03101f",
    bgGameDeep: "#061628",
    bgSurface: "#0d1e32",
    bgInput: "#10263f",
    bgInputSm: "#0a2036",
    bgSurfaceAlt: "#0a192a",
    bgPlayerDetail: "#081625",
    bgPaginationHover: "#153148",
    bgNavSection: "#10263f",
    bgNavActive: "#123850",
    helpButtonBgHover: "#123850",
    borderCard: "#2a4057",
    borderSubtle: "#203850",
    borderDark: "#1c3145",
    borderTableRow: "#182e44",
    borderPanel: "#243b53",
    borderForm: "#35516c",
    borderAccent: "#357a98",
    textBody: "#daeaff",
    textBodyAlt: "#cfe4fa",
    textDisabled: "#8fa8bd",
    textNav: "#58def9",
    textNavDim: "#87bdd5",
    textDialog: "#f2f8ff",
    textMuted: "#a1b6cd",
    textHint: "#a1b6cd",
    textLink: "#58def9",
    textSecondaryLink: "#9cefff",
    accentPrimary: "#58def9",
    accentBright: "#9cefff",
    btnPrimaryText: "#031825",
    btnPrimaryBg: "#10263f",
    btnPrimaryBgHover: "#123850",
    btnActionBg: "#58def9",
    btnActionBgHover: "#9cefff",
  },
  // Match the original type scale at the 15px game root and follow text zoom.
  fontSizes: {
    tiny: "0.8rem",
    xs: "0.8rem",
    sm: "0.8rem",
    label: "0.8rem",
    base: "0.87rem",
    md: "0.93rem",
    lg: "1rem",
    display: "1.07rem",
    xl: "1.13rem",
    dialogTitle: "1.2rem",
    f20: "1.33rem",
  },
} satisfies ThemeOverrides;

const headerBrand = {
  id: dynasty.id,
  name: dynasty.name,
  art: { wordmark: "/logo.svg" },
  theme: { logoRatio: "1280 / 363", logoWidth: "158px" },
};
export function DynastyBrand() {
  return (
    <span className="dynasty-brand">
      <Brand game={headerBrand} />
      <span className="dynasty-beta">Beta</span>
    </span>
  );
}

export const routes = [
  { id: "leagues", label: "Leagues", icon: "trophy" },
  { id: "teams", label: "Teams", icon: "teams" },
  { id: "saves", label: "Saves", icon: "saves" },
  { id: "stats", label: "Career Stats", icon: "stats" },
  { id: "help", label: "Help", icon: "help" },
] as const;

export function SiteHeader({
  path,
  go,
  settings,
  onPanelChange,
  inGame,
}: {
  path: string;
  go: (path: string) => void;
  settings: ReactNode;
  onPanelChange: (open: boolean) => void;
  inGame: boolean;
}) {
  const section = path.startsWith("/game/league/") ? "leagues" : path.split("/")[1];
  const items = routes.map(({ id, label, icon }) => ({
    id,
    label,
    href: "/" + id,
    icon: <Icon name={icon} size={19} />,
    onSelect: () => go("/" + id),
    current: id === section,
    essential: inGame ? id === "saves" || id === "help" : id === "leagues" || id === "teams",
  }));
  return (
    <NavigationHeader
      className="sports-header"
      route={path}
      brand={<DynastyBrand />}
      home={{
        label: dynasty.name + " Home · Beta",
        href: "/",
        current: path === "/",
        onSelect: () => go("/"),
      }}
      items={items}
      settings={settings}
      onPanelChange={onPanelChange}
    />
  );
}
