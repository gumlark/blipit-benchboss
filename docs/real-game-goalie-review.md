# Rush and save review

## What to replay

Use the default Stonehaven Summit at Frostport Bolts exhibition in 3D at Realistic speed. The observations below are from the local `game-core7fit` bundle before the release change. The simulation was also run independently from the same seeds. Its clock advances in fifths of a second during play. The TV clock rounds the remaining time up. Use the event ticks to compare builds.

| Seed and camera                      | First period                 | What to look for                                                                                                                                                                                                                                                   |
| ------------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `goalie8`, Rinkside then Seat · goal | Ticks 21–27, 19:57.8–19:56.6 | Yates crosses the blue line, coasts and passes to Ramos. His puck stays almost exactly 1.35 ft ahead and 1.40 ft to one side through a change in skating direction. At release it moves back under his skates.                                                     |
| `goalie8`, Seat · goal               | Ticks 33–41, 19:55.4–19:53.8 | Duran tracks the return pass. From tick 34 to 37 he shifts from y=2.5 to 0.1 ft while retreating less than half a foot. Yates cuts in and shoots at tick 40. Duran spreads the pads and freezes at tick 41. The net and glass partially obscure the finish.        |
| `goalie14`, Crease                   | Ticks 35–38, 19:55.0–19:54.4 | The puck indicator is on Yates's blade, then at his skates while the blade swings forward. Duran drops to stop the shot with his stick. Koivu collects the rebound one tick later. The shooter passes within 1.53 ft of Duran's center and briefly hides the save. |
| `goalie72`, Crease                   | Ticks 21–24, 19:57.8–19:57.2 | Long shot into the catching hand. Duran drops, reaches, then folds over the puck. The camera pushes in during the catch. Check the gap between the highlighted puck and the web before the glove goes down.                                                        |

The 3D checks used Chrome at 1060 × 740, one live match per capture and no replay speed changes. Frame samples were irregular under software rendering. For example the Crease view of `goalie14` showed blade control, release, contact and recovery at approximately 7.14, 7.48, 7.64 and 7.80 seconds after Resume. These capture times include the opening faceoff. They do not measure input latency or establish a frame rate on a player's device.

## Reference movement

The two source videos were decoded at normal speed. I inspected timestamped frames, including denser samples at the crease and during the block. No source frames, audio or footage are included here.

- [Alex Burrows penalty shot](https://commons.wikimedia.org/wiki/File:Alex_Burrows_penalty_shot.webm) by Thomas Quine, [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). At 4.85–5.85 seconds the skater changes the supporting foot as he reaches for the puck. At 6.35–7.35 the trailing skate extends behind and then draws back under the hip. At 7.93–8.27 the puck is wide of the skates and the goaltender is still crouched. At 8.43–8.93 the puck comes across, the pads fan out and the torso follows the lateral reach. By 9.10 the shooter is gliding past with one foot raised. The camera moves and the net obscures the puck, so these are timing cues, not measurements of distance.
- [Simon Edvinsson empty net goal](https://commons.wikimedia.org/wiki/File:Simon_Edvinsson_empty_net_goal.webm) by WMrapids, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). At 1.80–2.60 seconds a trailing teammate stays offset while the carrier approaches the middle. A defender crouches and extends a stick around 2.80–3.20, then slides across the shot lane by 3.80. Other defenders remain deeper. This clip informs rush spacing and shot blocking only. The net is empty.

## Corrections and remaining work

1. **Keep the release on the blade.** The pre-change launch routine replaced the carried puck coordinates with the skater center. The correction uses the current puck for direction, travel time, release tracking and the center-line icing decision. A loose puck from a hit retains the victim's skating action. Recheck the blade and puck indicator in the integrated Crease view after rebuilding.
2. **Show the weight transfer.** For a second or more of a rush the carry offset can stay fixed even as the velocity changes direction. Test the outside skate pushing, the inside leg accepting weight and a distinct coast through the cut. Bind stick reach to the current turn and hand. Keep skating cadence independent of TV frame rate.
3. **Separate saves and recoveries.** Check for a visible push before a lateral slide, the pad edge sealing the ice, and head tracking through the save. For a caught puck, inspect the solved wrist, thumb and web at contact and during the fold. For a rebound, check that the puck separates from the stick before the next touch. Avoid extending every save to make it more legible.
4. **Protect the goalie lane.** Review the crease crossing on `goalie14` from above with collision shapes visible. The center distance and occlusion warrant a check for intersecting skates or pads. A screen alone does not establish a collision.

## Paired release checks

The first post-change engine run preserved all three save ticks and responses. In `goalie14` the release now occurs 1.35 ft forward and 1.40 ft sideways from Yates instead of at his center. The same default teams and unmodified game commands reproduced the saves after JSON checkpoint restores.

For a bounded comparison, run `makeLeague()` and pair club `n % teams.length` with `(n + 7) % teams.length` for `release-review-0` through `release-review-39`. Count skater passes, dumps and shots on the tick of release. A center match means a horizontal distance under 0.001 ft. Shot events count attempts, including shots that do not reach the net.

| Measure across 40 games                  |          Before |      After |
| ---------------------------------------- | --------------: | ---------: |
| Skater releases at center / all releases | 45,984 / 45,989 | 0 / 45,998 |
| Shot events                              |           4,391 |      4,170 |
| Save events                              |           2,208 |      2,132 |
| Goal events                              |             251 |        279 |
| Pass events                              |          40,154 |     40,472 |
| Icing whistles                           |             156 |        133 |
| Offside whistles                         |             492 |        433 |

Changing where the puck starts can change who receives it, later calls and the final result. This small paired check establishes the release correction. It cannot establish scoring balance or predict outcomes across a season. The subsequent correction to the checked player's animation was outside this sample.
