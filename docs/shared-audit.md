# Shared platform audit

## Core 0.5.0 follow-up

The [updated consumer inventory](shared-interface.md) supersedes the original UI import counts below. The published components supply the game theme, navigation, career card, dialogs, controls and studio intro. The game imports TV behavior from the TV package. The former local idle and shortcut implementations have been removed.

`fixtures/core-imports.integration.test.ts` enforces declared React, Three.js and `@gumlark/blipit-components` imports in the local workspace. `fixtures/core-consumer.integration.test.ts` exercises a second host's nested routes and baseball rows. The [relay example](../fixtures/relay.tsx) continues to supply separate timing data. No hockey engine or club references are required by either consumer.

## Original local workspace audit

The reference is `gumlark/blipit-legends` at `1c3832f0ce59842c7b61b225787442f6e1cbc9e8`. This review compared local source and asset files, compiled the package and exercised it in a second consumer. No changes were made to Legends.

## Verification and consumers

See the [package guide](../packages/sports-core/README.md) for workspace installation, public APIs, examples and integration limits. Verification used Node 24.24.0 and Yarn 4.19.0 in this workspace. The December 25 follow-up checked the package and root TypeScript projects and ran 19 neutral consumer tests. The runtime source boundary passed after one host-specific route alias moved out of the shared header.

### Independent boundary check

I scanned the imports of all 45 production TypeScript modules with the TypeScript preprocessor. No source import left the package except React, Three.js and Three.js addons. A second check used esbuild in memory with React and Three.js external. Each of the seven public subpaths bundled for the browser without any game source. The following counts exclude the virtual entry module and include the stylesheet import. Some modules serve multiple exports.

| Subpath     | Package inputs | Ice source files importing it |
| ----------- | -------------: | ----------------------------: |
| `/hash`     |              1 |                             3 |
| `/ui`       |              6 |                            19 |
| `/stage`    |             19 |                            17 |
| `/sound`    |             12 |                             3 |
| `/playback` |              3 |                             8 |
| `/studio`   |              6 |                             2 |
| `/style`    |              2 |                             1 |

There were 43 distinct application and workspace consumer files under `src` and `packages`, excluding tests, sports-core itself and build output. Static imports cannot detect embedded routing assumptions. The original `AppHeader` mapped every `/game/league/…` to `/leagues`, overriding a host route with a more specific match. Ice now supplies that alias at the application boundary. The [third fixture](../fixtures/core-consumer.integration.test.ts) checks a host that owns both paths and a baseball card with zero at bats, two seasons, a career total and an extra statistic. It uses only the public UI API for rendering.

### Consumer examples

| Public subpath  | Shared responsibility                                                                                                                                          | Evidence in this workspace                                                                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/hash`         | Stable FNV-1a fingerprints for seed and identifier use                                                                                                         | League and engine, relay split history                                                                                                                                                              |
| `/ui`, `/style` | Navigation and overflow, controlled save and volume forms, steps, dialogs, badges, ordering, inputs, tables, foreground contrast, layout and responsive tokens | `src/main.tsx` uses `AppHeader` and six `VolumeRow` controls. `src/Game.tsx` mounts `SaveName`. Clubs, coaching and seasons use shared controls. Relay supplies its own flag icons and runner list. |
| `/playback`     | Clock, shortcut filtering, tape, idle controls and visibility checks                                                                                           | Game snapshots and prompt visibility, TV overlay, season advance and relay finish highlights                                                                                                        |
| `/sound`        | Mixer, crowd bed, noise and effects, caption timing, recorded and local voice playback                                                                         | Broadcast and arena sound, relay caption scheduling with interruptions and missing clip coverage                                                                                                    |
| `/stage`        | Scene lifecycle, camera selection, actor tracking, view filters, look and free controls, lighting, rigs, wardrobe, faces, crowd, solver and resource disposal  | `packages/scene3d/src/director.ts` adapts the rink to the shared director. Relay exercises independent runners, rigs and camera inputs.                                                             |
| `/studio`       | Default Gumlark intro with caller-supplied storage key, home path, sound URL, volume and motion preference                                                     | `src/main.tsx` supplies application preferences and its own key. The relay tests check the browser-only import.                                                                                     |

- [Relay fixture](../fixtures/relay.tsx) and [11 consumer tests](../fixtures/relay.integration.test.ts) use the package's public paths without importing the engine, league, app, broadcast or arena. They include server-rendered forms, immutable capture history, offline captions, missing names, an outfit in a headless Three.js scene and frame resolution recovery.
- [Five director tests](../fixtures/director.integration.test.ts) exercise station precedence, inserts, seeks, framing, input handoff and disposal. The runner camera test uses a Three.js perspective camera and simulated browser inputs. It does not produce a WebGL image.
- A temporary Chromium harness measured the relay header at widths 300, 320, 340, 360, 375, 390, 680, 800, 900, 1024 and 1360px. All fit without horizontal scrolling. Five sections and settings fit directly from 360px in that fixture. Narrower widths exposed the remaining routes in **More sections**. Keyboard dismissal, outside click, save on Enter, whitespace rejection, slider arrows and mute restoration worked. Actual fit depends on brand and item count.
- The production game preview then passed six setup, audio and manager journey checks across 1360px desktop and 390px touch profiles. Phone captures were inspected with the game wordmark, settings and save controls. These browser observations came from an earlier run. The follow-up used source checks, in-memory bundles and Vitest.

## Mapping to Legends

The left column is relative to `packages/sports-core/src`. The right column is relative to the pinned Legends checkout. “Adapted” indicates structural or API changes. “New” indicates a replacement or extension. The same feature name alone does not establish shared code.

| Module                                                | Origin and changes                                                                                                                                                                       |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hash.ts`, `media.ts`                                 | `packages/league/src/base/hash.ts`, `src/shared/hooks/useMediaQuery.ts`                                                                                                                  |
| `ink.ts`                                              | `packages/scene3d/src/renderer/ink.ts`, foreground selection with formatting changes                                                                                                     |
| `useIdleControls.ts`, `useOutOfSight.ts`              | `packages/broadcast/src/components/{useIdleControls,useOutOfSight}.ts`, browser hooks with formatting changes                                                                            |
| `studio/*`                                            | `src/shared/components/StudioIntro/*`, adapted integration, visibility, drawing and sound                                                                                                |
| `mixer.ts`, `variety.ts`, `types.ts`                  | `packages/broadcast/src/audio/{mixer,variety,types}.ts`, including a narrowed channel type and local hash import                                                                         |
| `sound/{bed,dsp}.ts`                                  | `packages/broadcast/src/audio/{crowd/bed,effects/dsp}.ts`                                                                                                                                |
| `sound/{device,pausable,playback}.ts`                 | `packages/broadcast/src/booth/voice/{deviceEngine,pausable,playback}.ts`, adapted voice selection                                                                                        |
| `sound/{types,library,scheduler}.ts`                  | Adapted booth types, timing estimate in `packages/broadcast/src/booth/writer/words.ts`, recorded clip handling in `booth/recorded` and new scheduling policy                             |
| `stage/{skeleton,skeletonRest.json,types,solver,vec}` | `packages/scene3d/src/motion`, preserving local skeletal coordinates and two-bone inverse kinematics                                                                                     |
| `stage/{FreeCamera,LookControls,FrameGovernor}.ts`    | `packages/scene3d/src/renderer/{cameras/FreeCamera,seat/LookControls,scene/FrameGovernor}.ts`, adapted camera limits                                                                     |
| `stage/{scenery,unpack,crowd,spectators}.ts`          | `packages/scene3d/src/renderer/ballpark/{variety,crowd/*}`, adapted seating, unpacking and draw paths                                                                                    |
| `stage/{faces,rig}.ts`                                | Adapted `packages/scene3d/src/renderer/characters/{assets,head,rig}.ts` with new outfit batching                                                                                         |
| `ui.tsx`, `controls.tsx`, `style.css`, `crests.ts`    | New controlled UI, navigation, styling and SVG paths. Dialog design draws on `src/shared/components/ModalShell`.                                                                         |
| `CareerCard.tsx`, `card.css`                          | Adapted `src/features/careerStats/components/CareerCard/{index.tsx,StatTable.tsx,styles.ts}`. The host supplies its own role text, badge, preformatted row values, chosen key and facts. |
| `stage/Director.ts`                                   | New generic director extracted from the hockey adapter. It reuses the adapted Legends input controls and delegates sport-specific shot selection and targeting to the consumer.          |
| `playback.ts`, `stage/venue.ts`, subpath barrels      | New generic controls, time buffer and scene lifecycle                                                                                                                                    |

The rest skeleton JSON matched byte for byte. Twelve additional files matched after removing whitespace and normalizing quotes in the source comparison. This helps identify provenance but cannot prove semantic equivalence. The three Legends career card source files also matched byte for byte between the reference and local checkouts at `2497ab30` and `00d250f2`.

The workspace declares GPL-3.0-only. SHA-256 comparisons matched 95 of the 96 files under `public/people` to files in `packages/scene3d/public/broadcast`, including both Microsoft Rocketbox MIT notices. The 95 matches totaled 5,592,341 bytes. The remaining file, `fans/repaired.bin`, is a derived spectator index produced by the [repair script](../scripts/athletes/repair-fans.mjs). Preserve [the face notice](../public/people/LICENSE-rocketbox.txt) and [the crowd notice](../public/people/fans/LICENSE.txt) with the assets. The sound in `public/big-chew.mp3` matched the reference studio sound byte for byte. This check covers the reused files named here. Voice generation and distribution are covered separately in [audio](audio.md).

## Constraints for another consumer

- **Build and tests**. The private package exports TypeScript and CSS. It inherits the root TypeScript config, including Node and Vitest globals. Its build includes one test module, `stage/spectators.test.ts`, which reads the host's `public/people/fans` directory. A standalone distribution needs its own build config, an explicit exported layout and separate asset tests. The pinned Legends React 19.2 and Three.js 0.188 requirements overlap the package ranges.
- **Career cards**. The public `CareerCard` expects a numeric shirt number, a valid selected key and one value per column. Legends permits a missing number and supports a custom table caption. Legends also folds more than eight seasons to the last five, with an exception for a selected older row. A host wrapper or an API change must retain those options. On narrow screens the shared card needs a selected row to expose the extra columns. `src/PlayerSheet.tsx` supplies hockey roles, goalie and skater columns, facts and totals.
- **Stage**. Crowd coloring indexes two palettes, visitors and home, even though the parameter accepts any array. Provide both. The high-detail crowd expects a version 6 archive and face and cloth sheets at the supplied URL. The camera uses Three.js layer 1 for overhead obstructions and the `seat-aim` and `seat-look` canvas events. Host adapters should reserve those names and layer. Seats and free camera limits use host world coordinates.
- **Presentation**. The stylesheet sets global control styles and a 300px body minimum. The opening animation contains Gumlark artwork. Booth cues support three announcer roles. Other identities or additional announcers need their own adapters.

## Adoption and remaining boundaries

1. Keep the current Legends app intact until the shared package is available in its workspace. Add it as a dependency, retain the GPL notices and lock aligned React and Three.js versions. Verify a first consumer using `/hash` or `/playback`.
2. Add the token stylesheet in a test route and compare keyboard focus, native modal behavior, mobile widths and existing CSS before switching global styles. Map app-specific names and artwork into team badge fields. Supply a custom crest renderer if the badge catalog differs.
3. Adapt the Legends writer to the cue schema and provide its own recording URLs. Keep language and rules in the game package. Check complete calls, delayed announcements, pause and missing assets.
4. Feed the body solver actor-local positions in meters, facing positive Z, Y up. Provide the sport's own motion and clothing. Adapt seating coordinates, camera targets and replay capture separately. Dispose the scene on route changes.
5. Compare the old and new behavior in each affected route before retiring any duplicate code. The relay fixture establishes independent consumption. A Legends migration has not been run.

At audit time non-relative imports in sports-core resolved only to React, Three.js or its addons. The navigation component delegates routing to the app. The save form names a slot and the host owns persistence, validation and failure recovery. The volume control emits levels and the host maps them to mixer channels. The shared replay buffer and visibility hooks leave replay selection, timeline UI, TV graphics, shortcuts and decisions to the app. Camera input, station selection and interpolation are shared. The rink adapter still computes station lists, subject availability, individual shots and cutaway conditions. The studio intro has configurable inputs but draws the Gumlark identity.

There is no packaged independent release or migrated Legends checkout in this audit. The checked relay is a test fixture. Its tests do not establish perceptual audio quality, full browser compatibility, WebGL performance, offline installation or visual parity across games.

## Seat magnification and highlights

The shared stage now uses the closeUp model from gumlark/blipit-legends 2497ab30e, packages/scene3d/src/renderer/seat/closeUp.ts. It carries the 1.4× lean and 2.8×–8× optics into both keyboard and touch input. The stage omits simulated hand shake. The eyepiece in shared style.css adapts the Legends broadcast Binoculars gradient to the canvas so all overlay controls remain usable. The shared tape also accepts a post-roll frame count. Ice supplies the hockey-specific finish timing, historical score, skater names and clock in its own presentation layer.
