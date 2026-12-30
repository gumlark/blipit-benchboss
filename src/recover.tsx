import * as React from "react";
import { createRoot } from "react-dom/client";
import { BackupPanel } from "@gumlark/blipit-components/game/BackupPanel/index";
import { extension, SaveFileError } from "@gumlark/blipit-saves";
import { exportProgress, reviewProgress, stageProgress } from "./backup";
import { openItems } from "./store";
import {
  tabLibrary,
  selectedLibrary,
  listLibraries,
  selectLibrary,
  originalLibrary,
} from "./librarySelection";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-700.css";
import "@blipit/sports-core/style";
import "@gumlark/blipit-components/backup.css";
import "./recover.css";

type Review = Awaited<ReturnType<typeof reviewProgress>> & { label: string };
const date = (iso: string) => new Date(iso).toLocaleString();
const count = (n: number, label: string) => n + " " + label + (n === 1 ? "" : "s");
const libraryName = ({ name, created }: { name: string; created: string }) =>
  name === originalLibrary
    ? "original library"
    : "copy from " + date(created) + " · " + name.slice(-4);

function Recovery() {
  const [busy, setBusy] = React.useState(false);
  const [pending, review] = React.useState<Review>();
  const [download, offer] = React.useState<{ href: string; filename: string }>();
  const [message, announce] = React.useState("");
  const [error, fail] = React.useState("");
  const heading = React.useRef<HTMLHeadingElement>(null);
  const file = React.useRef<HTMLInputElement>(null);
  const link = React.useRef<HTMLAnchorElement>(null);
  const failed = React.useRef<HTMLParagraphElement>(null);
  const [libraries, refresh] = React.useState(listLibraries);
  const current = libraries.find((x) => x.name === tabLibrary);
  const [switched, check] = React.useState(false);
  const lock = React.useRef(false);

  React.useEffect(() => {
    const sync = () => {
      refresh(listLibraries());
      check(selectedLibrary() !== tabLibrary);
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, []);
  React.useEffect(() => {
    if (pending) heading.current?.focus();
  }, [pending]);
  React.useEffect(() => {
    if (error) failed.current?.focus();
  }, [error]);
  React.useEffect(() => {
    if (!download) return;
    link.current?.focus();
    return () => URL.revokeObjectURL(download.href);
  }, [download]);

  async function run(note: string, task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    fail("");
    announce(note);
    try {
      await task();
    } catch (cause) {
      announce("");
      fail(
        cause instanceof DOMException
          ? "Check storage permissions and available space. The original library is unchanged."
          : cause instanceof SaveFileError ||
              (cause instanceof Error && cause.name === "Error" && cause.message.length < 300)
            ? cause.message
            : "Couldn’t complete this step. Choose a valid Bench Boss Hockey backup and check the available space.",
      );
      refresh(listLibraries());
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function prepare() {
    void run("Reading saved games…", async () => {
      offer(undefined);
      const db = await openItems(tabLibrary);
      const bytes = await exportProgress(db).finally(() => db.close());
      const href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
      offer({
        href,
        filename: "Bench-Boss-Hockey-" + new Date().toISOString().slice(0, 10) + extension,
      });
      announce("Your backup is ready. Download it to keep a copy.");
    });
  }
  function choose(picked: File) {
    void run("Checking the backup…", async () => {
      offer(undefined);
      const result = await reviewProgress(picked);
      review({ ...result, label: picked.name });
      announce("");
    });
  }
  function cancel() {
    review(undefined);
    fail("");
    announce("Restore canceled. Your games are unchanged.");
    requestAnimationFrame(() => file.current?.focus());
  }
  function open(name: string) {
    if (tabLibrary !== selectedLibrary())
      throw Error("Another tab switched libraries. Reload this page before continuing.");
    selectLibrary(name);
    location.replace("/saves");
  }
  function confirm() {
    if (!pending) return;
    void run("Writing and checking the new library…", async () => {
      if (selectedLibrary() !== tabLibrary)
        throw Error("Another tab switched libraries. Reload this page first.");
      open(await stageProgress(pending.data));
    });
  }
  return (
    <main className="recovery">
      <header>
        <a href="/">
          <img width="182" height="52" src="/logo.svg" alt="BlipIt Bench Boss Hockey home" />
        </a>
        <a href="/saves">Back to saves</a>
      </header>
      <h1>Back up or restore</h1>
      <p>
        Bench Boss Hockey is in beta. Keep your teams, leagues, saved games and career records
        together in a <strong>.blipit</strong> file. Settings and unfinished edits stay on this
        device.
      </p>
      {switched && (
        <p role="alert">
          Another tab switched libraries. <a href="/recover.html">Reload backups</a> before
          continuing.
        </p>
      )}
      <p role="status">{message}</p>
      {error && (
        <p role="alert" tabIndex={-1} ref={failed}>
          {error}
        </p>
      )}
      <BackupPanel
        busy={busy || switched}
        instructions={
          <>
            Finish saving in other tabs first. Your file can include custom player names. Keep it
            somewhere private.
          </>
        }
        accept={extension}
        fileLabel="Open a Bench Boss backup (.blipit)"
        onPrepare={prepare}
        onChoose={choose}
        download={download}
        review={
          pending
            ? {
                label: pending.label,
                created: "Made " + date(pending.created),
                summary: [
                  count(pending.data.teams.length, "team"),
                  count(pending.data.seasons.length, "season"),
                  count(pending.data.slots.length, "save"),
                  count(pending.data.history.length, "career game"),
                ].join(" · "),
                warning:
                  "This opens a separate library. Your current games stay on this device. You can switch back here at any time.",
              }
            : null
        }
        onConfirm={confirm}
        onCancel={cancel}
        reviewRef={heading}
        fileRef={file}
        downloadRef={link}
      />
      {!pending && libraries.length > 1 && (
        <section className="stack" aria-labelledby="libraries">
          <h2 id="libraries">On this device</h2>
          <p>
            Using the {current ? libraryName(current) : "selected library"}. Other open tabs keep
            their own games until reloaded.
          </p>
          {libraries
            .filter((item) => item.name !== tabLibrary)
            .map((item) => (
              <button
                key={item.name}
                type="button"
                disabled={busy || switched}
                onClick={() => void run("Switching library…", async () => open(item.name))}
              >
                Open {libraryName(item)}
              </button>
            ))}
        </section>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Recovery />);
