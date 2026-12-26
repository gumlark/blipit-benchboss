import type { MouseEvent, ReactNode } from "react";
import { CircleHelp, MessageSquarePlus } from "lucide-react";
import { version } from "../package.json";

/** Home footer from the Legends broadcast refresh, with local help, feedback and update routes. */
export function Footer({ go, update }: { go: (to: string) => void; update?: ReactNode }) {
  const follow = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return;
    event.preventDefault();
    go(event.currentTarget.pathname);
  };
  return (
    <footer className="wrap game-footer">
      <div>
        <a href="https://gumlark.com/?utm_source=blipit" target="_blank" rel="noopener noreferrer">
          A Gumlark game
        </a>
        <a href="/help/whats-new" onClick={follow}>
          Version {version}
        </a>
        {update}
      </div>
      <div>
        <a href="/credits" onClick={follow}>
          Credits
        </a>
        <a href="/contact" onClick={follow}>
          Contact
        </a>
        <a href="/help" onClick={follow}>
          <CircleHelp size={17} aria-hidden /> How to Play
        </a>
        <a
          href="https://github.com/gumlark/blipit-dynasty/issues/new"
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            if (!navigator.onLine) {
              event.preventDefault();
              go("/contact");
            }
          }}
        >
          <MessageSquarePlus size={17} aria-hidden /> Report a bug or idea
        </a>
      </div>
    </footer>
  );
}
