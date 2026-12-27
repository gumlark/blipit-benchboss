# Puck contact experiment

Keep the current [flight and scoring logic](../packages/engine/src/play.ts) authoritative. Rapier's direct shape sweeps detected every tested translation against a post, crossbar or moving pad. The stepped world gave some near misses a deflection and its rebound angles varied with step rate. A rotating blade required additional sampling even with direct sweeps.

This is a standalone measurement. No application imports, engine dependency, game data, browser, GPU or network calls during simulation. No player-facing interface or change to accessibility behavior.

## Repeat

Use Node 24 and an empty, disposable directory outside the checkout. Replace `/path/to/scratch` in both commands. Remove that dedicated directory after review.

The expanded test ran offline. Dynasty's development dependency `@types/three` already brought in the pinned 0.21.0 package. To repeat offline, copy that package's `package.json`, `dist/rapier.mjs` and `dist/rapier_wasm3d_bg.wasm` to the same relative paths under `/path/to/scratch/node_modules/@dimforge/rapier3d-compat` and skip the first command.

```sh
npm install --prefix /path/to/scratch --cache /path/to/scratch/npm-cache --ignore-scripts --no-audit --no-fund --save-exact @dimforge/rapier3d-compat@0.21.0
node scripts/physics-review.mjs /path/to/scratch/node_modules/@dimforge/rapier3d-compat
```

The [script](../scripts/physics-review.mjs) checks the package identity and version, confirms the inline WebAssembly payload, asserts the four outcomes within the stated tolerances and fails on a replay mismatch. Only install the official [Dimforge package](https://www.npmjs.com/package/@dimforge/rapier3d-compat). The measured npm lock entry had integrity `sha512-tCl1HPGwOhn5aCQbgqWbOH+Nx/5fnr3IPAnzQuR7zIhC/raqi2yxC6LhvZqjdI2El5hQgY5RDAwDrAjAi2FdPA==`.

## Contacts and replay

December 26, 2026. One upright, rotation-locked cylinder of radius 0.125 ft, height 1/12 ft and mass 0.17 kg starts 2 ft above the ice. The fixture has no floor, air drag, friction or other moving bodies. These are controlled inputs, including the pad angle and bounce, with no claim of rink calibration. Each trial uses 24 fixed steps at 120 Hz over one 0.2 s game tick. Each fresh world enables puck [continuous collision detection](https://rapier.rs/docs/user_guides/javascript/rigid_body_ccd/) (CCD) with up to four substeps. Positions and velocities are converted from game coordinates `(x, y, z)` in feet to Rapier `(x, z, y) × 0.3048` in metres, with Y up.

Both stepped fixtures use a **dynamic puck**. Its original 170 g mass is the upper limit of the 156–170 g range in [IIHF Rule 13.1 (2026/27)](https://content-delivery-api.iihf.com/media/urwiu40k/iihf-official-rule-book-2026-27.pdf#page=43). The script checks the configured range and the effective body mass at Rapier's single precision. The board, post and tilted pad in this first fixture are fixed.

| Case                                                         | Expected                                                  | Observed after 0.2 s    |
| ------------------------------------------------------------ | --------------------------------------------------------- | ----------------------- |
| Free fall under 32 ft/s²                                     | Height 1.360 ft, vertical velocity −6.40 ft/s             | 1.3533 ft, −6.4000 ft/s |
| Side board at 42.5 ft, entry 30 forward and 75 lateral ft/s  | With 0.77 restitution, 30 forward and −57.75 lateral      | 30.57 and −57.51 ft/s   |
| Direct shot at a vertical post at (89, 3) ft, radius 1/12 ft | At 150 ft/s with 0.66 restitution, −99 forward, 0 lateral | −99.00 and 0.00 ft/s    |
| Fixed pad angled 22.5° across a 100 ft/s shot                | With 0.30 restitution, −10.96 forward and 45.96 lateral   | −10.96 and 45.96 ft/s   |

The test allows 0.01 ft and 0.01 ft/s errors for free fall, and 1 ft/s per horizontal component for contacts. The bank picked up a small unintended tangential speed. The same 24-step position and velocity trace matched exactly in **21 fresh runs per case** in one Node process. [Rapier’s determinism notes](https://rapier.rs/docs/user_guides/javascript/determinism/) describe the constraints on initialization, ordering and version.

A 150 ft/s puck travels 1.25 ft between steps. Varying its initial distance across 40 evenly spaced launch phases, **40/40** returned toward the shooter with CCD. **9/40** did so with both per-body CCD and world CCD substeps disabled. This counts negative exit velocity, not every possible touch. The disabled control uses Rapier too. These figures say nothing about Dynasty's actual rate of missed posts.

## Grazing shots and moving equipment

A second fixture isolates a 150 ft/s puck over 50 ms with gravity off. Its shape, orientation lock and units match the first fixture. We ran **1,152 shots at each of 120 and 400 Hz** with four CCD substeps available. Both runs use the same trajectories. For each aim, arrival at the target feature moves by one eighth of a 120 Hz step across eight launch phases starting at 25 ms. We deliberately sample difficult edges. These counts do not estimate how often a hockey game would exhibit a problem.

The post and crossbar are fixed. The moving pad and rotating blade are **velocity-based kinematic bodies**. They follow prescribed paths through impact and exchange no recoil with a player. Only the dynamic puck can change course. Direct shape sweeps query the supplied trajectories without applying mass or impulses.

- For the 1/12 ft radius post the lateral limit is 0.125 + 1/12 ft. For the horizontal crossbar the vertical limit is 1/24 + 1/12 ft. The upright puck presents a circle in plan view and a rectangle in the section perpendicular to the bar. The reference computes the first intersection of each section with the round iron. Both sides of each limit are sampled 0.5, 2, 8 and 20 mm inside and outside.
- The 1 ft wide, 0.3 ft thick pad travels laterally at 18 ft/s. The same offsets apply to each side at passage through its centre plane. A nominal miss can be a real hit as the pad moves.
- A 1 ft long, 0.07 ft thick blade rotates about the heel at ±24 rad/s. We aim at the heel and toe with nominal yaw −0.45, 0 or +0.45 radians at arrival. Blade margins are 1.25, 2, 8 and 20 mm both inside and outside. A pilot with 0.5 mm offsets came within 0.02 mm of tangency, inside the numerical uncertainty. Setting the mass centre at the heel matters. The default box pivot would move the heel through the shot.
- For moving equipment the reference samples signed clearance between the puck and the oriented rectangle every 2 µs within ±12 ms of passage. Closing speed below 175 ft/s bounds a possible gap between samples at 0.0534 mm from the nearest sample. The test requires a further 0.0006 ft margin on closest approach and checks the kinematic poses after each step within 0.00001 ft of position and 0.0003 rad of yaw. Entry is the first sampled overlap. Timing differences of a few microseconds on these shapes are near that grid’s resolution.

### Stepped world

“Event” means Rapier reported a collision start. “Response” means a step changed the puck velocity vector by over 0.1 ft/s from launch. For both, each pair below counts **missed hits / false positives** against geometric entry. All false responses also exceeded 1 ft/s. Response delay is measured to the end of the first responding step on detected true hits. It includes step quantization and cannot establish the internal solver time of impact.

| Target         | Reference hits / misses |  Hz | Event errors | Response errors | Response delay in ms, median / p95 |
| -------------- | ----------------------: | --: | -----------: | --------------: | ---------------------------------: |
| Post           |                 64 / 64 | 120 |       2 / 16 |           2 / 4 |                      4.341 / 8.303 |
| Post           |                 64 / 64 | 400 |       0 / 42 |          2 / 16 |                      1.428 / 2.674 |
| Crossbar       |                 64 / 64 | 120 |       2 / 20 |           2 / 6 |                      4.363 / 8.341 |
| Crossbar       |                 64 / 64 | 400 |       0 / 50 |          0 / 12 |                      1.376 / 2.626 |
| Moving pad     |                 96 / 32 | 120 |       5 / 25 |          7 / 15 |                     7.752 / 14.491 |
| Moving pad     |                 96 / 32 | 400 |       0 / 27 |          3 / 15 |                      1.814 / 3.465 |
| Rotating blade |               384 / 384 | 120 |     35 / 121 |         53 / 62 |                     5.642 / 14.336 |
| Rotating blade |               384 / 384 | 400 |     11 / 257 |        31 / 113 |                      1.592 / 3.462 |

On geometric hits that produced a response at both rates, the final velocity sometimes changed substantially with step rate. These are differences between simulations. Neither output is a measured real-world rebound.

| Target         | Matched responses | Absolute speed difference in ft/s, median / p95 | Direction difference in degrees, median / p95 |
| -------------- | ----------------: | ----------------------------------------------: | --------------------------------------------: |
| Post           |                60 |                                    0.29 / 13.23 |                                  1.26 / 30.65 |
| Crossbar       |                62 |                                    0.62 / 14.79 |                                  1.98 / 44.65 |
| Moving pad     |                86 |                                   14.63 / 92.05 |                                19.42 / 118.96 |
| Rotating blade |               306 |                                    1.40 / 36.34 |                                  2.17 / 42.34 |

For every aim and rate the script restores a Rapier snapshot from the first launch phase before the puck arrives, and another from the fifth phase after nominal passage. All **576 continuations** matched the uninterrupted puck positions, velocities and ordered start/stop events at every remaining step. This covers one puck and one obstacle per world. It does not check simultaneous-contact ordering, historical game saves or different platforms.

### Direct shape sweeps

Each interval also runs an independent `Shape.castShape` between an upright puck and one target, with zero target distance and a stop on initial penetration. There is no solver advance or bounce in this test. At **each** rate the direct sweep identified all 64 post, 64 crossbar and 96 moving pad contacts with **zero false positives in 160 misses**. Maximum absolute entry error at 120 / 400 Hz was 5.75 / 5.75 µs on the post, 5.52 / 6.63 µs on the crossbar and 3.77 / 8.84 µs on the translating pad.

A linear cast cannot rotate the blade during an interval. For each subdivision we fix its orientation at the middle of the interval and move its centre along the chord between its endpoint positions. This approximation can create small gaps or overlaps between successive sweeps. There are 384 expected hits and 384 misses per row.

|  Hz | Casts per step | Missed hits / false positives | Absolute entry error on detected hits in µs, median / p95 |
| --: | -------------: | ----------------------------: | --------------------------------------------------------: |
| 120 |              1 |                       37 / 49 |                                            95.56 / 419.93 |
| 120 |              4 |                         0 / 8 |                                            26.42 / 120.78 |
| 120 |             16 |                         0 / 0 |                                              8.84 / 38.48 |
| 120 |             64 |                         0 / 0 |                                               1.92 / 6.63 |
| 400 |              1 |                        4 / 20 |                                            32.64 / 144.26 |
| 400 |              4 |                         0 / 3 |                                              7.07 / 39.02 |
| 400 |             16 |                         0 / 2 |                                              2.47 / 12.34 |
| 400 |             64 |                         0 / 0 |                                               1.43 / 3.79 |

The two false positives at 400 Hz with 16 subdivisions illustrate why more samples alone cannot certify a rotating contact. The 64-subdivision trial gives a useful offline comparison. It sets no runtime budget or general guarantee. The fixture skips intervals entirely outside the possible contact region and stops at the first hit.

### Adaptive blade sweeps

The adaptive search used **98.5% fewer Rapier casts at 120 Hz and 99.6% fewer at 400 Hz**. At each rate, all 384 hits and 384 misses agreed with the geometric reference. Every returned entry time matched the corresponding fixed 64-subdivision sweep exactly, including on repeated runs.

Both methods use the same 64 subdivisions per step, the same initial ±1.2 ft limit on the shot axis and the same first-hit rule. The adaptive version starts with a whole step and skips intervals that are too far from the blade to touch. It splits each remaining interval in two, checking the earlier half first. A surviving final interval gets the same Rapier cast as in the fixed sweep. Integer indices keep those start times identical.

For each interval, express the puck centre's straight path in the blade's midpoint frame. The distance from the box spanning the two puck endpoints to the blade rectangle bounds their closest approach from below. Allow for rotation by expanding the puck radius by

```text
(0.5 + hypot(0.5, 0.035)) × |angular speed| × interval seconds / 2 + 0.001 ft
```

The first length is the centre's distance from the heel. The second is a corner's distance from the centre. Over half an interval, their combined arc lengths bound the movement from the midpoint pose, including the straight chords used for the centre. The extra 0.001 ft allows for numerical tolerance. The search never uses the sampled reference to reject an interval.

|  Hz | Method   | Interval bounds | Rapier casts | Casts per shot, median / p95 / max | Wall ms for 768 shots, min / median / max |
| --: | -------- | --------------: | -----------: | ---------------------------------: | ----------------------------------------: |
| 120 | Fixed    |               0 |       70,024 |                     82 / 124 / 124 |               189.481 / 263.516 / 287.099 |
| 120 | Adaptive |          12,354 |        1,040 |                          1 / 4 / 6 |                     4.311 / 4.418 / 7.820 |
| 400 | Fixed    |               0 |      231,392 |                    274 / 411 / 411 |               616.603 / 643.070 / 713.640 |
| 400 | Adaptive |          15,064 |          869 |                         1 / 3 / 10 |                     4.243 / 4.708 / 6.199 |

Run the command under [Repeat](#repeat) and look for both `Blade comparison` records. Each rate uses one warmup grid per method, then five measured grids with alternating order. Wall time includes traversal, bound checks, counts and casts. It excludes package startup, reference generation, simulation steps and result comparisons. The script checks exact per-shot agreement, stable counts on repeat runs and fewer casts. It sets no wall-time threshold. The measurements above came from one offline Windows process running Node v24.24.0 and Rapier 0.21.0 on an AMD Ryzen 5 5600X.

Against the independent 2 µs reference grid, the median / p95 / maximum absolute entry errors were 1.923 / 6.634 / 7.095 µs at 120 Hz and 1.427 / 3.794 / 38.604 µs at 400 Hz. The higher rate still had a larger worst error. The search retains the fixed sweep's approximation and its limitations. Constant rotation about a stationary heel and one straight puck path leave real skating, a moving grip, changing blade speed and overlapping contacts untested. These timings do not predict browser, phone or full-game performance.

### Stationary heel controls

The agreement above is specific to the rotating grid. Two extra `Heel boundary` records isolate numerical errors at 400 Hz with 64 subdivisions, zero yaw and a stationary blade. They are outside the grid and timing totals. The puck passes the heel on its negative lateral side. Let `d` be its centre's lateral distance from the heel and `r` the puck radius. A path with `d > r` misses. Otherwise, first contact occurs `(0.035 + sqrt(r² − d²)) / 150` seconds before the puck crosses the blade's centre plane. This gives an exact reference without sampling.

| Margin d − r | Launch phase |  Exact entry |  Fixed sweep | Adaptive sweep | Surface gap at fixed report |
| -----------: | -----------: | -----------: | -----------: | -------------: | --------------------------: |
|     +0.32 mm |            0 |         Miss | 24.593453 ms |           Miss |                    1.128 mm |
|     −0.24 mm |            1 | 25.714945 ms | 25.643467 ms |   25.714855 ms |                    0.503 mm |

Rapier reported a false hit on the first path and an entry 71.479 µs early on the second. The adaptive bound discarded both separated intervals. Its second entry was 0.090 µs early. The script requires the adaptive miss and a hit within 1 µs on the second path. It records the fixed errors so a future numerical improvement can pass. A conservative geometric bound can reject a solver's false positive. An independent moving heel would also require expressing the shot and the initial ±1.2 ft limit relative to that heel. Curved paths would need bounds on their deviation from the endpoint segment.

Use direct casts as an independent check for the game's own swept geometry before considering a production library. A query can tell the engine when to consider a contact. Deflection, possession, control by a goalie, subsequent contacts, goal-line order and officiating still need explicit hockey logic.

## Size and time

The compatibility package embeds WebAssembly as base64. Count only the first row as the ESM input. The last two rows describe its pieces separately. Gzip uses level 9. Asset sizes exclude source maps and are independent of Vite bundling, caching and actual HTTP compression.

| Input                            |     Bytes | Gzip bytes |
| -------------------------------- | --------: | ---------: |
| ESM with inline WASM             | 4,340,292 |  1,644,109 |
| Binary WASM alone                | 3,082,103 |  1,175,669 |
| ESM with the base64 text removed |   230,820 |     40,714 |

On a busy Windows host with Node v24.24.0 and an AMD Ryzen 5 5600X, one process spent 178 ms importing the ESM, 419 ms in initialization and 541 ms on the first complete post trial including setup, state reads and disposal. A separate exploratory run took 281, 519 and 475 ms respectively. The later offline verification took 18, 39 and 75 ms, with median step times of 6.1–9.8 µs across the four cases. These are local elapsed times. Their variability makes them unsuitable for a mobile budget. The table records the original busy-host run.

After replay checks and a warmup batch, each case ran ten batches of 60 new worlds. Wall times below are the minimum, median and maximum **batch means** per `world.step()`, excluding setup and state reads. The CPU column averages total process CPU per 24-step trial, including construction and disposal. It can differ considerably from elapsed time when other processes compete for CPU.

| Case      | Wall µs per step, min / median / max | CPU µs per 24 steps with setup |
| --------- | -----------------------------------: | -----------------------------: |
| Free fall |                  14.8 / 52.1 / 135.3 |                            495 |
| Board     |                 36.5 / 107.4 / 158.6 |                            728 |
| Post      |                  24.5 / 80.3 / 138.6 |                            520 |
| Pad       |                  24.1 / 72.7 / 107.2 |                            547 |

## Differences that affect adoption

- `flight` currently uses adaptive substeps based on the fastest horizontal component, gravity of 32 ft/s², an ice bounce factor of 0.23 and horizontal damping of 0.984 after a completed loose tick. [Board restriction](../packages/engine/src/brains.ts) follows rounded corners. This fixture only compares a straight wall before game damping.
- `atNet` judges the crossing at ±89.125 ft and uses a band for each post and the crossbar. Its kick adds up to 18 ft/s lateral velocity even on a direct post impact. A centred cylindrical impact here has no lateral kick. Changes to those angles affect second chances and require fresh league statistics and replay versioning.
- [Goalie decisions](../packages/engine/src/goalie.ts) include pressure, control, freezes, outlets and directed rebounds. A static pad only illustrates a possible deflection once contact is established. It cannot adjudicate a save or replace those decisions.
- A production comparison would need spinning and tumbling pucks, player-driven equipment, ice, curved boards, scoring and whistle order, complete game restores, mobile startup and full-game throughput across identical seeds. No engine speedup or replacement is established by this fixture.
