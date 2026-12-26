# Simulation and player decision audit

## Reproduction

Use Node 24 from the repository root after the immutable workspace install. Choose an output path outside the source tree for the optional raw data.

```sh
node --import tsx scripts/realism.ts 1000 60 ../ice-realism.json
```

The first number counts club pairs and the second counts matched seeds per experiment. Three child processes split the work by seed. Each independently generates two clubs with `makeLeague("clubs-" + pair, 2, "Mix", 80)`. Pair numbers run from 0 through 999. The first game uses club 0 away, club 1 home. The second swaps venues. Both use game seed `"realism-" + pair`. In raw output, flip 1 means swapped. Every game runs the public step loop from opening draw through final. No forced scores, league fixtures, injected incidents or overrides occur in the distribution sample.

The audit checks for a stall, invalid puck coordinates or bench possession on active ticks. Every fifth tick it checks manpower, side, eligibility, duplicate players and finite skater state. At the final it reconciles player shots, shots faced, saves, goals, empty nets and the single shootout point. It checks for goalie control outside the trapezoid behind the goal line, across center, or lasting more than four ticks. It requires one final and a winner. It exits unsuccessfully on a failed invariant or a mismatch among worker source fingerprints. These fingerprints identify the source used at worker startup. They include league files, so formatting or unrelated league edits can change them. Elapsed time is diagnostic and varies by machine.

## What changed during development

Eight sweeps used the same 1,000 regular season pairs. The first added 288 matched experiments and each subsequent sweep added 720. These are 21,328 full simulations across eight engine revisions, with 2,000 games per distribution. The reused seeds are deliberate and the revisions should not be pooled as independent observations.

| Per game                                  | Original sweep 470cd20e | Puck revision 2a8585c8 | Third sweep 8ca7e411 | Fourth sweep 299d2df2 | Fifth sweep d8d82abc |
| ----------------------------------------- | ----------------------: | ---------------------: | -------------------: | --------------------: | -------------------: |
| Shots on goal                             |                   55.82 |                  59.43 |                59.49 |                 58.53 |                58.64 |
| Goals excluding shootout winner           |                    5.21 |                   5.97 |                 4.67 |                  5.74 |                 5.79 |
| Pass releases                             |                1,218.39 |                 953.67 |               953.45 |                953.24 |               953.44 |
| Passes settled by a teammate              |                   50.4% |                  81.6% |                81.6% |                 81.7% |                81.7% |
| Possession changes                        |                1,238.02 |                 357.32 |               357.57 |                357.29 |               357.44 |
| Successive changes under one second apart |                  283.47 |                   6.52 |                 6.46 |                  6.68 |                 6.66 |
| Shot blocks                               |                    1.60 |                  29.28 |                29.34 |                 28.68 |                28.66 |
| Empty net goals                           |                    0.54 |                   0.66 |                 0.28 |                  0.23 |                 0.24 |

The original puck recovery credited every opposition pickup as a takeaway and gave all skaters in reach a clean interception. Pair 669, flip 0, changed hands 1,566 times. The revised contact and flight tests account for stick position, opponent awareness and receiver priority. The audit still counts every cross-team recovery and interception, including pickups recorded as a carry. This keeps the comparison independent of the relabeling.

The second sweep found that the trailing club in pair 50, flip 0, conceded six empty net goals in the final 97 seconds. The automated coach continued with an extra skater despite a growing deficit. Another concern was that 76% of saves were described as screened. The third revision limits automatic pulls to a one or two goal deficit with control in the attacking half. Screen recognition now tests the actual sightline and excludes the shooter. Screened saves fell to 8.9% of all saves in the third sweep. Scoring also dropped to 4.67 goals per game, prompting a further shot conversion adjustment.

In the third sweep, two ejections and an ongoing penalty in pair 812, flip 1, left the same skater filling repeated vacancies across line changes for 449.6 seconds. On the fourth revision this game's longest shift was 127.8 seconds.

In sweep four, pair 959, flip 0, reached 299.6 seconds and 11 games exceeded four minutes. After the fifth revision, the same pair topped out at 138.2 seconds. Games above three minutes dropped from 119 to 53. None exceeded four minutes. Pair 812, flip 1, still topped out at 127.8 seconds.

### Goalie changes

In sweep six (`7f9669fb`), the goaltender began reading loose pucks, moving around the posts, handling passes and choosing between a freeze, a quick outlet and a steered rebound. The rink follows [the NHL trapezoid dimensions in Rule 1.8](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=13). [Rule 27.8](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=55) lists a different starting distance from the posts. Both the painted lines and the simulation use Rule 1.8. A goalie tests the puck location and declines a restricted play behind the line. The half-width is eleven feet at the goal line, growing to fourteen at the end boards. The goalie avoids pursuing a potential icing because [the icing rule](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=134) allows officials to waive the call when the goalie moves to play the puck.

Sweep six flagged 40 shot accounting discrepancies. Every game still balanced shots with saves plus goals and shots faced plus empty net goals. The independent check summed only skater shots and missed goalie clearances reaching the opposite net. The check now includes all players, with separate goalie shot and goal counts. Goalie rims now carry the usual icing risk at even strength and on the power play.

Sweep seven (`a9248edf`) produced zero errors across 2,000 regular-season games. It found 45 goalie shots on goal and no goalie goals. The averages were 5.65 goals, 58.45 shots, 23.98 goalie controls including 4.35 behind the net, 19.07 passes and 4.91 rims. A separate check of the radio script in 12 games used `pressure-N` for club seeds, `puck-N` for game seeds and N from zero to eleven. All 283 recorded goalie releases had matching radio calls when the booth was available. The 59 with an opposing skater within nine feet of the puck at acquisition took 0.21 seconds on average, versus 0.39 seconds for 224 with more space. The longest delay was 0.6 seconds, and every controlled puck stayed within 3.46 feet of the goalie center. No goalie cut through the net footprint on those sampled ticks.

Another check on this revision changed one attribute of the away starting goalie, slot 18, in five pairs per attribute. The clubs used `ratings-N` and the games `checks-N`, for N from zero to four. Reflexes, awareness, skating and passing started at 66. A single rating changed from 30 to 95 or the hand changed from left to right. Final box scores differed in all five pairs each for reflexes, awareness, passing, skating, defense, aggression, creativity and hand. Discipline changed three of five and stamina changed one. Before the goalie revision, only reflexes, awareness and aggression affected these same checks. This is a sensitivity check. Five paired games cannot establish the size or direction of each effect.

### Long shifts

Three games in sweep seven had shifts over four minutes. In pair 881, flip 1, skater 23 was sent to the bench at ticks 7381, 7638 and 7717. Each change was cancelled, including one that lasted only a tick while a teammate's pass was in flight. Pairs 93, flip 1, and 481, flip 0, each kept an already tired defender on the first penalty kill unit. After 90 seconds a covered change now proceeds for one skater through neutral ice or a teammate's loose pass. A dangerous opposing entry still cancels that change. On the first penalty kill draw the coach can send the relief unit if fewer overdue skaters must stay out. The same slots in pairs 93, 481 and 881 went from observed shifts of 257, 249.2 and 275.4 seconds to peaks of 100, 129.2 and 98.4 seconds respectively in direct full-game replays.

Between the seventh and eighth sweeps, the average longest shift fell from 127.35 to 123.49 seconds. Games with a shift over 150 seconds fell from 228 to 132. Games over 180 seconds fell from 43 to 23 and games over 240 seconds fell from three to zero. Total shift starts increased by 1.28 per game.

## Sweep 8 (154b66d1)

The 2,000 games and 720 matched experiments finished in 344.8 seconds in three workers on the development machine. There were 0 invariant failures. Quantiles use the observation at the lower integer index of the sorted values.

| Metric per game                  |   Mean | Minimum |    5th | Median |   95th | Maximum |
| -------------------------------- | -----: | ------: | -----: | -----: | -----: | ------: |
| On-ice goals                     |   5.72 |       0 |      2 |      5 |     10 |      15 |
| Shots on goal                    |  58.49 |      30 |     46 |     58 |     72 |      83 |
| Shot releases                    |  112.5 |      74 |     96 |    112 |    129 |     150 |
| Mean shot distance in feet       |  17.79 |   14.33 |  15.93 |  17.72 |  19.92 |   21.75 |
| Blocks                           |  28.38 |      12 |     20 |     28 |     38 |      52 |
| Passes                           | 977.11 |     862 |    917 |    975 |   1050 |    1119 |
| Cross-team pickups               | 360.24 |     278 |    318 |    358 |    411 |     472 |
| Rapid pickups                    |   8.16 |       0 |      3 |      8 |     14 |      21 |
| Hits                             |  43.87 |      21 |     32 |     44 |     56 |      74 |
| Penalty events                   |  10.45 |       0 |      5 |     10 |     17 |      24 |
| Fight stoppages                  |   0.29 |       0 |      0 |      0 |      1 |       4 |
| Offside whistles                 |  10.22 |       1 |      5 |     10 |     16 |      25 |
| Icing whistles                   |   9.09 |       0 |      4 |      9 |     15 |      21 |
| Faceoffs                         |  63.98 |      39 |     51 |     64 |     77 |      97 |
| Skater shift starts              | 805.95 |     735 |    772 |    804 |    847 |     901 |
| Average shift in seconds         |  43.69 |   39.57 |  41.76 |  43.71 |  45.57 |   47.51 |
| Longest shift in seconds         | 123.49 |      91 |  102.2 |  120.6 |  154.2 |   231.8 |
| Longest loose puck in seconds    |  13.47 |     7.6 |     10 |     13 |     18 |      18 |
| Peak puck speed in ft/s          | 115.59 |  111.46 | 113.57 | 115.41 | 118.07 |  131.26 |
| Goalie controls                  |  24.01 |       8 |     16 |     24 |     33 |      42 |
| Goalie controls behind the net   |   4.32 |       0 |      1 |      4 |      8 |      14 |
| Goalie passes                    |  19.06 |       4 |     12 |     19 |     27 |      34 |
| Goalie passes to intended skater |  13.69 |       3 |      8 |     13 |     20 |      28 |
| Goalie rims                      |   4.95 |       0 |      1 |      5 |      9 |      14 |
| Rebounds                         |  24.24 |      10 |     16 |     24 |     33 |      44 |
| Covered puck whistles            |  22.35 |       7 |     14 |     22 |     31 |      44 |

- Home teams won 49.85% of games, with a two-standard-error band of ±2.0 percentage points computed across the 1,000 pair averages. Mean shots were 29.06 away and 29.43 at home. A small venue effect could fit this sample.
- 16.20% went to overtime and 10.00% reached a shootout. 6 games were goalless through overtime and 717 finished one goal apart. The pooled goalie save fraction was 0.9057, excluding empty nets. Mean power play goals were 1.01 and shorthanded goals 0.36.
- Of 360.24 possession changes, 211.93 were credited takeaways including 169.91 interceptions. The balance were uncredited recoveries. 71.1% of passes reached the intended skater. The puck was free in 16.9% of in-play ticks on average, including time in flight.
- Goalies reached their intended receiver on 71.9% of their passes, and were credited with 45 shots and 0 goals across all 2,000 games. A control starts when the goalie takes possession. It counts a save set down for a pass and excludes a freeze or a loose rebound.

### Position and decision samples

The sweep observed every fifth tick during play, for 70,387,216 active skater samples. Position and decision checks use different measurements.

- On 1.74% of team samples, two or more skaters intended to pressure or retrieve. On 1.79% at least three were physically within eight feet of the puck. Creating space occupied 16.7% of individual skater samples.
- When opponents controlled the puck inside the defending blue line against a short-handed team, 97.8% of samples had two defenders assigned to protect the slot. At any strength against an opposing carrier within 34 feet of the goal line or deeper, 96.9% had a skater within the defensive rectangle, extending 18 feet either side of center and 34 feet ahead of the goal line to the end boards.
- Goalies were within ten feet of the goal center in 99.99% of defending zone samples, excluding goalie changes. They showed a seal-post intention in 34.09 samples per game and 8.5% of saves were called through traffic. An empty net was present in 39.41 combined team-seconds per game, including delayed penalties.
- Skaters used a remembered puck position in 7.3% of traces that reported vision. Late even-strength decision traces during the last five minutes of the third averaged 9.1 risk points leading and 86.6 trailing, out of 100.
- Teams called 154.2 changes per game. An average of 498.2 skater samples per game came within the first second of a shift in the bench-side strip, within 35 feet of center and at least 15 feet toward the bench. A call can change several players. Individual skaters spent 4.03% of sampled time heading for the gate and 0.81% below 32% energy.
- Skaters averaged a net displacement of 13.1 feet per observed second. 4.9% of intervals moved less than half a foot. 3.61% reversed heading over 120 degrees with speeds above ten feet per second at both ends. These movements merit visual inspection. A quick direction change can be deliberate.

### Outliers for replay

- The highest scoring game was pair 83, flip 1, score 10–5. Pair 955, flip 0 had 83 shots on goal. Pair 903, flip 0 had 472 changes of possession.
- The longest skater shift was 231.8 seconds in pair 744, flip 0, global slot 3, tick 8270. This sample records one shift age per second. The actual change can occur several ticks later.
- All three remaining shifts that exceeded 210 seconds were inspected tick by tick. In pair 744, flip 0, two overlapping penalties reduced the team from five skaters to three. Slot 3 stayed on the penalty kill as the sole forward through the two-player disadvantage. Pair 505, flip 0, slot 15 also killed overlapping penalties and had a protected icing draw. Pair 907, flip 0, slot 17 lost opportunities to change on turnovers, regained the puck and faced two consecutive protected icing draws. Those sequences warrant further tuning if their frequency stays high.
- On rerun, pair 50, flip 0, produced 0 empty net goals. The sweep maximum was 2 in pair 38, flip 0. Pair 669, flip 0, dropped to 399 possession changes.

## Matched experiments

Each row compares 60 pairs from a separate seed range starting at 100000. Both games in each pair begin with identical clubs, sides and seed. One input changes. For the skill tests, skating and passing are held at 65 and awareness at 68 in both arms. The first center is away slot 0. Goalie rows use the starting goalie. The seed selects the world. A changed decision can send play down a different path, so a single seed is insufficient.

The table shows the raw mean difference and two standard errors of the paired differences, rounded. The uncertainty column is descriptive. A range crossing zero gives weak evidence of direction. These estimates are specific to the chosen conditions and do not calibrate individual ratings against NHL players.

| Change and measured response                            |    Low |   High | Change | ±2 SE | Positive pairs |
| ------------------------------------------------------- | -----: | -----: | -----: | ----: | -------------: |
| Center shot 38 to 95, shots                             |   2.62 |   4.50 |   1.88 |  0.62 |             41 |
| Center shot 38 to 95, goals                             |   0.22 |   0.65 |   0.43 |  0.21 |             25 |
| Goalie reflexes 38 to 95, save fraction                 |  0.843 |  0.936 |  0.093 | 0.024 |             51 |
| Center aggression 38 to 95, hits                        |   1.00 |   1.88 |   0.88 |  0.41 |             34 |
| Center aggression 38 to 95, penalty minutes             |   0.52 |   1.15 |   0.63 |  0.70 |             16 |
| Center creativity 38 to 95, pass attempts               |  41.10 |  46.87 |   5.77 |  3.09 |             37 |
| Initial center energy 0.14 to 1, early distance in feet | 382.17 | 450.50 |  68.33 | 29.36 |             46 |
| Initial center energy 0.14 to 1, early puck seconds     |   3.97 |   4.85 |   0.88 |  0.94 |             35 |
| Protect to Attack, pinching skater-seconds              |   3.83 | 464.38 | 460.55 | 21.90 |             60 |
| Protect to Attack, team shots on goal                   |  29.58 |  35.33 |   5.75 |  1.99 |             43 |
| Protect to Attack, team scoreboard goals                |   2.70 |   3.22 |   0.52 |  0.53 |             28 |

Early movement integrates skating speed over the opening 185 ticks, just under 37 seconds including the opening draw. The fatigue condition changes initial energy only, so later recovery can erase part of the effect. Pinching counts the number of active skaters indicating a pinch each sampled second. A player can contribute more than one second to a single pinch.

Higher shooting skill increased attempts on net and goals. Higher reflexes improved the save fraction. More aggressive skaters recorded more hits. Fresh skaters covered more ice. The attacking strategy increased pinching and shots on goal. More creative skaters attempted 5.77 additional passes per game, above two paired standard errors in this sweep. That effect fell just below the same threshold in sweep seven. Differences in penalty minutes, early possession and team goals remain inconclusive.

## Normal speed viewing and listening

In Chromium, a production build ran the default clubs with game seed `realism-669`. Checked Classic at Normal speed, the 3D Director at Realistic speed, a replay around the first goal and Radio. The near-side carrier crossed the line with wide support and the goalie shifted toward the shot. Multiple defenders overlapped in Classic at 19:57. In the crowded 3D approach the puck became obscured before crossing the line. Both findings went to the rendering owners. The scene engineer added a high-contrast locator in traffic. This visual inspection predates that change.

An independent listener caught opening commentary covering the draw, a shot without an outcome and a long series of passes without analysis. A subsequent 45-second Chromium Web Audio pass with seed `critic4` at normal speed played 35 decoded voice segments. The opening named Inoue on the draw, the next shot was called as a miss for Toma and Mara commented on covering the points. A further check forced the shot result to arrive 100 milliseconds after the attempt. The narrator played a 0.547 second name followed by a 1.132 second result, with no duplicate or cut-off surname. These checks produced no script errors. This is a short sample. Listener preference, every arena angle and real mobile audio hardware remain unmeasured.

## Limits

These are measurements of the game. No external hockey tracking dataset was used for this audit. Puck and skater coordinates, logged decisions and event counts are observable proxies. An intent to defend the slot does not guarantee a prevented goal. Visual observations cover sampled sequences only. League fatigue over a season, human coaching and endless playoff overtime are outside the regular season sweep.
