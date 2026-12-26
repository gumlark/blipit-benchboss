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
