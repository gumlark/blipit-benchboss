# Shared platform audit

The reference is `gumlark/blipit-legends` at `1c3832f0ce59842c7b61b225787442f6e1cbc9e8`. This review compared local source and asset files, compiled the package and exercised it in a second consumer. No changes were made to Legends.

## Consume the package

Use `@blipit/sports-core` as a private Yarn workspace. Its subpath exports point to TypeScript and CSS source. A consumer needs a TypeScript-aware bundler, React 19, Three.js, a DOM for the UI and WebGL 2 for a live scene. Three.js can stay behind a dynamic import. The library build emits JavaScript and declarations for checking the package. The active exports expect the source tree, so copying only `dist` into another app will fail.

From the Ice checkout with Node 24 and Yarn 4.19.0, run `yarn install --immutable`, `yarn workspace @blipit/sports-core build`, `yarn typecheck` and `yarn test fixtures`. The [relay meet](../fixtures/relay.tsx) uses its own runners and timing model. Its [six tests](../fixtures/relay.test.ts) exercise every exported path, including an import check for the browser-only studio entry. They passed in Vitest. The test scene binds an outfit and disposes real Three.js resources in Node. Rendering a WebGL frame and listening to real audio require browser checks.

| Public subpath | Responsibility                                                                                                                                | Ice consumers                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `/hash`        | `fnv1a(text)` for stable, non-security fingerprints                                                                                           | Engine seeds and league identifiers                                            |
| `/ui`          | `Dialog`, `Steps`, `Order`, `TeamBadge`, `Crest`, `Pick`, `Segments`, `Toggle`, `Table`, responsive `useMediaQuery`                           | Main app, team editor, bench ordering, season setup, records and game controls |
| `/style`       | Theme tokens, responsive building blocks, inputs, native dialogs and tables                                                                   | Main app shell and editor                                                      |
| `/playback`    | `clock`, `keyAction`, `Tape<T>` with bounded rolling frames and independent highlights                                                        | Match controls, replays, stats and season advance                              |
| `/sound`       | `createNarrator`, clips and device fallback, abortable timing, caption callback, channel mixer, crowd bed and sound synthesis helpers         | Broadcast writer, arena effects and booth                                      |
| `/stage`       | `Venue`, `FrameGovernor`, cameras, look controls, lighting, resource disposal, art textures, faces, spectators, rig, wardrobe and pose solver | Arena, rink, people, equipment, skating and player portrait                    |
| `/studio`      | Default React studio intro with home, reduced motion and storage checks                                                                       | Main app                                                                       |

### Adapter examples

```tsx
import { Tape } from "@blipit/sports-core/playback";
import { TeamBadge } from "@blipit/sports-core/ui";
import "@blipit/sports-core/style";

const history = new Tape<Readonly<{ elapsed: number }>>(60);
history.capture({ elapsed: 62 }, true);
const badge = (
  <TeamBadge
    team={{
      city: "Grove",
      name: "Pines",
      crest: "Pine",
      primary: "#25744b",
      secondary: "#fafebb",
    }}
  />
);
```

Pass a fresh immutable object to each capture. A tape copies the array of frames and keeps references to the frame objects. A live game object mutated in place would corrupt earlier highlights. Use module-specific imports so a scoreboard can render without starting a renderer or audio context.

```ts
const { createNarrator } = await import("@blipit/sports-core/sound");
const booth = createNarrator("/voices/", (line) => displayCaption(line?.text ?? ""));
booth.configure({ voice: 0, pa: 0, pack: false });
booth.say([{ speaker: "play_by_play", parts: ["Ruth", "wins!"], priority: 5 }]);
// On unmount
booth.dispose();
```

For audible playback, create the mixer with an unlocked Web Audio context. Connect `booth.connect(mixer.inputs)`, turn up the matching channels, configure voice volume and supply the consumer's own clip manifest. Route `booth.pause(true)` from an actual presentation pause. A sport adapter writes cues, chooses priorities and decides which events belong in a highlight.

## Mapping to Legends

The left column is relative to `packages/sports-core/src`. The right column is relative to the pinned Legends checkout. “Adapted” indicates structural or API changes. “New” indicates a replacement or extension. The same feature name alone does not establish shared code.

| Module                                                | Origin and changes                                                                                                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `hash.ts`, `media.ts`                                 | `packages/league/src/base/hash.ts`, `src/shared/hooks/useMediaQuery.ts`                                                                                      |
| `studio/*`                                            | `src/shared/components/StudioIntro/*`, adapted integration, visibility, drawing and sound                                                                    |
| `mixer.ts`, `variety.ts`, `types.ts`                  | `packages/broadcast/src/audio/{mixer,variety,types}.ts`, including a narrowed channel type and local hash import                                             |
| `sound/{bed,dsp}.ts`                                  | `packages/broadcast/src/audio/{crowd/bed,effects/dsp}.ts`                                                                                                    |
| `sound/{device,pausable,playback}.ts`                 | `packages/broadcast/src/booth/voice/{deviceEngine,pausable,playback}.ts`, adapted voice selection                                                            |
| `sound/{types,library,scheduler}.ts`                  | Adapted booth types, timing estimate in `packages/broadcast/src/booth/writer/words.ts`, recorded clip handling in `booth/recorded` and new scheduling policy |
| `stage/{skeleton,skeletonRest.json,types,solver,vec}` | `packages/scene3d/src/motion`, preserving local skeletal coordinates and two-bone inverse kinematics                                                         |
| `stage/{FreeCamera,LookControls,FrameGovernor}.ts`    | `packages/scene3d/src/renderer/{cameras/FreeCamera,seat/LookControls,scene/FrameGovernor}.ts`, adapted camera limits                                         |
| `stage/{scenery,unpack,crowd,spectators}.ts`          | `packages/scene3d/src/renderer/ballpark/{variety,crowd/*}`, adapted seating, unpacking and draw paths                                                        |
| `stage/{faces,rig}.ts`                                | Adapted `packages/scene3d/src/renderer/characters/{assets,head,rig}.ts` with new outfit batching                                                             |
| `ui.tsx`, `style.css`, `crests.ts`                    | New controls, styling and SVG paths. Dialog design draws on `src/shared/components/ModalShell`                                                               |
| `playback.ts`, `stage/venue.ts`, subpath barrels      | New generic controls, time buffer and scene lifecycle                                                                                                        |

The code is GPL-3.0-only. Byte comparisons matched all 29 files under `public/people` to files in `packages/scene3d/public/broadcast`, including both Microsoft Rocketbox MIT notices. Preserve [the face notice](../public/people/LICENSE-rocketbox.txt) and [the crowd notice](../public/people/fans/LICENSE.txt) with the assets. The sound in `public/big-chew.mp3` matched the reference studio sound byte for byte. This check covers the reused files named here. Voice generation and distribution are covered separately in [audio](audio.md).

## Adoption and remaining boundaries

1. Keep the current Legends app intact until the shared package is available in its workspace. Add it as a dependency, retain the GPL notices and lock aligned React and Three.js versions. Verify a first consumer using `/hash` or `/playback`.
2. Add the token stylesheet in a test route and compare keyboard focus, native modal behavior, mobile widths and existing CSS before switching global styles. Map app-specific names and artwork into team badge fields. Supply a custom crest renderer if the badge catalog differs.
3. Adapt the Legends writer to the cue schema and provide its own recording URLs. Keep language and rules in the game package. Check complete calls, delayed announcements, pause and missing assets.
4. Feed the body solver actor-local positions in meters, facing positive Z, Y up. Provide the sport's own motion and clothing. Adapt seating coordinates, camera targets and replay capture separately. Dispose the scene on route changes.
5. Compare the old and new behavior in each affected route before retiring any duplicate code. The relay fixture establishes independent consumption. A Legends migration has not been run.

At audit time all non-relative imports under sports-core resolved to React or Three.js. No game package was required by the relay. Shared controls do not by themselves implement navigation, persistence or the editor's validation rules. Ice owns those flows. Camera targeting and the broadcast shot sequence live in scene3d. The replay tape is shared, while its controls live in the app. The studio entry initially hardcoded an Ice storage key and a root-relative MP3 path. Keep these configurable before using the intro across different game origins or base paths.
