# @blipit/sports-core

Reusable presentation, playback, animation and audio for BlipIt games. This is a private, GPL-3.0-only Yarn workspace. Its public entry points resolve to TypeScript and CSS source. A consumer needs a TypeScript-aware bundler and compatible React 19 and Three.js dependencies. The build emits JavaScript and declarations for verification. A standalone copy of `dist/` lacks the source entry points.

## Start a consumer

Add `"@blipit/sports-core": "workspace:*"` to the consumer's dependencies. Import `@blipit/sports-core/style` once at the application boundary. It defines global styles for the document, controls, headings and dialogs, including a minimum body width of 300px. Override the custom properties after that import. Load Inter Variable and Barlow Condensed in the host app to match this workspace, or supply your own typography.

Use [the relay meet](../../fixtures/relay.tsx) for a complete example with independent runner and timing data. Each entry point can be imported separately, so a results page can use the clock without loading Three.js or opening an audio context.

| Entry point | Supplies                                                                                                                                                | The host provides                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `/ui`       | `AppHeader`, `SaveName`, `VolumeRow`, `Dialog`, `Steps`, `Order`, `TeamBadge`, `Crest`, `Pick`, `Segments`, `Toggle`, `Table`, `inkOn`, `useMediaQuery` | Routes, data, actions, icons and branding                           |
| `/style`    | Theme, responsive navigation, forms and layout classes                                                                                                  | Fonts, theme overrides and game-specific layout                     |
| `/playback` | `Tape`, `clock`, `keyAction`, `useIdleControls`, `useOutOfSight`                                                                                        | Immutable frames, highlight policy, canvas and controls             |
| `/stage`    | Venue, rigs, wardrobe, crowd, lighting, director and camera inputs                                                                                      | WebGL 2 canvas, scene, assets, poses, subjects and shot definitions |
| `/sound`    | Mixer, crowd bed, noise and effects, clip lookup, narration and captions                                                                                | User-activated audio, levels, voice catalog, event writer and cues  |
| `/studio`   | Default `StudioIntro` React component                                                                                                                   | Home path, storage key, sound URL, volume and motion preference     |
| `/hash`     | `fnv1a(text)` for reproducible seeds and non-security fingerprints                                                                                      | Stable string representation                                        |

## Navigation, saves and audio controls

```tsx
import * as React from "react";
import { AppHeader, SaveName, VolumeRow } from "@blipit/sports-core/ui";
import "@blipit/sports-core/style";

function Flag({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path fill="currentColor" d="M3 2h14l-4 4 4 4H5v8H3z" />
    </svg>
  );
}

const routes = [["/meets", "Meets", Flag]] as const;

export function MeetControls({
  path,
  go,
  save,
}: {
  path: string;
  go: (path: string) => void;
  save: (name: string) => void;
}) {
  const [name, rename] = React.useState("");
  const [volume, setVolume] = React.useState(0.5);
  return (
    <>
      <AppHeader brand={<img src="/relay.svg" alt="" />} items={routes} path={path} go={go} />
      <VolumeRow label="Announcer" value={volume} change={setVolume} />
      <SaveName value={name} change={rename} save={save} load={() => go("/saves")} />
    </>
  );
}
```

- The brand button navigates to `/`. Pass a pathname and unique `[route, label, Icon]` tuples. The longest matching route at a path boundary gets `aria-current="page"`. Optional `settings={{ icon, open }}` supplies a separate action. As space shrinks, labels collapse, then actions move into **More sections** to retain 40px controls. Escape closes the disclosure and restores focus.
- `SaveName` owns a form. Place it outside other forms. It trims the submitted name, rejects empty input and defaults to `maxLength={60}`. Omitting `load` hides the load action. The host handles storage, collisions, capacity and error reporting.
- `VolumeRow` emits levels from 0 to 1 in 0.01 steps. Its optional `sliderLabel` names the range control. Mute remembers the most recent positive level for the life of the component, falling back to 0.75. Persist preferences and forward changes to the mixer in the host.
- Mount `Dialog` conditionally and unmount it on `onClose`. `Order` emits source and destination indices from drag, two clicks or arrow keys. Check eligibility and update the collection in the caller.

## Playback and pictures

`new Tape<Frame>(45)` retains 45 frames. `capture(frame, true)` adds a highlight containing a shallow copy of the rolling array. At most 18 highlights are kept. Pass fresh immutable frames. Mutating a captured object changes all highlights that reference it. Keep live state and replay position separate.

Pass the overlay ref to `useIdleControls(ref, { held, locked, tapEndsReplay })`. Its parent is the stage and canvas taps control visibility. `held` disables the timeout, `locked` keeps controls visible and `tapEndsReplay` prevents a return-to-live gesture from also hiding controls. The hook returns `idle` and `dismissed`. `useOutOfSight(ref, active)` samples the element's center every 250ms while active. The host decides when to pause a decision or notify the user.

For a live scene, dynamically import `/stage` and create a `Venue(canvas, onError)`. Supply a `DirectorAdapter<Frame, ID, Subject>` with an automatic station, a 0–1 emphasis function and a shot function returning world-space eye, target and field of view in degrees. Optional stations support free flight, fixed shots, seats and subject tracking. `selectCamera` chooses among them before considering an insert and finally the automatic view.

Create one `CameraDirector(camera, canvas, adapter, invalidate)` per canvas. Call `show(station, frame, subjects, jump, seconds)` with a map keyed by subject ID. Use `jump=true` on a seek and elapsed seconds between frames for normal motion. Dispose the director and venue when leaving the scene. See the [relay camera tests](../../fixtures/director.test.ts) for tracking and lifecycle examples. Keep each sport's geometry, timing, camera targets and animation choices in its adapter.

## Audio and opening

Use `createMixer(context, hallSeconds)` after an audio gesture. It exposes booth, crowd, effects, music and PA inputs. Connect `createNarrator(voiceURL, onCaption)` with `narrator.connect(mixer.inputs)`. Configure voice and PA levels and whether the recorded pack is enabled. The game supplies prioritized cues to `say`. Pause with the presentation and dispose both resources on teardown. [Relay's commentator](../../fixtures/relay.tsx) demonstrates caption-only delivery.

`StudioIntro` takes `storageKey`, `soundUrl` and `volume`. Optional `home` defaults to `/` and `reduced` defaults to false. The built-in Gumlark animation skips deep links, reduced motion, prior visits and unavailable local storage. Give each game its own storage key and serve its sound asset at the supplied URL.

## Verify

From the monorepo root on Node 24 with Yarn 4.19.0, run these commands after dependency installation.

```sh
yarn workspace @blipit/sports-core build
yarn typecheck
yarn test fixtures
```

The fixture tests cover the shared interfaces without importing a game package. Browser checks remain necessary for rendering, touch, sound and device storage. See [the source and adoption audit](../../docs/shared-audit.md) for provenance, asset notices, limitations and the remaining Legends migration work.
