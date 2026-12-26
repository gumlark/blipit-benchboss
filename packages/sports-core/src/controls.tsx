import * as React from "react";

type NavItem = readonly [path: string, label: string, icon: React.ComponentType<{ size: number }>];
type HeaderProps = {
  brand: React.ReactNode;
  items: readonly NavItem[];
  path: string;
  go: (path: string) => void;
  settings?: React.ReactNode;
};

import { NavigationHeader } from "@gumlark/blipit-components/game";
/** Resolve host-defined nested paths before handing navigation to BlipIt. */
export function AppHeader({ brand, items, path, go, settings }: HeaderProps) {
  const active = items.reduce(
    (best, [route]) =>
      (path === route || path.startsWith(route + "/")) && route.length > best.length ? route : best,
    "",
  );
  return (
    <NavigationHeader
      route={path}
      home={{ label: "Home", href: "/", onSelect: () => go("/"), current: path === "/" }}
      brand={brand}
      items={items.map(([route, label, Icon], i) => ({
        id: route,
        label,
        href: route,
        onSelect: () => go(route),
        essential: i < 2,
        icon: <Icon size={20} />,
        current: route === active,
      }))}
      settings={settings}
    />
  );
}
type NameProps = {
  value: string;
  change: (name: string) => void;
  save: (name: string) => void;
  load?: () => void;
  maxLength?: number;
  busy?: boolean;
};

/** Controlled form, suitable for a dialog or an inline save panel. */
export function SaveName({ value, change, save, load, maxLength = 60, busy = false }: NameProps) {
  const name = value.trim();
  const valid = name.length > 0 && name.length <= maxLength;
  return (
    <form
      className="stack sports-save"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) save(name);
      }}
    >
      <label>
        Save name
        <input
          required
          autoComplete="off"
          maxLength={maxLength}
          readOnly={busy}
          value={value}
          onChange={(e) => change(e.currentTarget.value)}
        />
      </label>
      <button
        type="submit"
        className="primary"
        disabled={!valid}
        aria-disabled={busy || undefined}
        aria-busy={busy}
      >
        {busy ? "Saving…" : "Save"}
      </button>
      {load && (
        <button type="button" onClick={load}>
          Load saved game
        </button>
      )}
    </form>
  );
}
