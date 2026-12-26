# Arena and TV review

## Native playback on 25 December 2026

I played the local production bundles `index-B8K3L4xr.js` and `index-CcbME5dH.js` in one headless Chrome worker on Windows. Chrome used ANGLE with an NVIDIA GeForce RTX 3060 and Direct3D 11. I started each exhibition with the default clubs, paused before the opening draw to load 3D, selected Director and resumed at Realistic pace with automatic picture quality. I left both the simulation and browser clocks alone.

The second build fixed the clipped controls, empty hand on the draw, puck locator over the glove, foreground glass post at the net and jump into replay before the live score changed. These were the observed timings from Resume. Pausing one tick later changes them by about 0.2 s.

| View            | Seed       | Second build                                                                                                                                                                                                                                                                  |
| --------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 844 × 390 touch | `scope-7`  | The official held the puck in his right hand and released it before possession changed at about 1.8 s. At 6.16 s the Crease shot framed Duran’s blocker, glove, both pads and goal. The blue locator stayed off during the freeze. At 6.42 s the camera was back at the draw. |
| 1000 × 560      | `scope-31` | Draw switched to Director at 3.62 s. The camera held the threatened goal through a rebound. The locator followed a loose puck in traffic at 9.21 s and Yates had possession by 9.51 s.                                                                                        |
| 1000 × 560      | `scope-26` | Goal line showed Finn Toma’s goal and 1–0 live at 17.02 s. Replay started at 18.42 s from Rinkside with the earlier 0–0 score. Goal line returned at 23.58 s. The camera held the same angle past the live return, cut to Draw at 29.30 s and picked up play at 31.69 s.      |

### Layout and access

The opening lineup was visible at tick zero. On the first build the desktop controls extended 23 px below the viewport and touch showed only the top 9 px. On the second build, the arena and controls fit on entry without manual scrolling. Desktop controls occupied y = 483–537 and touch controls y = 315–369. Neither page had horizontal overflow. Both click and tap opened More and the seat map, closed the panel and returned to Director. The seat picker uses an internal scroll area on short screens.

A separate six-case Playwright run on desktop and portrait phone exercised keyboard camera changes, the seat map, focus, manual pan, keyboard zoom, wheel zoom and the idle return to play. The landscape touch profile used the desktop GPU. Physical phone performance, spoken screen reader output and audio quality were outside this pass.

### Timing and test scope

The first build recorded 721 WebGL canvas clears over 11.293 seconds of active play in `scope-7` without taking screenshots. The median interval was 15 ms, the 95th percentile 16 ms and two intervals exceeded 100 ms. The second build with screenshot overhead recorded 2,202 clears over 33.397 seconds in `scope-26` with the same median and 95th percentile. Five intervals exceeded 100 ms. Canvas clears count rendering work. They cannot establish how many distinct frames reached the display. The two desktop scenarios on the second build logged no page exceptions or console errors.

The scene suite passed 44 tests. Three new tests check the official’s finger and wrist positions at center and both ends, the falling puck’s acceleration and arrival at ice level, and a real frozen shot through the subsequent draw. The animation only reads simulation frames.

### Follow-up verification

The second build showed a sliver of puck beneath the catching glove. A goal also left the highlighted puck suspended at the crossing height. The follow-up hides the puck once secured and uses the restart countdown for a reproducible descent down the mesh. The new goalPuck tests exercise both ends of the rink and held and released saves using the two native review seeds.

### Final native playback checks

I repeated the runs on production entry `index-XgnCUrzV.js` with the same GPU, one worker, 39 screenshots and continuous camera and possession tracking. Neither run generated a console error or page exception. Both the controls and picture fit their initial viewports.

| Profile            | Seed       | Recorded playback | WebGL clears | Median interval | 95th percentile | Intervals above 100 ms |
| ------------------ | ---------- | ----------------: | -----------: | --------------: | --------------: | ---------------------: |
| Touch 844 × 390    | `scope-7`  |          50.700 s |        3,393 |           15 ms |           16 ms |                      6 |
| Desktop 1000 × 560 | `scope-26` |          57.439 s |        3,793 |           15 ms |           16 ms |                     14 |

In `scope-7` the puck and its locator disappeared into Duran’s glove on screenshots at 5.95 and 6.15 seconds. The next draw, Koivu’s goaltender interference, a tip on the resulting power play, Han’s check and multiple turnovers played through. The camera held the continuous power play. In `scope-26` the live goal showed the puck inside the net at 17.23 seconds and at rest on the ice by 17.70 seconds. The same puck position was visible on replay at 26.28 seconds and on returning to live coverage at 27.77 seconds. The score changed once. The next draw and a later delayed tripping call both returned to live coverage.

### Remaining physical interaction to investigate

I compared the live presentation with the first 250 engine ticks of `scope-7` and 240 of `scope-26`. Seven and ten distinct players respectively carried the puck. This small sample reveals specific behavior, without establishing season-wide frequency.

In `scope-26` a pass at tick 108 remained loose through board contacts at ticks 115, 124, 142 and 154. Inoue recovered it at tick 161. During that stretch Jules Yates and Finn Toma both covered the same spot in the slot. The screen reported a loose puck from 30.61 to 41.20 seconds. Their centers stayed within 1.6 feet for seven ticks, reaching only 0.12 feet apart at tick 160. The loose-puck branch in `play.ts` returns after `flight`, before the spacing pass in `contact`. The engine review should test separation while the puck is loose and assignment of distinct supporting positions. These checks left the simulation unchanged.

## Camera and goalie follow-up

Native Chrome, high quality, 1360 × 900 and 390 × 844. Loaded actual checkpoint data from winter0 with the approach club set. The live draw, possession and scores did not change when reopening captures. The initial hooking close-up at tick 880 put a white jersey across the penalized skater. A second pass selected a clear view along the glass and kept the skater centered. The visitors and hosts appeared on separate bench shots at ticks 6272 and 12467. These last four seconds of the seven-second intermission, framed by arena-wide views. A selected camera takes priority. Reduced motion stays wide with Director.

The original penalty shot switched to the draw lens just before release. The corrected high-slot view keeps the same end from pickup to completion. All shooter and goalie positions and posts stayed on screen in both directions. Inspected pickup, release and outcome in a real WebGL renderer at 320, 390, 844 landscape and 1360. The old phone status banner hid the puck after a goal. Moving the matchup to the upper right exposed the net and kept the clock clear. The scoreboard can reveal both full names. A completed attempt now records the follow-through without advancing the live clock, even on a deciding shootout attempt. See realism.md for the seat, stoppage and release projections.

Accessibility checks covered keyboard actions, reduced-motion policy, error announcements, long labels and narrow layouts. Native Chrome is not a physical touchscreen or a screen reader. Local Docker stopped responding during verification. The pinned browser and axe workflow remains enabled on GitHub.

## Goal-line and replay checks for c5d9f03

The earlier loose-puck overlap led to a second spacing pass. See the tick-level follow-up in [realism.md](realism.md). This entry concerns display timing only.

At normal speed in winter0, the 9:24 goal initially showed the new score while the rendered puck was still approaching the line. The overlay and in-arena display now retain the previous score during the last interpolation to contact. In four Chrome traces, desktop and phone, live and replay, the first rendered sample with the new score was at x = −89.125 ft with height 3.052 ft including the model offset. DOM events preceded these draws by 8–11 ms within a single render interval. The scorer and puck remained visible through the newly shaded weave. The net is static, so at extreme close range a few threads can cross the puck momentarily on contact.

Director followed the same sequence on both layouts, from live coverage through the goal-line view, rinkside replay, goal-line insert and faceoff. Breaks showed the away bench after period one and the home bench after period two for four seconds each. A frozen puck showed the crease for 1.07 seconds before the draw. An interference call showed the player for 2.34 seconds. Seat C, row 12, seat 9 survived automatic and manual replays. The paused seat remained paused after the manual return. The goalie and goal preset both showed the puck settle in the net. From the lowest row behind the boards, the puck can disappear behind the dasher as it would from a real seat.

The on-ice view, events and final record use separate clocks. The display never steps the game. To check locally, use the default clubs, seed onair9, Home goalie or the goal seat, and Realistic speed. Return to Director and use the same seed for the automatic cut sequence. Reduced motion intentionally limits cuts. Use the tv-menu, highlights, modes and seat-picker browser tests for interaction regressions.
