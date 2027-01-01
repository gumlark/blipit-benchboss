import * as React from "react";
import { type Player } from "@blipit/league";
import { playerFile, portable, readPlayerFile } from "./playerFile";

export function ExportPlayer({ player }: { player: Player }) {
  const valid = portable(player);
  return (
    <>
      <button
        disabled={!valid}
        onClick={() => {
          const link = document.createElement("a");
          link.href = URL.createObjectURL(
            new Blob([playerFile(player)], { type: "application/json" }),
          );
          link.download = "bench-boss-" + player.number + ".json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 10000);
        }}
      >
        Export player
      </button>
      {!valid && <small>Check the name, number and ratings before exporting.</small>}
    </>
  );
}

export function ImportPlayer({
  disabled,
  add,
  newId,
}: {
  disabled: boolean;
  add: (player: Player) => void;
  newId: () => string;
}) {
  const file = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const current = React.useRef({ add, disabled });
  React.useLayoutEffect(() => {
    current.current = { add, disabled };
  });
  return (
    <>
      <input
        type="file"
        hidden
        accept=".json,application/json"
        aria-label="Player file"
        ref={file}
        onChange={async (e) => {
          const input = e.currentTarget,
            selected = input.files?.[0];
          input.value = "";
          if (!selected) return;
          setPending(true);
          setError("");
          try {
            if (selected.size > 16384) throw Error();
            const player = readPlayerFile(await selected.text(), newId());
            if (file.current === input && !current.current.disabled) current.current.add(player);
          } catch {
            setError(
              "Choose a valid Bench Boss player JSON file up to 16 KB. Check the name, number and rating limits.",
            );
          } finally {
            setPending(false);
          }
        }}
      />
      <button disabled={disabled || pending} onClick={() => file.current?.click()}>
        Import player
      </button>
      {error && (
        <span role="alert" className="club-warn">
          {error}
        </span>
      )}
    </>
  );
}
