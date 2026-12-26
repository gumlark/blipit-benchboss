// Adapted from Legends broadcast/components/SeatPicker and SeatBar.
// The map and dropdown address the same named, camera-ready seating rows.
import * as React from "react";
import { ArrowLeft, MapPin, Monitor, Radio } from "lucide-react";
import {
  seatSections,
  seatChoice,
  seatName,
  seatEye,
  rowCount,
  seatsPerRow,
  type SeatChoice,
} from "@blipit/scene3d/cameras";
import "./seat-picker.css";

type Section = SeatChoice["section"];
const sections = Object.keys(seatSections) as Section[];
const goodSeats = [
  ["Center ice", "Seat · center"],
  ["By the glass", "Seat A · center · row 1"],
  ["Corner", "Seat · corner"],
  ["Behind goal", "Seat · goal"],
  ["Benches", "Seat E · benches · row 6"],
  ["Upper deck", "Seat B · blue line · row 12"],
] as const;
const areas: Record<Section, string> = {
  A: "M-56 49 H12 L13 104 H-71 Z",
  B: "M14 49 H58 L71 104 H15 Z",
  C: "M60 49 H73 Q101 49 106 23 L160 38 Q147 104 73 104 Z",
  D: "M107 21 Q109 0 107 -21 L160 -36 Q166 0 160 36 Z",
  E: "M-12 -49 H73 Q101 -49 106 -23 L160 -38 Q147 -104 73 -104 H-13 Z",
  F: "M-14 -49 H-57 L-71 -104 H-15 Z",
  G: "M-59 -49 H-73 Q-101 -49 -106 -23 L-160 -38 Q-147 -104 -73 -104 Z",
  H: "M-107 -21 Q-109 0 -107 21 L-160 36 Q-166 0 -160 -36 Z",
  I: "M-58 49 H-73 Q-101 49 -106 23 L-160 38 Q-147 104 -73 104 Z",
};
function MapRink({
  active,
  pick,
}: {
  active: string;
  pick: (choice: Partial<SeatChoice>) => void;
}) {
  const seat = seatChoice(active)!;
  const eye = seatEye(active)!;
  return (
    <svg aria-hidden="true" className="seat-diagram" viewBox="-166 -108 332 216">
      {sections.map((name) => {
        const center = seatEye(seatName({ section: name, row: 8, place: 5 }))!;
        const chosen = seat.section === name;
        return (
          <g key={name}>
            <path
              data-section={name}
              data-selected={chosen}
              d={areas[name]}
              onClick={() => pick({ section: name })}
            />
            <text x={center.x} y={center.z} data-selected={chosen}>
              {name}
            </text>
          </g>
        );
      })}
      <rect x={-100} y={-42.5} width={200} height={85} rx={28} fill="#dbefff" stroke="#abc0df" />
      <g fill="none" strokeWidth="1.3" stroke="#d94d66">
        <path d="M0-42V42M-89-36V36M89-36V36" />
        <path d="M-25-42V42M25-42V42" stroke="#3a81b4" strokeWidth="2" />
        <circle r={15} stroke="#3a81b4" />
        {[-1, 1].map((k) => (
          <g key={k} transform={"scale(" + k + " 1)"}>
            <path d="M89 -6 A6 6 0 0 0 89 6Z" fill="#90cbfd" />
            <path d="M89-3H93V3H89" strokeWidth="1.6" />
            {[-22, 22].map((z) => (
              <g key={z}>
                <circle cx={69} cy={z} r={14} />
                <circle cx={69} cy={z} r={2} fill="#da485e" />
              </g>
            ))}
          </g>
        ))}
      </g>
      <rect x={-11} y={-7} rx={2} width={22} height={14} fill="#0b3654" stroke="#40dffd" />
      <path d="M-8-3H8M-7 2H-2M2 2H7" stroke="#64ecff" strokeWidth={2} />
      <path d="M-36 -46H-4M4 -46H36M-17 46H-5M5 46H17" stroke="#ffc365" strokeWidth={2.8} />
      <g pointerEvents="none">
        <circle cx={eye.x} cy={eye.z} r={5.6} stroke="#03233f" strokeWidth="1.8" fill="white" />
        <circle cx={eye.x} cy={eye.z} r={2.6} fill="#f15343" />
      </g>
    </svg>
  );
}
export function SeatPicker({ camera, choose }: { camera: string; choose: (name: string) => void }) {
  const active = seatChoice(camera) ? camera : "Seat · center";
  const choice = seatChoice(active)!;
  const pick = (patch: Partial<SeatChoice>) => choose(seatName({ ...choice, ...patch }));
  return (
    <div className="seat-picker" data-testid="seat-picker">
      <div role="group" aria-label="Good seats" className="seat-favorites">
        {goodSeats.map(([label, name]) => (
          <button
            type="button"
            key={name}
            aria-pressed={name === camera}
            onClick={(event) => {
              event.currentTarget.scrollIntoView({ block: "nearest", inline: "center" });
              choose(name);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="seat-section">
        Section
        <select
          aria-label="Section"
          value={choice.section}
          onChange={(e) => pick({ section: e.target.value as Section })}
        >
          {sections.map((s) => (
            <option key={s} value={s}>
              {s} · {seatSections[s]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Row {choice.row}
        <input
          type="range"
          aria-label="Row, front to back"
          aria-valuetext={"Row " + choice.row}
          min={1}
          max={rowCount}
          step={1}
          value={choice.row}
          onChange={(e) => pick({ row: e.target.valueAsNumber })}
        />
      </label>
      <label>
        Seat {choice.place}
        <input
          type="range"
          aria-label="Seat along the row"
          aria-valuetext={"Seat " + choice.place}
          min={1}
          max={seatsPerRow}
          step={1}
          value={choice.place}
          onChange={(e) => pick({ place: e.target.valueAsNumber })}
        />
      </label>
      <MapRink active={active} pick={pick} />
      <p>
        Drag or use the arrow keys to look around. Pinch, scroll or press plus or minus to zoom.
        Press Home to follow the puck.
      </p>
    </div>
  );
}

type BarProps = { camera: string; open: () => void; exit: () => void };
export function SeatBar({ camera, open, exit }: BarProps) {
  const bar = React.useRef<HTMLDivElement>(null);
  const [attention, setAttention] = React.useState("play");
  const canvas = () => bar.current?.closest(".arena")?.querySelector("canvas");
  React.useEffect(() => {
    const rink = bar.current?.closest(".arena");
    const update = () => setAttention(canvas()?.getAttribute("data-seat-look") ?? "play");
    update();
    rink?.addEventListener("seat-look", update);
    return () => rink?.removeEventListener("seat-look", update);
  }, [camera]);
  function look(detail: "screen" | "play") {
    canvas()?.dispatchEvent(new CustomEvent("seat-aim", { detail }));
  }
  const current = seatChoice(camera);
  if (!current) return null;
  return (
    <div
      className="seat-bar"
      ref={bar}
      role="group"
      aria-label="Your seat"
      data-testid="broadcast-seat"
      data-attention={attention}
    >
      <button
        type="button"
        title="Watch the play"
        aria-label="Watch the play"
        aria-pressed={attention === "play"}
        onClick={() => look("play")}
      >
        <Radio />
        <span>Watch the play</span>
      </button>
      <button
        type="button"
        title="Big screen"
        aria-label="Big screen"
        aria-pressed={attention === "screen"}
        onClick={() => look("screen")}
      >
        <Monitor />
        <span>Big screen</span>
      </button>
      <button type="button" title="Change seat" aria-label="Change seat" onClick={open}>
        <MapPin />
        <span>Change seat</span>
      </button>
      <button
        type="button"
        title="Return to Director"
        aria-label="Return to Director"
        onClick={exit}
      >
        <ArrowLeft />
        <span>Director</span>
      </button>
    </div>
  );
}
