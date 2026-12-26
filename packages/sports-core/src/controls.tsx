import * as React from "react";

type NavItem = readonly [path: string, label: string, icon: React.ComponentType<{ size: number }>];
type HeaderProps = {
  brand: React.ReactNode;
  items: readonly NavItem[];
  path: string;
  go: (path: string) => void;
  settings?: { icon: React.ReactNode; open: () => void };
};

import { useMediaQuery } from "./media";
const minimumTouchWidth = 44;

/** The navigation owns its overflow disclosure. Consumers supply their routes and branding. */
export function AppHeader({ brand, items, path, go, settings }: HeaderProps) {
  const nav = React.useRef<HTMLElement>(null);
  const more = React.useRef<HTMLButtonElement>(null);
  const panel = React.useId();
  const [width, measure] = React.useState(Infinity);
  const [open, show] = React.useState(false);

  // Measure the space beside the wordmark instead of assuming a particular device width.
  React.useLayoutEffect(() => {
    const element = nav.current!;
    const fit = () => measure(element.clientWidth);
    fit();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", fit);
      return () => window.removeEventListener("resize", fit);
    }
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const capacity = Math.max(0, Math.floor(width / minimumTouchWidth) - Number(!!settings));
  const phone = useMediaQuery("(max-width: 559px)");
  const overflow = phone || items.length > capacity;
  const count = phone
    ? Math.min(2, items.length)
    : overflow
      ? Math.max(0, capacity - 1)
      : items.length;
  const compact =
    useMediaQuery("(max-width: 1023px)") || width < items.length * 122 + (settings ? 120 : 0);
  const active = items.reduce(
    (best, [route]) =>
      (path === route || path.startsWith(route + "/")) && route.length > best.length ? route : best,
    "",
  );
  const hidden = items.slice(count);

  React.useEffect(() => show(false), [path, count]);
  React.useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!nav.current?.contains(e.target as Node)) show(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [open]);

  const settingsControl = settings && (
    <button
      type="button"
      className="sports-settings"
      aria-haspopup="dialog"
      aria-label="Settings"
      title="Settings"
      onClick={() => {
        show(false);
        if (phone) more.current?.focus();
        settings.open();
      }}
    >
      {settings.icon}
      <span className="sports-nav-label">Settings</span>
    </button>
  );

  const link = ([route, label, Icon]: NavItem) => (
    <button
      type="button"
      key={route}
      aria-label={label}
      title={label}
      aria-current={route === active ? "page" : undefined}
      onClick={() => {
        if (open) more.current?.focus();
        show(false);
        go(route);
      }}
    >
      <Icon size={18} />
      <span className="sports-nav-label">{label}</span>
    </button>
  );

  return (
    <header className="sports-header">
      <div className="sports-bar">
        <button
          type="button"
          className="sports-brand"
          aria-label="Home"
          aria-current={path === "/" ? "page" : undefined}
          onClick={() => go("/")}
        >
          {brand}
        </button>
        <nav
          ref={nav}
          className="sports-nav"
          aria-label="Main navigation"
          data-compact={compact}
          onKeyDown={(e) => {
            if (open && e.key === "Escape") {
              e.preventDefault();
              show(false);
              more.current?.focus();
            }
          }}
        >
          {items.slice(0, count).map(link)}
          {overflow && (
            <>
              <button
                type="button"
                ref={more}
                className="sports-more"
                aria-label="More sections"
                title="More sections"
                aria-controls={panel}
                aria-expanded={open}
                data-selected={hidden.some(([route]) => route === active)}
                onClick={() => show(!open)}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  {[4, 10, 16].map((x) => (
                    <circle key={x} cx={x} cy="10" r="1.6" />
                  ))}
                </svg>
                <span>More</span>
              </button>
              <div id={panel} className="sports-overflow" hidden={!open}>
                {hidden.map(link)}
                {phone && settingsControl}
              </div>
            </>
          )}
          {!phone && settingsControl}
        </nav>
      </div>
    </header>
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

type VolumeProps = {
  label: string;
  sliderLabel?: string;
  /** Optional, app-scoped key for restoring a muted channel after remounting. */
  memoryKey?: string;
  value: number;
  change: (level: number) => void;
};
export function VolumeRow({
  label,
  sliderLabel = label + " volume",
  memoryKey,
  value,
  change,
}: VolumeProps) {
  const level = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const muted = level === 0;
  const previous = React.useRef(level);
  React.useEffect(() => {
    if (level > 0) previous.current = level;
  }, [level]);
  function setLevel(next: number) {
    if (next === 0 && !muted) {
      previous.current = level;
      if (memoryKey) {
        try {
          localStorage.setItem(memoryKey, String(level));
        } catch {
          // The mounted control still remembers the level in private storage modes.
        }
      }
    }
    change(next);
  }
  function resumeLevel() {
    if (previous.current > 0) return previous.current;
    if (memoryKey) {
      try {
        const saved = Number(localStorage.getItem(memoryKey));
        if (saved >= 0.01 && saved <= 1) return saved;
      } catch {
        // Storage may be disabled.
      }
    }
    return 0.75;
  }
  const percent = Math.round(level * 100) + "%";
  const command = (muted ? "Unmute " : "Mute ") + label;
  return (
    <div className="sports-volume">
      <button
        type="button"
        aria-label={command}
        title={command}
        data-muted={muted}
        onClick={() => setLevel(muted ? resumeLevel() : 0)}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 7h3l5-4v14l-5-4H2z" />
          <path
            d={muted ? "m13 8 5 5m0-5-5 5" : "M13 7a4.5 4.5 0 0 1 0 6m2-9a8.5 8.5 0 0 1 0 12"}
          />
        </svg>
        {label}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={level}
        aria-label={sliderLabel}
        aria-valuetext={percent}
        onChange={(e) => setLevel(e.currentTarget.valueAsNumber)}
      />
      <span aria-hidden="true">{percent}</span>
    </div>
  );
}
