# Equipment recoil in Rapier

An unsupported stick can move away from a shot. At 23 m/s, the test puck kept travelling forward at **12.087 m/s** after striking the middle of a free skater blade. It reversed at **8.804 m/s** against the same blade held at rest by Rapier's kinematic control. This matters when choosing which bodies can recoil. It does not predict how a player's hands or a goalie will respond.

The [standalone experiment](../scripts/equipment-review.mjs) uses Rapier 3D 0.21.0 for every collision. It changes no game state, runtime dependency, screen or accessibility behavior. Use the [isolated install instructions](physics-evaluation.md#repeat) and Node 24. Run from the checkout, pointing to the disposable package outside it.

```sh
node scripts/equipment-review.mjs /path/to/scratch/node_modules/@dimforge/rapier3d-compat
```

## Measurements and assumptions

- The cylindrical puck is 3 inches in diameter and 1 inch thick, with a mass of 170 g. See [NHL Rule 13.1](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=36) and [IIHF Rule 13.1](https://content-delivery-api.iihf.com/media/urwiu40k/iihf-official-rule-book-2026-27.pdf#page=43). Its calculated inertia assumes uniform density.
- [Cross and Lindsey, Table 1, sample 3](https://twu.tennis-warehouse.com/learning_center/hockeyswingweight.php) measured a Bauer Vapor 1X at 422.8 g with a balance point 0.892 m from the butt and swingweight 1,703 kg cm² about a pivot 0.50 m from the butt. Treating the pivot axis as transverse gives a centre moment of `0.1703 − 0.4228 × (0.892 − 0.50)² = 0.1053308608 kg m²`. This supplies one inertia component. The other axes and the off-axis mass distribution are estimates.
- [Pure Goalie lists the senior Bauer Supreme Ultrasonic](https://goalie.purehockey.com/product/bauer-supreme-ultrasonic-composite-goalie-stick-senior/itm/41315-41/) at 608 g for the complete stick. It lists multiple paddle sizes without associating that mass with a specific size. The model assumes a 26-inch paddle. No measured balance point, component weights or swingweight were available for this sample.
- The 23 m/s incoming speed comes from the test setup in [Laboratory Measurements of Ice Hockey Stick Performance, section 5](https://ssl.wsu.edu/documents/2015/10/laboratory-measurements-of-ice-hockey-stick-performance.pdf/#page=4). That study used a pivot. This lab instead releases the stick and varies restitution across **0.20, 0.45 and 0.70** as sensitivity inputs. None is a measured material coefficient.

Each whole stick is one body with angular and linear motion free in all three dimensions. The puck approaches along +X. The handle points from butt to heel along +Z, and the blade extends 60° from that direction toward +Y. This orientation isolates a normal impact on a bench. The table gives **assumed** rectangular dimensions in millimetres, guided by the [NHL stick limits](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=26). The boxes approximate the contact surfaces and use zero density so that only the whole-stick mass and inertia apply.

| Component     | Length | Width | Thickness | Share of mass |
| ------------- | -----: | ----: | --------: | ------------: |
| Skater shaft  |  1,524 |    30 |        20 |        84.47% |
| Skater blade  |    300 |    65 |         6 |        15.53% |
| Goalie handle |  863.6 |    30 |        20 |           40% |
| Goalie paddle |  660.4 |    85 |        15 |           42% |
| Goalie blade  |    356 |    85 |         9 |           18% |

The skater split solves for the measured longitudinal balance. The goalie weights are assumptions. The script sums the centred second moments of the oriented boxes, including the YZ product, substitutes the measured transverse inertia for the skater, then diagonalizes the block for Rapier. Estimated goalie balance is 0.964456 m from the butt with transverse inertia 0.153212 kg m². Moving four percent of total mass between goalie blade and handle in either direction tests sensitivity to that estimate.

## What was checked

A dynamic, initially non-spinning puck travels 46 mm before impact. The stick starts at rest. Its control is an identical kinematic body with prescribed zero velocity, equivalent to a rigid wall at contact. Gravity, ice and friction are off. The lab uses 10,000 Hz, CCD, a 0.1 mm predictive contact distance, one solver iteration and 30 internal iterations. It measures the first impulse at 2 ms and stops before later contacts. These deliberately expensive bench settings do not establish a game timestep.

At ±12° of puck tilt around Z, a single rim leads. The script checks the solver against an independent instantaneous impulse calculation. For impact offset `r` from a body's mass centre and unit normal `n`, that body's inverse effective mass is

```text
1 / mass + (r × n)ᵀ I⁻¹ (r × n)
```

The kinematic body's contribution is zero. The expected impulse is the closing speed times `1 + restitution` divided by the sum of both contributions. The calculation supplies reference values only. Rapier produces all velocities, spins, contact points and impulses. The test compares the separation speed at the contact point, including rotation, and checks that reversing the tilt reverses the puck's Z spin.

Nine configurations × three tilts × three restitutions × two motion types gave **162 trials**. A second fresh world per trial reproduced all reported quantities exactly under Node v24.24.0 on Windows. All free collisions conserved linear and angular momentum within 0.00001 kg m/s and 0.00001 kg m²/s respectively, including the puck's rotated inertia and orbital momentum at impact. Every trial retained at most the incoming kinetic energy. Kinematic controls stayed stationary and absorb external impulse, so momentum conservation applies only to the free pairs.

## Observed first responses

Values below use +12° tilt and restitution 0.45. Signed velocities are X components in m/s. A negative value means a reversal. Spin is the free equipment's angular velocity in rad/s. Skater strikes are 50, 150 and 250 mm along the blade from the heel. Goalie strikes are 200 mm above, at and 250 mm below the paddle midpoint along the shaft.

| Impact           | Free puck | Kinematic control puck | Free stick centre | Stick Y spin | Stick Z spin |
| ---------------- | --------: | ---------------------: | ----------------: | -----------: | -----------: |
| Skater near heel |     7.777 |                 −8.803 |             6.121 |       18.607 |       41.597 |
| Skater centre    |    12.087 |                 −8.804 |             4.388 |        4.855 |     −128.368 |
| Skater near toe  |    17.750 |                 −8.838 |             2.111 |       −1.744 |     −137.835 |
| Upper paddle     |    −0.921 |                 −8.791 |             6.688 |        4.619 |       51.714 |
| Mid paddle       |     1.230 |                 −8.804 |             6.087 |       10.797 |       70.566 |
| Lower paddle     |     5.207 |                 −8.804 |             4.975 |       15.545 |       81.634 |

Adding a hypothetical 185.2 g point mass exactly at the skater stick's centre kept its inertia, geometry and balance fixed. The free centre strike changed from **12.087 to 11.631 m/s**. The kinematic control stayed at −8.804 m/s. At a constant 608 g total goalie mass, changing the assumed goalie blade share from 14% to 22% moved the balance from 0.917 to 1.012 m and shifted the mid-paddle result from 1.401 to 1.072 m/s.

### A flat puck needs more investigation

The upright cylinder presents a line of contact. Its impulse can act away from the midpoint, so a single midpoint calculation is only a comparison. The script logs these differences separately and keeps the conservation and contact-location checks active. Contact displacement is the distance on the stick face between the target and the impulse-weighted manifold position.

| Peak absolute difference |   108 tilted trials |    54 upright trials |
| ------------------------ | ------------------: | -------------------: |
| Contact displacement     |            0.480 mm |             8.522 mm |
| Puck X velocity          |          0.0403 m/s |            3.239 m/s |
| Stick X velocity         |         0.00131 m/s |            0.600 m/s |
| Stick Y / Z spin         | 0.022 / 0.089 rad/s | 0.624 / 11.290 rad/s |
| Puck Z spin              |         4.284 rad/s |        267.779 rad/s |
| Contact restitution      |            0.000935 |                0.141 |

The tilted cases also produced up to **26.655 rad/s of unintended puck Y spin**. Small contact-location errors matter for a light cylinder. An upright puck's midpoint spin discrepancy is too large to use this experiment to tune saves or puck spin. A held stick would also require independent measurements of grip compliance, flex, blade curvature, tape and ice interaction. No skater, glove, net or goalie body participates here. Repeatability at one aligned launch time does not establish accuracy across time steps, launch phases or hardware.
