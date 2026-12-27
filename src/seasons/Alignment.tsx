import { DivisionStyles as D, SecondaryButton } from "@gumlark/blipit-components/game";
import * as React from "react";
import { ArrowLeftRight, Check, Dices, Pencil } from "lucide-react";
import { Crest } from "@blipit/sports-core/ui";
import type { Team } from "@blipit/league";
import { clubName } from "./shared";

type Names = { conferences: string[]; divisions: string[] };
type Editor = {
  rename: (names: Partial<Names>) => void;
  reorder: (a: number, b: number) => void;
  redraw: () => void;
  invalid?: string;
};
type Props = Names & {
  clubs: Team[];
  editor?: Editor;
  managed?: string;
  manage?: (id: string) => void;
};

function GroupName({
  kind,
  index,
  labels,
  edit,
}: {
  kind: "Conference" | "Division";
  index: number;
  labels: string[];
  edit?: Editor;
}) {
  const Input = kind === "Conference" ? D.LeagueNameInput : D.NameInput;
  const label = kind + " " + (index + 1),
    value = labels[index];
  if (!edit)
    return (
      <strong className="alignment-heading" title={value}>
        {value}
      </strong>
    );
  return (
    <label className="alignment-name">
      <Input
        aria-label={label}
        value={value}
        maxLength={25}
        placeholder={label}
        aria-invalid={edit.invalid === label || undefined}
        aria-describedby={edit.invalid === label ? "setup-error" : undefined}
        onChange={(event) => {
          const names = labels.map((v, i) => (i === index ? event.currentTarget.value : v));
          edit.rename(kind === "Conference" ? { conferences: names } : { divisions: names });
        }}
      />
      <Pencil aria-hidden="true" size={13} />
    </label>
  );
}

/** Positions stay fixed as clubs move. Keyboard focus follows the active slot. */
export function Alignment({ clubs, editor, managed, manage, conferences, divisions }: Props) {
  const [picked, select] = React.useState(-1);
  const [announcement, say] = React.useState("");
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const tools = React.useRef<HTMLDivElement>(null);
  const board = React.useRef<HTMLDivElement>(null);
  const editing = !!editor;
  React.useLayoutEffect(() => {
    const bar = tools.current;
    const grid = board.current;
    if (!bar || !grid) return;
    const scroller = scrollPanel(grid);
    // Swap messages can take several lines at large text sizes. Reserve the
    // actual height, and let the bar scroll away if little space remains.
    const measure = () => {
      const height = bar.offsetHeight;
      const tooTall = height > (scroller?.clientHeight || window.innerHeight) / 3;
      bar.toggleAttribute("data-too-tall", tooTall);
      grid.style.setProperty("--draw-height", tooTall ? "0px" : height + "px");
      if (document.activeElement instanceof HTMLElement && grid.contains(document.activeElement)) {
        reveal(document.activeElement);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    if (scroller) observer.observe(scroller);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      grid.style.removeProperty("--draw-height");
    };
  }, [editing]);
  const cancel = () => {
    select(-1);
    say("Selection cleared.");
  };
  const activate = (index: number) => {
    if (!editor) {
      manage?.(managed === clubs[index].id ? "" : clubs[index].id);
      return;
    }
    if (index === picked) {
      cancel();
      return;
    }
    if (picked === -1) {
      select(index);
      say("");
      return;
    }
    editor.reorder(picked, index);
    say(clubs[picked].name + " and " + clubs[index].name + " traded places.");
    select(-1);
  };
  const move = (event: React.KeyboardEvent, index: number) => {
    // Wrapped headings in Review can put neighboring columns at different heights.
    const columns = new Set([0, 4, 8, 12].map((i) => refs.current[i]?.getBoundingClientRect().left))
      .size;
    const col = Math.floor(index / 4) % columns;
    const row = (index % 4) + 4 * Math.floor(index / (columns * 4));
    const cell = (x: number, y: number) => Math.floor(y / 4) * columns * 4 + x * 4 + (y % 4);
    const target: Record<string, number> = {
      ArrowUp: cell(col, Math.max(0, row - 1)),
      ArrowDown: cell(col, Math.min(16 / columns - 1, row + 1)),
      ArrowLeft: cell(Math.max(0, col - 1), row),
      ArrowRight: cell(Math.min(columns - 1, col + 1), row),
      Home: 0,
      End: 15,
    };
    if (event.key === "Escape" && editor && picked >= 0) {
      event.preventDefault();
      cancel();
      return;
    }
    if (Object.hasOwn(target, event.key)) {
      event.preventDefault();
      refs.current[target[event.key]]?.focus();
    }
  };
  const selected = clubs[picked];
  return (
    <section className="alignment" aria-label={editor ? "Division assignment" : "League alignment"}>
      {editor && (
        <D.DrawHeader ref={tools} className="alignment-tools">
          <D.SwapStatus role="status" aria-live="polite">
            <ArrowLeftRight aria-hidden="true" size={18} />
            <span>
              {selected
                ? "Swap " + selected.name + " with…"
                : announcement || "Select two clubs to swap."}
            </span>
          </D.SwapStatus>
          {selected ? (
            <SecondaryButton
              onClick={() => {
                refs.current[picked]?.focus();
                cancel();
              }}
            >
              Cancel swap
            </SecondaryButton>
          ) : (
            <SecondaryButton
              onClick={() => {
                editor.redraw();
                say("New draw. Select two clubs to swap.");
              }}
            >
              <Dices size={16} aria-hidden="true" />
              Draw again
            </SecondaryButton>
          )}
        </D.DrawHeader>
      )}
      <D.LeagueGrid
        ref={board}
        className="alignment-board"
        onFocus={(event) => reveal(event.target)}
      >
        {[0, 1].map((c) => (
          <D.LeagueBlock
            as="section"
            key={c}
            className="alignment-side"
            aria-label={(conferences[c] || String(c + 1)) + " conference"}
          >
            <GroupName kind="Conference" labels={conferences} index={c} edit={editor} />
            {[c * 2, c * 2 + 1].map((d) => (
              <D.DivisionBlock key={d} className="alignment-group">
                <GroupName kind="Division" labels={divisions} index={d} edit={editor} />
                {clubs.slice(4 * d, 4 * d + 4).map((club, i) => {
                  const index = d * 4 + i;
                  const pressed = editor ? picked === index : managed === club.id;
                  const name = clubName(club);
                  return (
                    <D.SwapTeamButton
                      className="season-club alignment-club"
                      type="button"
                      key={index}
                      ref={(button) => {
                        refs.current[index] = button;
                      }}
                      aria-description={conferences[c] + " · " + divisions[d]}
                      title={name + " · " + conferences[c] + " / " + divisions[d]}
                      aria-pressed={pressed}
                      onClick={() => activate(index)}
                      onKeyDown={(event) => move(event, index)}
                    >
                      <Crest
                        name={club.crest}
                        primary={club.primary}
                        secondary={club.secondary}
                        size={30}
                      />
                      <span>
                        {club.city && <small>{club.city} </small>}
                        <b>{club.name}</b>
                      </span>
                      {pressed &&
                        (editor ? (
                          <ArrowLeftRight size={16} aria-hidden="true" />
                        ) : (
                          <Check size={16} aria-hidden="true" />
                        ))}
                    </D.SwapTeamButton>
                  );
                })}
              </D.DivisionBlock>
            ))}
          </D.LeagueBlock>
        ))}
      </D.LeagueGrid>
    </section>
  );
}

// Core keeps the actions outside the wizard scroller. Measure the available
// room there, including when the footer wraps at a larger text size.
function scrollPanel(element: HTMLElement) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === "auto" || overflow === "scroll") return node;
  }
}

function reveal(control: HTMLElement) {
  control.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const scroller = scrollPanel(control);
  const bounds = scroller?.getBoundingClientRect();
  const panel = control.closest(".alignment");
  const bar = panel?.querySelector(".alignment-tools:not([data-too-tall])");
  const top = Math.max(bounds?.top ?? 0, bar?.getBoundingClientRect().bottom ?? 0) + 5;
  const bottom = Math.min(bounds?.bottom ?? window.innerHeight, window.innerHeight) - 5;
  const rect = control.getBoundingClientRect();
  const delta =
    rect.top < top ? Math.floor(rect.top - top) : Math.max(0, Math.ceil(rect.bottom - bottom));
  if (delta) (scroller ?? window).scrollBy({ top: delta, behavior: "instant" });

  // Only the site header scrolls with the document.
  const header = document.querySelector(".sports-header");
  const missing =
    (header?.getBoundingClientRect().bottom ?? 0) + 5 - control.getBoundingClientRect().top;
  if (missing > 0) window.scrollBy({ top: -Math.ceil(missing), behavior: "instant" });
}
