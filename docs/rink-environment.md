# Ice, air and the puck

Run `node scripts/rink-environment.mjs /path/to/scratch/node_modules/@dimforge/rapier3d-compat` using the [isolated 0.21.0 install](physics-evaluation.md#repeat). This is a Rapier bench experiment. It does not replace the game runtime or change accessibility behavior.

## Inputs and limits

- Use SI units. The solid cylinder is 3 inches in diameter, 1 inch thick, 170 g. Compare with 156 g at the other end of [IIHF Rule 13.1](https://blob.iihf.com/iihf-media/iihfmvc/media/contentimages/3_the_iihf/2025-26_iihf_rulebook_22122025-v1.pdf#page=42). Give Rapier the mass explicitly. Gravity is 9.80665 m/s².
- Use **still air indoors**. For wind sensitivity tests only, move the air at 5 m/s down the shot axis, against it or to either side. Subtract the air velocity from the puck velocity. A wind vector equal to the motion cancels drag even though the puck is moving over the ice.
- Apply the [drag equation](https://www.nasa.gov/aeronautics/aeronautics-stem/bga/drag-equation/) to the cylinder's frontal area. Multiplying projected area by relative speed gives the disk area times absolute vertical speed plus the side rectangle area times horizontal speed. Reset the external force each step. Air density 1.2 or 0.9 kg/m³, drag coefficient 1 and friction coefficients 0 and 0.05 are **sensitivity inputs**. They need calibration before use as rink presets.
- Rapier handles the motion, contact and spin decay. Only yaw is free here. Isolate sliding from wobble and keep projected area calculable. No aerodynamic lift, blade contact, tumbling, rutted ice, temperature or crowd-driven drafts in this test.

## Reproduction results

Eighteen controls at 120 and 400 Hz with two identical runs per case. Positions are metres at 0.5 s. Each airborne puck starts at 0.65 m with horizontal speed 38 m/s and vertical speed 2 m/s. Flat controls start on the ice with zero vertical speed.

| Condition              | Forward at 120 Hz | Forward at 400 Hz |
| ---------------------- | ----------------: | ----------------: |
| Vacuum                 |            19.000 |            19.000 |
| Indoor air             |            17.786 |            17.792 |
| Lower density          |            18.071 |            18.075 |
| Lighter puck           |            17.687 |            17.693 |
| Headwind               |            17.472 |            17.480 |
| Tailwind               |            18.067 |            18.071 |
| Sliding, no friction   |            17.858 |            17.862 |
| Sliding, friction 0.05 |            17.801 |            17.806 |

The two crosswinds gave equal and opposite lateral drift (0.161 m at 120 Hz and 0.160 m at 400 Hz). Matched airflow on frictionless ice produced 19 m and a parked puck stayed at rest. With friction 0.05, 60 rad/s spin fell to 48.42 and 48.67 rad/s. The script checks the free-flight trajectory, sign and ordering of effects, contact height, exact same-rate replay and a 25 mm cross-rate position bound. These are controlled effects, not real shot tracking data.

## Solver checks

A 60 × 20 m level test patch isolates friction and drag. With four solver iterations, one internal PGS iteration, one CCD substep and wind forces updated once per outer step, frictionless travel agrees with the analytic quadratic-drag solution to within 10 mm and 0.015 m/s. Friction without drag is independently checked against constant deceleration. Zero height in the game maps to a flat puck centre 12.7 mm above the ice. Convert angular quantities as axial vectors when swapping vertical axes. Never apply the legacy damping or gravity a second time.

A free 60 rad/s spin survived at both tested rates. In vacuum a 300 rad/s input fell to about 94 rad/s at 120 Hz, while 400 Hz preserved it. This is a solver limitation in the experiment. Do not treat it as aerodynamic decay. Measure at the contact and flight rates before handing a fast-spinning puck between them.

The solver produces some residual bias. Reversing spin under friction leaves under 1.5 rad/s of asymmetry, while the non-spinning puck on rough ice drifts under a millimetre sideways. No aerodynamic spin term is present. Clear external forces only once before gathering forces from all contributors.

## Rollout

The Core and Legends team is integrating baseball first. Share the loaded Rapier runtime and conventions. Keep rink geometry, stick and pad calibration, touch history and scoring in Dynasty. A new engine may change future outcomes after loading an old save. Preserve clock, score, roster, history, seed and commitments already made. Check same-version repeatability and save continuation independently from the historical comparison. Track old and new event frequencies, inclusive of misses and disputed contacts, before promoting a physics change.
