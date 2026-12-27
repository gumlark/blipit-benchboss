import * as React from "react";
import { Binoculars, SeatPicker as TvSeats, type Seat } from "@gumlark/blipit-tv";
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
const sectionOptions = sections.map((key, id) => ({ id, name: key + " · " + seatSections[key] }));
const steps = { rows: rowCount - 1, places: seatsPerRow - 1 };
// The shared picker uses fractions along a row and up the stand. Only this
// boundary converts them to the rink's lettered sections and one-based seats.
function toTv({ section, row, place }: SeatChoice): Seat {
  return {
    section: sections.indexOf(section),
    row: (row - 1) / steps.rows,
    place: (place - 1) / steps.places,
  };
}
const favorites = [
  ["Center ice", "Seat · center"],
  ["By the glass", "Seat A · center · row 1"],
  ["Corner", "Seat · corner"],
  ["Behind goal", "Seat · goal"],
  ["Benches", "Seat E · benches · row 6"],
  ["Upper deck", "Seat B · blue line · row 12"],
].map(([label, camera]) => ({ label, camera, seat: toTv(seatChoice(camera)!) }));

function cameraFor(seat: Seat): string {
  // The picker passes a favorite directly, but creates a new seat for each
  // individual adjustment. The three original named views have custom eyes.
  const favorite = favorites.find((f) => f.seat === seat);
  if (favorite) return favorite.camera;
  return seatName({
    section: sections[seat.section],
    row: Math.round(seat.row * steps.rows) + 1,
    place: Math.round(seat.place * steps.places) + 1,
  });
}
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
    <div
      className="seat-picker"
      onClick={(event) => {
        if (event.target instanceof HTMLButtonElement)
          event.target.scrollIntoView({ block: "nearest", inline: "center" });
      }}
    >
      <TvSeats
        sections={sectionOptions}
        seat={toTv(choice)}
        steps={steps}
        favorites={favorites}
        rowNumber={choice.row}
        rowText={`Row ${choice.row} of ${rowCount}`}
        seatText={`Seat ${choice.place} of ${seatsPerRow}`}
        onChoose={(next) => choose(cameraFor(next))}
        hint={<span aria-hidden="true">Section</span>}
      >
        <MapRink active={active} pick={pick} />
        <p>
          Drag or use the arrow keys to look around. Pinch, scroll or press plus or minus to zoom.
          Zoom further to raise binoculars. Press Home to follow the puck.
        </p>
      </TvSeats>
    </div>
  );
}

/** Keep the eyepiece below the score and captions, including while the menu is open. */
export function SeatBinoculars({ arena }: { arena: React.RefObject<HTMLElement | null> }) {
  const view = React.useMemo(
    () => ({
      binoculars: () => !!arena.current?.querySelector('canvas[data-binoculars="true"]'),
      subscribe(listener: () => void) {
        const observer = new MutationObserver(listener);
        if (arena.current)
          observer.observe(arena.current, { subtree: true, attributeFilter: ["data-binoculars"] });
        return () => observer.disconnect();
      },
    }),
    [arena],
  );
  return <Binoculars view={view} />;
}

// The rink's live gaze controls also provide a way out of the seat camera.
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
        onClick={() => {
          // This whole group disappears on exit. Keep keyboard focus in the transport.
          bar.current
            ?.closest(".broadcast-controls")
            ?.querySelector<HTMLButtonElement>('button[aria-label="More"]')
            ?.focus({ preventScroll: true });
          exit();
        }}
      >
        <ArrowLeft />
        <span>Director</span>
      </button>
    </div>
  );
}
