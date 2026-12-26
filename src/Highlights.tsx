import * as React from "react";
import { SkipBack, SkipForward } from "lucide-react";
import { info, type Frame, type Game } from "@blipit/engine";
import { clock } from "@blipit/sports-core/playback";
import { period } from "./Records";

export function Highlights({
  g,
  clip,
  index,
  total,
  select,
  done,
}: {
  g: Game;
  clip: Frame[];
  index: number;
  total: number;
  select: (i: number) => void;
  done: () => void;
}) {
  const advance = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => advance.current?.focus(), []);
  const end = clip[clip.length - 1];
  const a = end.approach;
  const goal = g.goals.find((goal) => goal.period === end.period && goal.clock === end.clock);
  const player = a ? (a.stage === "save" ? a.goalie : a.shooter) : goal?.player;
  const when =
    a?.kind === "shootout" ? "SO " + a.round : period(end.period) + " " + clock(end.clock);
  const title = when + (player === undefined ? "" : " · " + info(g, player).name);
  const last = index === total - 1;
  return (
    <div className="row highlight-controls" role="group" aria-label="Highlights controls">
      <button
        type="button"
        aria-label={index ? "Previous highlight" : "Start this highlight again"}
        onClick={() => select(Math.max(0, index - 1))}
      >
        <SkipBack size={17} />
      </button>
      <div role="status" aria-atomic="true" title={title}>
        <b>
          Highlight {index + 1}/{total}
        </b>
        <small>{title}</small>
      </div>
      <button
        type="button"
        ref={advance}
        aria-label={last ? "Finish highlights" : "Next highlight"}
        onClick={() => (last ? done() : select(index + 1))}
      >
        <SkipForward size={17} />
      </button>
      <button type="button" onClick={done}>
        Done
      </button>
    </div>
  );
}
