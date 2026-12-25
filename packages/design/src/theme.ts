/** The same slots Legends paints, filled for a rink instead of a ballpark. */

export type Theme = {
  name: string;
  bg: string;
  panel: string;
  panelAlt: string;
  line: string;
  text: string;
  muted: string;
  accent: string;
  danger: string;
  ice: string;
  good: string;
};

export const iceTheme: Theme = {
  name: "ice",
  bg: "#07111c",
  panel: "#0e1c2e",
  panelAlt: "#13263c",
  line: "#23415f",
  text: "#f4fbff",
  muted: "#8aa4b8",
  accent: "#3ec6ff",
  danger: "#ff3355",
  ice: "#e7f6ff",
  good: "#7dffa8",
};

/** Baseball brand colors. A hockey theme must not use these. */
export const BALLPARK = ["#f6a62a", "#e8512b", "#fcebc8", "#12605e", "#061917"];

export const cssVars = (theme: Theme): Record<string, string> => ({
  "--ink": theme.bg,
  "--panel": theme.panel,
  "--panel-2": theme.panelAlt,
  "--line": theme.line,
  "--text": theme.text,
  "--muted": theme.muted,
  "--gold": theme.accent,
  "--red": theme.danger,
  "--ice": theme.ice,
  "--good": theme.good,
});

export const applyTheme = (theme: Theme, node: { style: { setProperty: (name: string, value: string) => void } }) => {
  for (const [name, value] of Object.entries(cssVars(theme))) node.style.setProperty(name, value);
};
