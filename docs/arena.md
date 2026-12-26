# Rink and player rendering

The renderer consumes Frame in feet. X runs along the 200 ft rink, Y spans its 85 ft width, and Z measures puck height. The rounded boards use a 28 ft radius. The goal planes are 11 ft from the ends. The rendering convention maps (x, y, z) to Three.js (x, z, y). Avatars work in metres until mounted in the venue. The character's own forward is positive Z. Active player IDs address the two frozen game rosters, with the away team first.

## Operating the show

- Director holds the broadcast side, leads moving play, opens up over center and narrows the shot by the net. Reduced motion changes Director to Wide. Wide and Overhead include the full surface. End zone stays on the right-hand goal.
- Free uses drag to orbit, wheel or pinch to zoom and arrow keys to pan. Double-tap or Home resets the camera. The three original spectator positions and 24 additional seats across sections A through H and rows 1, 6 and 12 follow the puck. The four-sided arena screen updates from the replay or live snapshot when visible in a seat, Free or a first-person view. Drag or use arrows for a relative turn, pinch, wheel or press plus/minus to zoom. Home or double-click resets.
- The two goalie options follow whoever has the job. Referee follows the official near the play. Named cameras follow a particular player, looking from the bench outside that player's shift. The POV follows the puck, hides the viewer's full body, shows the active skater's gloves and stick or goalie gear in the foreground and tightens the lens at the far blue line. A white-edged locator stays visible through traffic.
- Portrait has separate controls for turning and zoom. The same skinned mesh, club palette, goalie equipment and face loader serve both views.
- Packed graphics belong under public/people. A missing photograph leaves a local head mesh. A missing spectator pack retains lightweight supporters. The graphics callback hands back to Classic or the drawn portrait if WebGL is unavailable. The frame governor can reduce resolution. Low quality and sustained slow rendering reduce crowd and bench detail.

## Provenance

Blipit Legends master 1c3832f0ce59842c7b61b225787442f6e1cbc9e8, GPL-3.0-only. Paths on the left below are relative to its packages/scene3d/src. The destination for shared code is packages/sports-core/src/stage.

| Source                                                                                         | Destination and changes                                                                                                                         |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| motion/solver.ts, vec.ts, skeleton.ts, skeletonRest.json, types.ts                             | Same basenames, with coordinate type local and batting motions and props removed. Joint solver, hand frames, spine and two-bone limbs retained. |
| renderer/characters/rig.ts, assemble.ts                                                        | rig.ts retains bind positions, parent links and rotations. Wardrobe packs custom clothing and gear onto primary joints.                         |
| renderer/characters/assets.ts, head.ts, people.json                                            | faces.ts and scene3d/src/kit.ts unpack the selected level, settle heads and adapt complexion from the original per-face skin samples.           |
| renderer/cameras/FreeCamera.ts, renderer/seat/LookControls.ts, renderer/scene/FrameGovernor.ts | Same basenames. Orbit home position and boundaries are adapter parameters.                                                                      |
| renderer/ballpark/variety.ts and crowd/people.ts                                               | scenery.ts and crowd.ts handle reproducible dress, seating and cheering cohorts.                                                                |
| renderer/ballpark/crowd/unpack.ts, library.ts, shader.ts, faces.ts                             | unpack.ts and spectators.ts decode pose matrices and colored meshes, with two precomputed poses per body and instanced reactions.               |

Eight face sets and their adjacent MIT notice were copied from Legends packages/scene3d/public/broadcast/characters. Spectator geometry, photos, garment masks and notice came from its public/broadcast/ballpark directory. The Microsoft Rocketbox Avatar Library is copyright 2020 Microsoft and licensed under MIT. Both license files ship with the art. The rink art, atlas, equipment, poses, skater construction, camera framing and interpolation are Ice adaptations or new work.

## Self-check and limits

Run `yarn test packages/scene3d/src/stage.test.ts`. The tests cover interpolation and seeking, corner and camera geometry, motion targets, reach and resolution adaptation. In the isolated Docker Playwright harness, seed arena, the opening draw, live possession, a save, every fixed camera, selected player and seat views and skater, face and goalie previews were inspected. Roof occlusion on Wide and Overhead, bench sticks through boards, skates cropped in previews, reversed ad lettering and a shader compilation error were caught during these passes and corrected.

The harness sampled roughly 5.6 requestAnimationFrame updates per second while feeding 36 successive real game snapshots at 1056 × 594 in development Chromium with SwiftShader. This is software rasterization under Docker. It does not establish physical device or GPU performance. The scene uses stylized kit, simplified bodies, reduced distant spectators and contact shadows. The two referees and two linespersons track play visually. They signal calls and approach the primary combatants when a fight occurs. Gloves and sticks drop, and the Director cuts to the incident. The arena shows penalized players in the appropriate box and removes ejected players. Collision outcomes and official decisions come solely from the engine. Replays reuse their captured frames. A jump past many ticks cuts to the new view. Delivery frames can omit short actions at high speed.

## Reusing the director

The public `@blipit/sports-core/stage` path exports `CameraDirector`, `selectCamera`, `lensForHeight`, and the `DirectorAdapter<Frame, ID, Subject>` type. Model a shot using an eye, target and vertical field of view. Supply fixed and seat names, a free-camera home and a map of subject identifiers. A resolver function can follow a changing role while an identifier follows one individual. The adapter controls framing, the desired amount of zoom and optional cutaway shots. The shared director owns station selection, lens changes, tracking limits, instant cuts on seeks, touch and keyboard handling, restoring the canvas and disposal. Set layer 1 on overhead geometry that must disappear for cameras outside the building.

Ice creates one director per mounted arena in `Arena.tsx`. Its adapter in `scene3d/src/director.ts` provides the goalmouth framing, duel insert and skater and official perspectives. Eager camera menus import only `@blipit/scene3d/cameras`. That file has a type-only league dependency. `fixtures/director.test.ts` uses string identifiers, a relay leader and a finish-line shot to exercise the same camera lifecycle without importing hockey code. Run `yarn test fixtures/director.test.ts packages/scene3d/src/stage.test.ts` to verify both adapters.
