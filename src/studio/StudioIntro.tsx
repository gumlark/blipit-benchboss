import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BIG_CHEW_SECONDS, createBigChew } from "./bigChew";
import { isIntroDue, markIntroSeen } from "./seen";
import { createIntroSound } from "./sound";
import { setIntroPlaying } from "./turn";
import "./intro.css";

const HOLD = 0.4;
const LONGEST_STEP = 0.1;
const GIVE_UP_AFTER_MS = 7000;
const SHARPEST = 2;
const LEAVING_MS = 250;

const play = (dialog: HTMLDialogElement, canvas: HTMLCanvasElement, onOver: () => void) => {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas to draw on");
  const draw = createBigChew(context);
  if (!dialog.open) dialog.showModal();
  const fit = () => {
    const sharpness = Math.min(window.devicePixelRatio || 1, SHARPEST);
    canvas.width = Math.round(canvas.clientWidth * sharpness);
    canvas.height = Math.round(canvas.clientHeight * sharpness);
  };
  fit();
  window.addEventListener("resize", fit);
  const sound = createIntroSound();
  let shown = 0;
  let last: number | null = null;
  const step = (now: number) => {
    if (last === null && !markIntroSeen()) {
      onOver();
      return;
    }
    if (last !== null) shown += Math.min((now - last) / 1000, LONGEST_STEP);
    last = now;
    try {
      draw(Math.min(shown, BIG_CHEW_SECONDS));
    } catch {
      onOver();
      return;
    }
    sound.follow(shown);
    if (shown < BIG_CHEW_SECONDS + HOLD) request = requestAnimationFrame(step);
    else onOver();
  };
  let request = requestAnimationFrame(step);
  let giveUp = 0;
  const onVisibility = () => {
    window.clearTimeout(giveUp);
    if (document.hidden) sound.pause();
    else giveUp = window.setTimeout(onOver, GIVE_UP_AFTER_MS);
  };
  onVisibility();
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    cancelAnimationFrame(request);
    window.clearTimeout(giveUp);
    window.removeEventListener("resize", fit);
    document.removeEventListener("visibilitychange", onVisibility);
    sound.stop();
  };
};

/** Gumlark presents Blipit Ice. Same studio intro as the other games. */
export function StudioIntro() {
  const [stage, setStage] = useState<"playing" | "leaving" | "gone">(() =>
    isIntroDue() ? "playing" : "gone",
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    if (stage !== "playing" || !dialogRef.current || !canvasRef.current) return;
    try {
      const stop = play(dialogRef.current, canvasRef.current, () => setStage("leaving"));
      setIntroPlaying(true);
      return () => {
        stop();
        setIntroPlaying(false);
      };
    } catch {
      setStage("gone");
    }
  }, [stage]);

  useEffect(() => {
    if (stage !== "leaving") return;
    const timer = window.setTimeout(() => setStage("gone"), LEAVING_MS);
    return () => window.clearTimeout(timer);
  }, [stage]);

  if (stage === "gone") return null;
  return (
    <dialog
      ref={dialogRef}
      className={stage === "leaving" ? "studio-intro leaving" : "studio-intro"}
      aria-label="Gumlark presents Blipit Ice"
      onClose={() => setStage("gone")}
    >
      <button type="button" className="studio-intro-skip" onClick={() => setStage("leaving")}>
        <canvas ref={canvasRef} />
        <span>Skip intro</span>
      </button>
    </dialog>
  );
}
