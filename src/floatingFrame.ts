import type { Frame, Team } from "@blipit/engine";
import { clock } from "@blipit/sports-core/playback";
import { inkOn } from "@blipit/sports-core/ui";

export type FloatingInfo = {
  teams: readonly Pick<Team, "abbr" | "primary">[];
  frame: Pick<Frame, "score" | "clock" | "attempts" | "shootout">;
  period: string;
  over: boolean;
  prompt: string;
  paused: boolean;
  replay: boolean;
};

export const floatingSize = { width: 640, height: 360 };

export function drawFloatingFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  info: FloatingInfo,
) {
  const { width, height } = floatingSize;
  const { frame, prompt, paused, replay, over } = info;
  // Center play above the scoreboard so the near boards stay visible.
  const strip = height - 64;
  const scale = Math.max(width / source.width, strip / source.height);
  const w = width / scale,
    h = strip / scale;
  ctx.drawImage(source, (source.width - w) / 2, (source.height - h) / 2, w, h, 0, 0, width, strip);

  ctx.fillStyle = "#07172c";
  ctx.fillRect(0, strip, width, 64);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  info.teams.forEach((team, i) => {
    const x = i * 172;
    ctx.fillStyle = team.primary;
    ctx.fillRect(x, strip, 172, 64);
    ctx.fillStyle = inkOn(team.primary);
    ctx.font = "800 34px sans-serif";
    ctx.fillText(team.abbr, x + 54, strip + 34, 99);
    ctx.font = "800 46px sans-serif";
    ctx.fillText(String(frame.score[i]), x + 136, strip + 34, 60);
  });
  const period = frame.attempts ? "SO" : info.period;
  ctx.font = "800 34px sans-serif";
  ctx.fillStyle = "#82e6ff";
  ctx.fillText(period, 414, strip + 34, 120);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 42px sans-serif";
  const time = frame.attempts ? frame.shootout?.join("–") : clock(frame.clock);
  ctx.fillText(over && !replay ? "Final" : (time ?? "–"), 550, strip + 34, 161);

  const notice = replay
    ? paused
      ? "Replay · Paused"
      : "Replay"
    : prompt
      ? "Your call · " + prompt
      : paused && !over
        ? "Paused"
        : "";
  if (notice) {
    ctx.font = "800 30px sans-serif";
    const bar = Math.min(width, Math.ceil(ctx.measureText(notice).width) + 40);
    ctx.fillStyle = "#07172c";
    ctx.fillRect((width - bar) / 2, 0, bar, 46);
    ctx.fillStyle = prompt && !replay ? "#ffdb86" : "#ffffff";
    ctx.fillText(notice, width / 2, 24, bar - 28);
  }
}
