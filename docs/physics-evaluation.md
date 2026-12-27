# Puck contact experiment

Keep the current [flight and scoring logic](../packages/engine/src/play.ts) authoritative. A pinned Rapier 3D fixture produced repeatable rebounds, but the game already interpolates crossings of the goal plane. The most useful next test is a sweep across the **edges** of the post and crossbar, comparing contact points and exit angles with an analytic swept puck. A full solver would add startup and save-state costs that this small test cannot justify on its own.

This is a standalone measurement. No application imports, engine dependency, game data, browser, GPU or network calls during simulation. No player-facing interface or change to accessibility behavior.

## Repeat

Use Node 24 and an empty, disposable directory outside the checkout. Replace `/path/to/scratch` in both commands. Remove that dedicated directory after review.

```sh
npm install --prefix /path/to/scratch --cache /path/to/scratch/npm-cache --ignore-scripts --no-audit --no-fund --save-exact @dimforge/rapier3d-compat@0.21.0
node scripts/physics-review.mjs /path/to/scratch/node_modules/@dimforge/rapier3d-compat
```

The [script](../scripts/physics-review.mjs) checks the package identity and version, confirms the inline WebAssembly payload, asserts the four outcomes within the stated tolerances and fails on a replay mismatch. Only install the official [Dimforge package](https://www.npmjs.com/package/@dimforge/rapier3d-compat). The measured npm lock entry had integrity `sha512-tCl1HPGwOhn5aCQbgqWbOH+Nx/5fnr3IPAnzQuR7zIhC/raqi2yxC6LhvZqjdI2El5hQgY5RDAwDrAjAi2FdPA==`.

## Contacts and replay

December 26, 2026. One upright, rotation-locked cylinder of radius 0.125 ft, height 1/12 ft and mass 0.17 kg starts 2 ft above the ice. The fixture has no floor, air drag, friction or other moving bodies. These are controlled inputs, including the pad angle and bounce, with no claim of rink calibration. Each trial uses 24 fixed steps at 120 Hz over one 0.2 s game tick. Each fresh world enables puck [continuous collision detection](https://rapier.rs/docs/user_guides/javascript/rigid_body_ccd/) (CCD) with up to four substeps. Positions and velocities are converted from game coordinates `(x, y, z)` in feet to Rapier `(x, z, y) × 0.3048` in metres, with Y up.

| Case                                                         | Expected                                                  | Observed after 0.2 s    |
| ------------------------------------------------------------ | --------------------------------------------------------- | ----------------------- |
| Free fall under 32 ft/s²                                     | Height 1.360 ft, vertical velocity −6.40 ft/s             | 1.3533 ft, −6.4000 ft/s |
| Side board at 42.5 ft, entry 30 forward and 75 lateral ft/s  | With 0.77 restitution, 30 forward and −57.75 lateral      | 30.57 and −57.51 ft/s   |
| Direct shot at a vertical post at (89, 3) ft, radius 1/12 ft | At 150 ft/s with 0.66 restitution, −99 forward, 0 lateral | −99.00 and 0.00 ft/s    |
| Fixed pad angled 22.5° across a 100 ft/s shot                | With 0.30 restitution, −10.96 forward and 45.96 lateral   | −10.96 and 45.96 ft/s   |

The test allows 0.01 ft and 0.01 ft/s errors for free fall, and 1 ft/s per horizontal component for contacts. The bank picked up a small unintended tangential speed. The same 24-step position and velocity trace matched exactly in **21 fresh runs per case** in one Node process. No cross-browser, cross-platform, historical-save or mid-play restore check was performed. [Rapier’s determinism notes](https://rapier.rs/docs/user_guides/javascript/determinism/) describe the constraints on initialization, ordering and version.

A 150 ft/s puck travels 1.25 ft between steps. Varying its initial distance across 40 evenly spaced launch phases, **40/40** returned toward the shooter with CCD. **9/40** did so with both per-body CCD and world CCD substeps disabled. This counts negative exit velocity, not every possible touch. The disabled control uses Rapier too. These figures say nothing about Dynasty's actual rate of missed posts.

## Size and time

The compatibility package embeds WebAssembly as base64. Count only the first row as the ESM input. The last two rows describe its pieces separately. Gzip uses level 9. Asset sizes exclude source maps and are independent of Vite bundling, caching and actual HTTP compression.

| Input                            |     Bytes | Gzip bytes |
| -------------------------------- | --------: | ---------: |
| ESM with inline WASM             | 4,340,292 |  1,644,109 |
| Binary WASM alone                | 3,082,103 |  1,175,669 |
| ESM with the base64 text removed |   230,820 |     40,714 |

On a busy Windows host with Node v24.24.0 and an AMD Ryzen 5 5600X, one process spent 178 ms importing the ESM, 419 ms in initialization and 541 ms on the first complete post trial including setup, state reads and disposal. These are local elapsed times. A separate exploratory run took 281, 519 and 475 ms respectively. CPU contention makes these numbers unsuitable for a mobile budget.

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
- A production comparison would need spinning and tumbling pucks, contact with moving equipment, ice, curved boards, scoring and whistle order, resuming from a serialized state, mobile startup and full-game throughput across identical seeds. No engine speedup or replacement is established by this fixture.
