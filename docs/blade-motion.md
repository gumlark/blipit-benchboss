# Stick contact with a moving heel

**Keep the skater’s velocity in the contact test.** Freezing the heel changed 72 of 609 classifications where both versions were clear. The sample deliberately stresses grazing contacts. This fraction does not estimate the error rate in a season.

Keep [gameplay](../packages/engine/src/play.ts) authoritative. The [offline fixture](../scripts/blade-motion-review.mjs) compares the geometry of the encounter with Rapier before any rebound, possession or scoring decision. No game dependency, installed app change, UI or save change.

## Reproduce

Use Node 24, the normal Dynasty workspace dependencies and the isolated Rapier 0.21.0 package from [the earlier experiment](./physics-evaluation.md#repeat). From the Dynasty checkout run

```sh
node --import tsx scripts/blade-motion-review.mjs /path/to/scratch/node_modules/@dimforge/rapier3d-compat
```

The script checks the external package and steps the first two default clubs with fixed seeds. It resolves internal packages using this checkout’s export maps, even when another checkout supplies `node_modules`. It checks the previous carrier, current shooter, release tick, flight, puck ownership, height and exact release point. Inspect changes to the game before choosing replacement samples. Delete only your disposable lab directory after the run.

## Recorded shots and reconstructed poses

The [engine frames](../packages/engine/src/base.ts) supply the release point, actor, puck and skater velocities. Velocities below are rink-plane components in ft/s. The lab calls [orient](../packages/scene3d/src/motion.ts) in snap mode, then [skaterHeel and skaterBladeYaw](../packages/scene3d/src/bladeContact.ts) with the player's handedness and height. It measures the puck at release against the simplified rectangular blade below. A negative gap means overlap, capped at one puck radius. The clamp column marks the minimum local 0.28 m heel reach.

| Seed/tick    | Hand | Release (ft)  | Puck velocity  | Skater velocity | Clamp | Initial gap (mm) |
| ------------ | ---- | ------------- | -------------- | --------------- | ----- | ---------------: |
| goalie8/40   | L    | 80.98, 2.83   | 86.17, −8.44   | 3.90, 3.39      | no    |             1.87 |
| goalie8/58   | L    | 78.70, −7.81  | 57.38, 58.61   | 4.18, −8.99     | no    |             1.87 |
| goalie8/128  | L    | 73.59, −1.81  | 75.74, 1.36    | 16.11, −5.68    | no    |             2.52 |
| goalie8/185  | L    | −65.54, −3.03 | −92.18, 21.95  | −19.24, 3.10    | no    |             3.17 |
| goalie72/21  | L    | 35.10, −6.35  | 116.70, 9.68   | 20.66, 9.75     | no    |             1.87 |
| goalie72/65  | L    | −70.98, 6.41  | −89.68, −17.57 | −25.43, −3.82   | no    |             2.68 |
| save168/34   | L    | −80.90, 11.30 | −41.42, −59.30 | −5.52, −18.01   | no    |             2.68 |
| release35/36 | R    | 78.99, 0.76   | 82.80, 19.12   | 8.74, −19.87    | no    |             3.34 |

A separate 50 ms projection from each snap pose keeps yaw fixed and translates the heel at the skater’s velocity. Both sweep rates and the geometric reference agreed on two contacts and six misses. The casts first touched at about 84 µs for goalie8/58 and 487–488 µs for save168/34. This projection uses a fixed rectangular blade. The game scales and bevels the stick, animates follow-through and lifts the puck.

### What changed since the first audit

The [original audit at b451ff2](https://github.com/gumlark/blipit-dynasty/blob/b451ff2bc445ce8d6565d87b03fb05de525b97e0/docs/blade-motion.md) found five projected contacts including three initial overlaps. At save168/34 the rectangular blade missed by 779.20 mm and at goalie72/21 by 66.80 mm. The release frame already had no owner, so the shooter turned away from the puck prematurely. The revised pose keeps the carrier’s orientation for a nearby, ice-level shot or pass. The [release regression](../packages/scene3d/src/releaseContact.integration.test.ts) measures the curved blade directly and checks both wrists on seeks and interpolated frames. It requires the blade to meet the puck within 0.15 mm on both problem shots, a right-handed shot and two passes. These are CPU geometry checks.

After the puck event ordering fix in `09d936d`, save168/211 has a carrier and the most recent release happened on tick 204. The new eighth sample, release35/36, is another right-handed shot travelling toward positive X. The other seven velocity pairs remain the same. Changing that pair accounts for the shift from 48 of 597 to 72 of 609 in the frozen-heel comparison. The controlled sweeps below substitute their own poses and therefore do not measure improvements to the visible skating motion.

## Translating and rotating controls

All 816 controls keep the eight velocity pairs. They vary the blade’s target and turn independently of the recorded game. Each pair uses both ±12 rad/s yaw rates, three 50 ms windows starting 25, 26.5 or 28 ms before nominal crossing, and 17 aims. These are the blade centre and each end with nominal ±0.05, ±0.5, ±2 or ±8 mm gaps. At crossing, the long axis is perpendicular to the relative velocity. Rotation shifts the closest point in time. The negative control repeats the geometric test with the same starting geometry at crossing and zero heel velocity.

- The upright puck has a 0.125 ft radius and a 1/12 ft height. The blade spans 1 ft from heel to toe, with half-width 0.035 ft and height 0.2 ft. Both centres share a height. Their horizontal coordinates use the release point as origin. Rapier receives metres with Y up.
- The independent reference rotates the relative puck point into the instantaneous blade frame. For transverse and longitudinal coordinates `u,v`, the gap in feet is `hypot(max(0, abs(u) − 0.035), max(0, −v, v − 1)) − 0.125`. The first nonpositive sample gives the reference entry. The 4 µs grid can miss a short graze. Its minimum distance error is bounded by 2 µs times `relative speed + abs(yaw rate) × hypot(1, 0.035)`, at most 0.066 mm here. The lab flags absolute minima within 0.18 mm plus that bound as ambiguous. Timing differences include sampling error.
- Each 120 or 400 Hz step has 64 leaves. Each leaf casts the cylinder against a cuboid held at the midpoint yaw. The cuboid centre translates with the heel plus the chord of the half-length rotating arm. Full traversal stops at the first reported contact.
- Adaptive traversal subtracts heel velocity from puck velocity before projecting **both ends** of the relative path into the interval’s midpoint frame. Its enclosing box gives a lower bound on distance to the blade. The rejection threshold in feet is `radius + (0.5 + hypot(0.5, 0.035)) × abs(yaw rate) × interval duration / 2 + guard`. The first arm covers the centre chord, the second covers the corners. This works in either travel direction and includes lateral translation exactly for constant velocities. The guard only determines which intervals to search. The cast dimensions stay fixed.

## Measurements

Two sequential runs on Windows with Node 24.24.0 and Rapier 0.21.0 on December 26, 2026 reproduced the counts and contact timing errors. Wall times below come from the first run and include traversal, excluding game setup and reference calculations. Order, warmup and local CPU load affect wall time. No phone or browser benchmark.

| Rate | Search guard | Bounds |   Casts | Wall ms | Clear false hits | Ambiguous disagreements | Clear hit timing error µs, median / p95 / max |
| ---- | ------------ | -----: | ------: | ------: | ---------------: | ----------------------: | --------------------------------------------: |
| 120  | Full         |      0 | 225,338 |   731.3 |                0 |                       6 |                          2.76 / 8.07 / 129.13 |
| 120  | 2 mm         | 23,566 |   5,458 |    25.1 |                0 |                       6 |                          2.76 / 8.07 / 129.13 |
| 120  | 0.3048 mm    | 18,414 |   2,521 |    10.1 |                0 |                       6 |                          2.76 / 8.07 / 129.13 |
| 400  | Full         |      0 | 748,086 | 2,468.1 |                1 |                       9 |                          2.24 / 4.52 / 110.67 |
| 400  | 2 mm         | 51,046 |  15,253 |    64.2 |                1 |                       9 |                          2.24 / 4.52 / 110.67 |
| 400  | 0.3048 mm    | 30,692 |   3,818 |    22.1 |                0 |                       8 |                           2.24 / 4.48 / 90.89 |

The geometric reference found 336 clear hits, 288 clear misses and 192 ambiguous trajectories per rate. Every method caught all 336 clear hits. Ambiguous disagreements compare hit/miss against the sampled sign only. These cases remain unresolved.

The 2 mm guard preserved **every** full sweep time and classification on these inputs, reducing casts by 97.6% and 98.0%. That includes the full sweep’s 400 Hz false hit. The tighter guard skipped five early 400 Hz reports while the actual separation was still 0.575 to 1.170 mm. In the goalie72/21 velocity control at +12 rad/s and −25 ms, the reported hit had a 1.170 mm gap and the minimum gap stayed positive at 0.453 mm. The narrower search avoided that error here. Neither margin establishes a general tolerance for Rapier.

Use the wider search to reproduce the full scan in this fixture. A future gameplay experiment should independently verify the contact geometry, especially grazes, before acting on a reported hit. It should also record the actual animated heel trajectory and vertical clearance. These measurements cover linear heel motion and constant angular rate only.
