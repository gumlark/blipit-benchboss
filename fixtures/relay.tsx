/** A relay meet with its own data model. Only depend on public workspace paths. */
import * as React from "react";
import { fnv1a } from "@blipit/sports-core/hash";
import { clock, Tape } from "@blipit/sports-core/playback";
import { Dialog, Order, Pick, Steps, Table, TeamBadge, Toggle } from "@blipit/sports-core/ui";
import "@blipit/sports-core/style";

export type Split = Readonly<{ runner: string; elapsed: number }>;
export function meet() {
  const tape = new Tape<Split>(2);
  const times: Split[] = [];
  return {
    tape,
    times,
    record(split: Split, finish = false) {
      times.push(split);
      tape.capture(split, finish);
      return fnv1a(JSON.stringify(times));
    },
  };
}

export function MeetSheet({ times }: { times: Split[] }) {
  const [runners, order] = React.useState(() => times.map((t) => t.runner));
  const [step, select] = React.useState(0);
  const [mode, setMode] = React.useState("Elapsed");
  const [reveal, show] = React.useState(true);
  const [closed, close] = React.useState(false);
  if (closed) return null;
  return (
    <Dialog title="Relay meet" onClose={() => close(true)}>
      <TeamBadge
        team={{
          city: "Grove",
          name: "Pines",
          crest: "Pine",
          primary: "#25744b",
          secondary: "#fafebb",
        }}
      />
      <Steps steps={["Order", "Times"]} current={step} onSelect={select} />
      {step === 0 ? (
        <Order
          items={runners}
          label={(name) => name}
          move={(a, b) => {
            const next = runners.slice();
            [next[a], next[b]] = [next[b], next[a]];
            order(next);
          }}
        />
      ) : (
        <Toggle label="Show times" value={reveal} change={show} />
      )}
      <Pick label="Display" value={mode} values={["Elapsed", "Lap"]} change={setMode} />
      {reveal && (
        <Table
          headers={["Runner", mode]}
          rows={times.map((t, i) => [
            t.runner,
            clock(t.elapsed - (mode === "Lap" && i > 0 ? times[i - 1].elapsed : 0)),
          ])}
        />
      )}
    </Dialog>
  );
}

export async function medalStand() {
  const [{ CharacterRig, Wardrobe, lightStage, recycle }, { BoxGeometry, Scene }] =
    await Promise.all([import("@blipit/sports-core/stage"), import("three")]);
  const scene = new Scene();
  lightStage(scene);
  const rig = new CharacterRig();
  const uniform = new Wardrobe();
  uniform.add(new BoxGeometry(0.35, 0.5, 0.2).translate(0, 1.2, 0), "spine_02", "#25744b");
  const vest = uniform.dress(rig);
  scene.add(vest);
  return { rig, vest, scene, dispose: () => recycle(scene) };
}

export async function commentator(render: (text: string) => void) {
  const { createNarrator } = await import("@blipit/sports-core/sound");
  const voice = createNarrator("/meet-audio/", (line) => render(line?.text ?? ""));
  voice.configure({ voice: 0, pa: 0, pack: false });
  return {
    report(split: Split, finish = false) {
      voice.say([
        {
          speaker: "play_by_play",
          parts: [split.runner, finish ? "wins!" : "passes."],
          priority: finish ? 5 : 1,
        },
      ]);
    },
    pause: voice.pause,
    dispose: voice.dispose,
  };
}
