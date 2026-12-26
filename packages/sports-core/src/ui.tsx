import * as React from "react";
export { CareerCard, type CardColumn, type CardRow } from "./CareerCard";
import { crestPath } from "./crests";
export { useMediaQuery } from "./media";
export { AppHeader, SaveName, VolumeRow } from "./controls";
type Content = { children: React.ReactNode };
// Adapted from Legends ModalShell, native dialog maintains focus and keyboard escape.
export function Dialog({
  title,
  onClose,
  children,
}: Content & { title: string; onClose: () => void }) {
  const dialogRef = React.useRef<HTMLDialogElement>(null),
    titleId = React.useId();
  React.useLayoutEffect(() => {
    const opener = document.activeElement;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="row between">
        <h2 id={titleId}>{title}</h2>
        <button className="subtle" aria-label="Close" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="stack">{children}</div>
    </dialog>
  );
}
export function Steps({
  steps,
  current,
  onSelect,
}: {
  steps: readonly string[];
  current: number;
  onSelect: (n: number) => void;
}) {
  return (
    <nav aria-label="Steps" className="steps">
      {steps.map((s, i) => (
        <button
          key={s}
          type="button"
          aria-current={i === current ? "step" : undefined}
          onClick={() => onSelect(i)}
        >
          {i + 1} · {s}
        </button>
      ))}
    </nav>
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
export function Pick<T extends string>({
  label,
  value,
  values,
  change,
}: {
  label: string;
  value: T;
  values: readonly T[];
  change: (v: T) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value as T)}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
export function Toggle({
  label,
  value,
  change,
}: {
  label: string;
  value: boolean;
  change: (v: boolean) => void;
}) {
  return (
    <label className="row">
      <input type="checkbox" checked={value} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  );
}
export function Segments<T extends string>({
  label,
  values,
  value,
  change,
}: {
  label: string;
  values: readonly T[];
  value: T;
  change: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="segments">
      {values.map((v) => (
        <button aria-pressed={value === v} key={v} onClick={() => change(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
export function Table({
  headers,
  rows,
  label,
}: {
  headers: string[];
  rows: React.ReactNode[][];
  label?: string;
}) {
  return (
    <div
      className="scroll"
      tabIndex={label ? 0 : undefined}
      role={label ? "region" : undefined}
      aria-label={label}
    >
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((c, k) => (
                <td key={k}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Order<T>({
  items,
  label,
  move,
}: {
  items: T[];
  label: (item: T) => string;
  move: (a: number, b: number) => void;
}) {
  const [picked, set] = React.useState(-1);
  return (
    <div className="row">
      {items.map((item, i) => (
        <button
          key={i}
          draggable
          onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const text = e.dataTransfer.getData("text/plain");
            if (/^\d+$/.test(text) && Number(text) < items.length) move(Number(text), i);
            set(-1);
          }}
          aria-pressed={picked === i}
          onClick={() => {
            if (picked === -1) set(i);
            else {
              move(picked, i);
              set(-1);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" && i + 1 < items.length) move(i, i + 1);
            if (e.key === "ArrowLeft" && i) move(i, i - 1);
          }}
        >
          {i + 1}. {label(item)}
        </button>
      ))}
    </div>
  );
}
export { inkOn } from "./ink";
