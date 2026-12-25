import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "primary" | "plain";
};

export function Button({ tone = "plain", className, ...rest }: ButtonProps) {
  return <button className={["blipit-btn", className].filter(Boolean).join(" ")} data-tone={tone} {...rest} />;
}

export function Call({ clock, children }: { clock?: string; children: ReactNode }) {
  return (
    <p className="blipit-call" data-testid="log-line">
      {clock && <small>{clock}</small>}
      {children}
    </p>
  );
}

export function Scorebug({
  away,
  home,
  awayScore,
  homeScore,
  clock,
  period,
}: {
  away: string;
  home: string;
  awayScore: number;
  homeScore: number;
  clock: string;
  period: string;
}) {
  return (
    <div className="blipit-score" data-testid="scorebug">
      <div>
        <span className="muted">{away}</span>
        <b>{awayScore}</b>
      </div>
      <div className="blipit-clock">
        <b>{clock}</b>
        <div>{period}</div>
      </div>
      <div>
        <span className="muted">{home}</span>
        <b>{homeScore}</b>
      </div>
    </div>
  );
}
