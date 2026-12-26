# Simulation and player decision audit

## Reproduction

Use Node 24 from the repository root after the immutable workspace install. Choose an output path outside the source tree for the optional raw data.

```sh
node --import tsx scripts/realism.ts 1000 60 ../ice-realism.json
node --import tsx scripts/realism.ts 1000 60 ../ice-independent.json 1000
```

The first number counts club pairs and the second counts matched seeds per experiment. Three child processes split the work by seed. Each independently generates two clubs with `makeLeague("clubs-" + pair, 2, "Mix", 80)`. Pair numbers run from 0 through 999 in the first command. The optional final number offsets both club and matched seed ranges. The second command checks pairs 1000 to 1999 and matched seeds 101000 to 101059. The first game uses club 0 away, club 1 home. The second swaps venues. Both use game seed `"realism-" + pair`. In raw output, flip 1 means swapped. Every game runs the public step loop from opening draw through final. No forced scores, league fixtures, injected incidents or overrides occur in the distribution sample.

The audit checks for a stall, invalid puck coordinates or bench possession on active ticks. Every fifth tick it checks manpower, side, eligibility, duplicate players and finite skater state. At the final it reconciles player shots, shots faced, saves, goals, empty nets and the single shootout point. It checks for goalie control outside the trapezoid behind the goal line, across center, or lasting more than four ticks. At each save contact it verifies reach, reported equipment and the catching side. Loose rebounds must begin at impact and travel away from goal. It requires one final and a winner. It exits unsuccessfully on a failed invariant or a mismatch among worker source fingerprints. These fingerprints identify the source used at worker startup. They include league files, so formatting or unrelated league edits can change them. Elapsed time is diagnostic and varies by machine.

## What changed during development

Ten sweeps used the same 1,000 regular season pairs. The first added 288 matched experiments and each subsequent sweep added 720. One further sweep used 1,000 new pairs and 720 matched experiments. A twelfth sweep repeated those new pairs and interventions after a physical contact correction. Across the twelve sweeps there were 32,208 full simulations. The reused seeds are deliberate and the revisions should not be pooled as independent observations.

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

Sweep eight (`154b66d1`) had 5.72 goals and 58.49 shots per game with a .9057 pooled save fraction. The three shifts above 210 seconds occurred during overlapping penalties (pairs 744 and 505, flip 0) and successive protected icing draws after turnovers (pair 907, flip 0).

### Shot trajectory and goalie reach

An 80-game control (pairs 0–39, both venues) before revision nine yielded 4,158 regular save contacts. Median impact height was 0.44 feet. Of those saves, 55.7% were within six inches of the ice and 85.6% were below 18 inches. The 5th and 95th percentiles of release speed were 69.4 and 78.2 mph. Save logic read lateral direction at the line, even when the incoming puck crossed the goalie's body between contact and the line. The recorded side was wrong on 1,598 saves. Pair 32, flip 0, tick 17516 showed a supposed catch 7.31 feet to the side. Forwards also tipped the same shot repeatedly across consecutive substeps. Six hundred redirected shots generated 1,264 tips.

A controlled rerun of the same pairs changed flight and goalie response first. Shooters chose low, middle and high targets with a flight-time dependent release. Longer attempts carried extra speed. A deflection changed the lateral and vertical velocities once. The shot was evaluated at the crossing plane and the goalie tested against the incoming segment. Reach used actual height, reflexes, trajectory and distance. A beaten goalie could no longer receive credit for a catch outside that reach. Body, stick, pads, catching glove and blocker used the same cutoffs and handedness as the 3D pose.

- The 4,609 save contacts in this rerun had median height 1.04 feet. 28.0% were at most six inches high and 64.9% at most 18 inches high. Maximum lateral offset was 3.40 feet. The 5th and 95th release speed percentiles were 49.5 and 76.3 mph. All 607 tipped shots had one tip.
- The trace agreed with the incoming catching side on every glove and blocker contact. Of 947 glove saves 212 rebounded (22.4%). Of 1,043 blocker saves 643 rebounded (61.6%). Rebound lift ranged from −6.96 to +6.00 ft/s, following a previous fixed 4 ft/s.
- Goals per game in this small trial changed from 5.58 to 5.39 and shots from 57.66 to 63.15. The full sweep below includes a second set of changes to defending and shooter decisions.

### Rushes and defensive recovery

The transition check looked for a carrier skating forward at over 16 ft/s, between 32 and 62 feet beyond center, within 20 feet of the middle. It required an opposing goalie and no opposing skater within 25 feet of the middle who was ahead of or less than five feet behind the carrier. An episode ended on loss of possession or the next shot, pass, whistle, hit, takeaway or dump. This flags opportunities including odd-man rushes. The definition does not require an isolated shooter.

In the 80 games after the goalie revision this yielded 4,350 episodes (54.4 per game). The carrier passed on 3,592 and shot on 681. A weak-side defender stays deeper while a partner supports the puck. Defenders pivot earlier on an advancing rush and recover inside when beaten. In this trial, a carrier with at least six feet of separation chose between a wrist shot and a forehand fake followed by a cut, with skating, creativity, risk and energy influencing the decision. A recovering defender can cancel the move.

A 40-game check (pairs 0–19 with both venues) then found 196 episodes, averaging 4.9 per game. Of those, 135 ended with shots and 56 with passes. There were 67 dedicated breakaway releases and 62 deke releases, including 14 goals of each kind. The different observation and decision cutoffs mean these totals need not coincide. Both changes were applied together, so the test does not isolate the contribution of each.

### Decision order and venue bias

The ninth sweep (`212f4e10`) reached 6.25 goals and 61.70 shots per game. Its 110,718 contacts yielded 25.7% rebounds from the glove and 62.7% from the blocker. The invariants passed, but home clubs won only 46.55% of games, below 50% by more than two standard errors of the paired venue averages. Across the 1,000 pairs the away club averaged 31.29 shots and 3.32 scoreboard goals versus 30.41 and 2.99 at home.

- In the 15–3 outlier (pair 99, flip 0) the away club led 51–24 in shots on goal and 12–2 in breakaway releases. Four goals followed these rushes. Two goalie goals in the sweep came on short-handed clearances, pairs 679 and 989, flip 1.
- Nineteen games had a shift over 180 seconds. No shift exceeded 240 seconds. The four shifts over 210 seconds all involved killing penalties. In pair 398, flip 0, skater 3 reached 220.8 seconds after the penalty expired. In pair 978, flip 0, skater 23 had a change recalled after the penalty and then had a protected icing draw. Pair 68, flip 0, skater 35 spent most of a long shift killing a penalty. Pair 11, flip 1, skater 15 covered overlapping penalties and made multiple attempts to leave.
- In the 60 paired interventions, increased shooting skill raised shots on target. Greater reflexes raised save fraction. Fresh skaters covered more ice and spent more time with the puck. Attacking tactics raised pinches and team shots. Changes in individual goals, hits, penalty minutes, pass attempts and team goals fell below two paired standard errors.

The initial order test used pairs 0–129 with both venues. The control reproduced the original score in all 260 games. Each variant kept player parameters and world seed fixed. Reversing iteration in the skating loop reversed the excess of breakaways. The first team's pursuers had moved before the second team's carriers read the gap. Each team now decides from the same positions before movement. The sensitivity test used a six-foot cutoff throughout.

| Read order               | Away breakaway releases | Home breakaway releases | Away rush goals | Home rush goals | Away tips | Home tips |
| ------------------------ | ----------------------: | ----------------------: | --------------: | --------------: | --------: | --------: |
| Away skates first        |                     512 |                     265 |             118 |              64 |     1,113 |       823 |
| Home skates first        |                     250 |                     543 |              58 |             113 |     1,069 |       843 |
| Decide first, then skate |                     591 |                     570 |             107 |             113 |     1,120 |       855 |

A second effect remained on deflections because all away sticks used to be checked before any home sticks. The simulation now tests bodies in the direction of flight. To retain about three projected breakaway releases per game after synchronizing the read, a second trial compared seven, eight and nine feet of separation over pairs 0–59 with both venues. Their rates were 3.36, 2.84 and 2.28 releases per game. The selected eight-foot threshold gave 176 away and 165 home breakaway releases, with 417 away and 446 home tips. The frequency target preserves the previous overall pacing. No published pro tracking threshold was fitted.

## Sweep 10 (f38f053d)

The 2,000 games and 720 matched experiments finished in 479.6 seconds in three workers on the development machine. There were 0 invariant failures. Quantiles use the observation at the lower integer index of the sorted values.

| Metric per game                  |   Mean | Minimum |   5th | Median |   95th | Maximum |
| -------------------------------- | -----: | ------: | ----: | -----: | -----: | ------: |
| On-ice goals                     |   6.09 |       0 |     3 |      6 |     11 |      18 |
| Shots on goal                    |  62.07 |      38 |    50 |     62 |     76 |      88 |
| Shot releases                    | 112.75 |      82 |    96 |    112 |    130 |     146 |
| Mean shot distance in feet       |  16.94 |   13.89 | 15.26 |  16.93 |  18.73 |   20.68 |
| Blocks                           |  29.12 |      12 |    21 |     29 |     38 |      51 |
| Passes                           | 979.95 |     873 |   925 |    977 |   1042 |    1138 |
| Cross-team pickups               | 347.79 |     279 |   307 |    346 |    395 |     455 |
| Rapid pickups                    |   7.47 |       0 |     3 |      7 |     13 |      25 |
| Hits                             |  46.09 |      23 |    34 |     46 |     59 |      72 |
| Penalty events                   |   10.6 |       0 |     5 |     10 |     17 |      24 |
| Fight stoppages                  |   0.33 |       0 |     0 |      0 |      1 |       4 |
| Offside whistles                 |  12.95 |       2 |     7 |     13 |     20 |      27 |
| Icing whistles                   |   3.81 |       0 |     1 |      4 |      7 |      11 |
| Faceoffs                         |  64.66 |      41 |    51 |     64 |     79 |      91 |
| Skater shift starts              | 811.57 |     737 |   777 |    810 |    855 |     899 |
| Average shift in seconds         |  43.33 |   38.86 | 41.31 |  43.36 |  45.27 |   47.68 |
| Longest shift in seconds         | 120.95 |    86.2 |  99.6 |  118.4 |  150.4 |   210.6 |
| Longest loose puck in seconds    |  12.85 |       7 |   9.2 |   12.8 |     18 |      18 |
| Peak puck speed in ft/s          | 122.58 |  102.37 | 115.4 | 122.74 | 129.15 |  134.85 |
| Goalie controls                  |  19.29 |       7 |    12 |     19 |     27 |      39 |
| Goalie controls behind the net   |   2.17 |       0 |     0 |      2 |      5 |       8 |
| Goalie passes                    |  15.85 |       5 |     9 |     16 |     23 |      32 |
| Goalie passes to intended skater |  11.79 |       1 |     6 |     12 |     18 |      25 |
| Goalie rims                      |   3.44 |       0 |     1 |      3 |      7 |      13 |
| Rebounds                         |  25.79 |       8 |    17 |     26 |     35 |      47 |
| Covered puck whistles            |  24.89 |      10 |    17 |     25 |     34 |      44 |
| Tips                             |   7.56 |       1 |     3 |      7 |     12 |      19 |
| Breakaway dekes with release     |    1.3 |       0 |     0 |      1 |      4 |       8 |
| Breakaway wrist shots            |   1.52 |       0 |     0 |      1 |      4 |       8 |
| Breakaway goals                  |   0.57 |       0 |     0 |      0 |      2 |       4 |

- Home teams won 50.45% of games, with a two-standard-error band of ±2.0 percentage points computed across the 1,000 pair averages. Mean shots were 31.16 away and 30.91 at home. The home win estimate was within two paired standard errors of 50%.
- 15.80% went to overtime and 6.60% reached a shootout. 3 games were goalless through overtime and 658 finished one goal apart. The pooled goalie save fraction was 0.9056, excluding empty nets. Mean power play goals were 1.10 and shorthanded goals 0.44.
- Of 347.79 possession changes, 206.41 were credited takeaways including 159.85 interceptions. The balance were uncredited recoveries. 73.0% of passes reached the intended skater. The puck was free in 15.1% of in-play ticks on average, including time in flight.
- Away clubs had 2,763 breakaway releases and 535 goals off them. The home totals were 2,885 and 607. Tips numbered 7,608 away and 7,504 at home. These counts include both directions of attack.
- Goalies reached their intended receiver on 74.4% of their passes, and were credited with 34 shots and 0 goals across all 2,000 games. A control starts when the goalie takes possession. It counts a save set down for a pass and excludes a freeze or a loose rebound.

### Shot and save samples

The 225,506 measured live attempts averaged 59.7 mph and reached 91.9 mph. The 111,746 save contacts averaged 1.19 feet above the ice and 1.06 feet to the side. The largest lateral offset was 3.63 feet. 27.3% arrived at or below six inches, 66.2% at or below 18 inches, and 7.6% above 30 inches. Live rebounds averaged 28.14 ft/s with a mean vertical component of 1.44 ft/s. Penalty shots and shootouts use a separate approach sequence.

| Contact |  Saves | Rebounds | Rebound fraction |
| ------- | -----: | -------: | ---------------: |
| Stick   | 10,226 |    5,135 |            50.2% |
| Pad     | 44,664 |   22,701 |            50.8% |
| Chest   |  7,877 |    2,207 |            28.0% |
| Glove   | 24,626 |    6,390 |            25.9% |
| Blocker | 24,353 |   15,152 |            62.2% |

The defense held a gap on 8.4% of sampled skater decisions and attempted to recover inside on 1.1%. Of 5,648 attempts labeled as a breakaway deke or wrist shot, 4,625 were followed by a shot on goal and 1,142 scored. Tip and change events can intervene.

### Position and decision samples

The sweep observed every fifth tick during play, for 70,293,285 active skater samples. Position and decision checks use different measurements.

- On 1.19% of team samples, two or more skaters intended to pressure or retrieve. On 1.51% at least three were physically within eight feet of the puck. Creating space occupied 16.6% of individual skater samples.
- When opponents controlled the puck inside the defending blue line against a short-handed team, 98.1% of samples had two defenders assigned to protect the slot. At any strength against an opposing carrier within 34 feet of the goal line or deeper, 99.7% had a skater within the defensive rectangle, extending 18 feet either side of center and 34 feet ahead of the goal line to the end boards.
- Goalies were within ten feet of the goal center in more than 99.99% of defending zone samples, excluding goalie changes. They showed a seal-post intention in 26.43 samples per game and 8.1% of saves were called through traffic. An empty net was present in 39.34 combined team-seconds per game, including delayed penalties.
- Skaters used a remembered puck position in 7.6% of traces that reported vision. Late even-strength decision traces during the last five minutes of the third averaged 9.0 risk points leading and 86.8 trailing, out of 100.
- Teams called 154.8 changes per game. An average of 488.5 skater samples per game came within the first second of a shift in the bench-side strip, within 35 feet of center and at least 15 feet toward the bench. A call can change several players. Individual skaters spent 3.99% of sampled time heading for the gate and 0.76% below 32% energy.
- Skaters averaged a net displacement of 13.2 feet per observed second. 3.1% of intervals moved less than half a foot. 3.77% reversed heading over 120 degrees with speeds above ten feet per second at both ends. These movements merit visual inspection. A quick direction change can be deliberate.

### Outliers for replay

- The highest scoring game was pair 76, flip 1, score 8–10. Each side had 35 shots and the teams combined for six power-play goals. Pair 99, flip 0, previously 15–3, finished 5–3 with five visiting breakaway releases and one at home. Pair 393, flip 1, had 88 shots on goal. Pair 254, flip 1, had 455 changes of possession.
- The longest sampled skater shift was 210.6 seconds in pair 749, flip 0, global slot 23, tick 7980. 10 games had a sampled shift over three minutes and 0 over four minutes. Skater 23 killed a penalty before a proposed change at tick 7474 was recalled at 7493. A subsequent change at 7668 was also recalled, and the skater began heading for the bench at 7957. The four longest games by shift in sweep nine, pairs 398, 978, 68 and 11, now peaked at 91.2, 159.2, 121.4 and 107.4 seconds in their original venues.
- On rerun, pair 50, flip 0, produced 0 empty net goals. The sweep maximum was 2 in pair 9, flip 0. Pair 669, flip 0, dropped to 431 possession changes.

## Matched experiments

Each row compares 60 pairs from a separate seed range starting at 100000. Both games in each pair begin with identical clubs, sides and seed. One input changes. For the skill tests, skating and passing are held at 65 and awareness at 68 in both arms. The first center is away slot 0. Goalie rows use the starting goalie. The seed selects the world. A changed decision can send play down a different path, so a single seed is insufficient.

The table shows the raw mean difference and two standard errors of the paired differences, rounded. The uncertainty column is descriptive. A range crossing zero gives weak evidence of direction. These estimates are specific to the chosen conditions and do not calibrate individual ratings against NHL players.

| Change and measured response                            |    Low |   High | Change | ±2 SE | Positive pairs |
| ------------------------------------------------------- | -----: | -----: | -----: | ----: | -------------: |
| Center shot 38 to 95, shots                             |   3.13 |   5.05 |   1.92 |  0.75 |             41 |
| Center shot 38 to 95, goals                             |   0.28 |   0.80 |   0.52 |  0.22 |             32 |
| Goalie reflexes 38 to 95, save fraction                 |  0.840 |  0.930 |  0.090 | 0.019 |             55 |
| Center aggression 38 to 95, hits                        |   1.15 |   1.55 |   0.40 |  0.45 |             26 |
| Center aggression 38 to 95, penalty minutes             |   0.85 |   0.93 |   0.08 |  0.82 |             14 |
| Center creativity 38 to 95, pass attempts               |  43.03 |  45.18 |   2.15 |  2.66 |             31 |
| Initial center energy 0.14 to 1, early distance in feet | 383.78 | 474.11 |  90.34 | 25.56 |             53 |
| Initial center energy 0.14 to 1, early puck seconds     |   3.85 |   5.24 |   1.39 |  0.88 |             39 |
| Protect to Attack, pinching skater-seconds              |   5.27 | 465.83 | 460.57 | 22.03 |             60 |
| Protect to Attack, team shots on goal                   |  30.90 |  36.35 |   5.45 |  1.92 |             41 |
| Protect to Attack, team scoreboard goals                |   3.18 |   3.25 |   0.07 |  0.71 |             25 |

Early movement integrates skating speed over the opening 185 ticks, just under 37 seconds including the opening draw. The fatigue condition changes initial energy only, so later recovery can erase part of the effect. Pinching counts the number of active skaters indicating a pinch each sampled second. A player can contribute more than one second to a single pinch.

The higher shot rating increased shots on goal and scoring. Greater reflexes raised save fraction. A fresh center covered more ice and had more puck time. Attack increased pinching and team shots. These changes exceeded two paired standard errors. Increases in hits, penalty minutes, pass attempts and team goals remained below two paired standard errors. The controlled decisions below separate opportunities from raw game totals.

## Independent sample (30fcd395)

The second command used new club and matched seed ranges. Its 2,000 games and 720 matched experiments finished in 376.8 seconds with 0 invariant failures. Decision order and separation were fixed before this sample. The fingerprint includes an update to presentation frames with phase and wait fields. The simulation rules and decision logic were unchanged.

- 50.10% home wins with a two-standard-error band of ±2.03 percentage points. Away and home breakaway attempts totaled 2,880 and 2,866, respectively. Tips totaled 7,587 and 7,462.
- Mean goals 6.15, mean shots 62.30, pooled goalie save fraction 0.9048. Overtime 16.65%, shootouts 6.55%. Of 112,101 saves with an impact record, 27.3% were at most six inches high. Rebounds followed 25.6% of glove saves and 62.7% of blocker saves.
- 10 games included a shift over 180 seconds and 0 exceeded 240 seconds. The longest sampled shift reached 211.4 seconds in pair 1851, flip 0, slot 15. The short-handed team played through overlapping penalties. Two proposed changes were recalled during the second penalty, with a third started at tick 7265 after it expired. Pair 1192, flip 1, finished 7–10 with two empty net goals.

| Change and measured response                            |    Low |   High | Change | ±2 SE | Positive pairs |
| ------------------------------------------------------- | -----: | -----: | -----: | ----: | -------------: |
| Center shot 38 to 95, shots                             |   3.40 |   4.75 |   1.35 |  0.70 |             36 |
| Center shot 38 to 95, goals                             |   0.27 |   0.53 |   0.27 |  0.25 |             19 |
| Goalie reflexes 38 to 95, save fraction                 |  0.834 |  0.935 |  0.101 | 0.027 |             55 |
| Center aggression 38 to 95, hits                        |   1.12 |   1.67 |   0.55 |  0.44 |             27 |
| Center aggression 38 to 95, penalty minutes             |   0.75 |   0.82 |   0.07 |  0.65 |             10 |
| Center creativity 38 to 95, pass attempts               |  41.37 |  44.10 |   2.73 |  3.43 |             35 |
| Initial center energy 0.14 to 1, early distance in feet | 392.60 | 477.81 |  85.20 | 28.21 |             48 |
| Initial center energy 0.14 to 1, early puck seconds     |   3.68 |   5.43 |   1.75 |  0.98 |             39 |
| Protect to Attack, pinching skater-seconds              |   4.42 | 465.05 | 460.63 | 19.46 |             60 |
| Protect to Attack, team shots on goal                   |  28.78 |  35.45 |   6.67 |  2.06 |             45 |
| Protect to Attack, team scoreboard goals                |   2.80 |   3.57 |   0.77 |  0.56 |             35 |

Higher shooting skill, reflexes and initial energy again increased the corresponding performance measures beyond two paired standard errors. Attacking strategy increased pinching and team shots in both samples. Here the increases in hits and team goals also exceeded that margin. The differences in penalty minutes and creative passing attempts remained smaller than two paired standard errors. The fresh clubs and matches provide a separate check without tuning on these games.

### Controlled passing and checking decisions

The whole-game comparisons mix a player's decision with how often a suitable opportunity occurs. Two additional tests in `packages/engine/src/brains.test.ts` call the actual live play routine at ticks 100–5099 with the same two clubs from `makeLeague("bounded", 2, "Mix", 80)` and game seed `decision-read`. Each tick begins with a fresh copy of the relevant game state. The two arms use identical ticks and the same draw keys. The skater is away slot 0. The non-tested tendency is 65 in both arms, as are defense, passing, awareness and skating. Discipline is 95. These are controlled situations and are excluded from the full-game counts.

| Opportunity                                                                        | Setting    |              At 38 |              At 95 |
| ---------------------------------------------------------------------------------- | ---------- | -----------------: | -----------------: |
| Carrier 10 feet behind center, open teammate 22 feet ahead and 10 feet to the side | Creativity | 161 passes (3.22%) | 368 passes (7.36%) |
| Opposing carrier 3.25 feet away, just outside the body separation limit            | Aggression |   141 hits (2.82%) |   213 hits (4.26%) |

The decision probabilities changed in these situations. Individual game totals also depend on time on ice, possession and opponent behavior.

## Loose-puck regression sweep (d1685d71)

### Skater separation and missed passes

The live `scope-26` review caught two forwards guarding the same spot in the slot. At tick 160 their centers were 0.121 feet apart. A pass released at tick 108 retained its intended receiver through four board contacts. During loose play the puck moved without a corresponding skater contact pass. A rebound also retained the line-change restriction and extended stick reach granted to an intended receiver.

With the revised handling, skaters separate before puck flight or goalie distribution. A bank off the boards or a collision with the goal frame cancels a direct pass. Receiver priority, line-change protection and the recent-pass shooting bonus end at that contact. The puck remains playable. The iron now redirects a fraction of incoming speed in the direction of the contacted post. The earlier fixed lateral impulse could accelerate a slow puck.

The change alters which skaters can reach the puck from the opening period onward. A live `scope-26` game now diverges at tick 28. The [regression tests](../packages/engine/src/loose.test.ts) preserve the old contact coordinates separately and also check a fresh opening sequence from the same seed.

### Distribution and previous ranges

I repeated the second command above with the optional raw file omitted. Club seeds 1000–1999 and intervention seeds 101000–101059 match the prior independent sample `30fcd395`. All three workers reported `d1685d71`. The 2,000 regular games and 720 matched simulations completed in 259.7 seconds with zero invariant failures. Reusing the holdout makes this a regression comparison. Each row is a per-game mean unless a percentage, ratio or observation interval is specified.

| Game measure                               | Previous | Revised |
| ------------------------------------------ | -------: | ------: |
| On-ice goals                               |     6.15 |    6.19 |
| Shots on goal                              |    62.30 |   62.88 |
| Shot attempts                              |   112.84 |  114.00 |
| Mean shot distance, feet                   |    16.95 |   16.96 |
| Pooled goalie save fraction                |   0.9048 |  0.9051 |
| Covered puck whistles                      |    24.91 |   25.25 |
| Covers per 100 recorded saves              |    44.44 |   44.62 |
| Glove rebounds per 100 glove saves         |    25.64 |   25.60 |
| Blocker rebounds per 100 blocker saves     |    62.68 |   62.34 |
| Goalie controls                            |    19.43 |   19.11 |
| Passes                                     |   978.88 |  978.11 |
| Passes to intended receiver, %             |    73.02 |   72.81 |
| Turnovers and recoveries across teams      |   348.57 |  345.67 |
| Rapid pickups                              |     7.48 |    7.34 |
| Hits                                       |    46.13 |   46.77 |
| Penalty events                             |    10.52 |   10.56 |
| Fight stoppages                            |    0.324 |   0.329 |
| Mean shift, seconds                        |    43.31 |   43.35 |
| Longest shift, seconds                     |   120.86 |  120.74 |
| Longest loose puck, seconds                |    12.78 |   12.50 |
| Net displacement per observed second, feet |    13.24 |   13.18 |
| Movement below 0.5 feet in one second, %   |     3.08 |    3.17 |
| Fast reversals, %                          |     3.77 |    3.78 |
| Home wins, %                               |    50.10 |   50.30 |
| Overtime, %                                |    16.65 |   15.55 |
| Shootout, %                                |     6.55 |    6.50 |

The previous and revised 5th–95th percentiles were 3–11 and 2–11 goals, 49–76 and 50–77 shots, 16–34 and 17–34 covered pucks, and 5–17 penalty events both times. These are observed simulation ranges. They do not set pass thresholds for individual games.

- The revised run had 113,175 live save contacts. Of those, 27.1% were at most six inches high. Mean release speed was 59.76 mph, previously 59.78 mph. The away and home shot means were 31.30 and 31.58, and the two sides had 2,734 and 2,777 breakaway releases. One of 38 goalie shots on goal scored.
- Skaters created space in 16.61% of observations and two skaters protected the slot on 98.09% of sampled penalty kills against an opposing carrier in their zone. The 95th percentile of peak sampled skater speed rose from 27.20 to 27.55 ft/s. The single highest sampled speed rose from 27.84 to 29.74 ft/s. This measures one player's velocity. A collision can transfer speed to one skater while decreasing combined kinetic energy.
- Pair 1244, flip 1, finished 9–11 with 75 shots and one empty-net goal. The 93-shot maximum was pair 1312, flip 1, a 3–4 game. The longest sampled shift was 206.2 seconds for slot 15 in pair 1886, flip 0. It spanned a roughing penalty and ended shortly after the penalized player returned.
- Whistles for a tied puck fell from 121 to 35. The 95th percentile of the longest loose interval fell from 18 to 16.8 seconds. In pair 1004, flip 1, a pass at tick 14100 touched the boards repeatedly and the whistle followed at tick 14191. A missed pass can still produce a long chase.

### Matched player and coaching checks

The same 60 matched worlds per experiment yielded the following high-minus-low changes. Penalty minutes here belong to the tested center. The separate spacing sample below gives both teams' combined minutes.

| Intervention and response                  |    Low |   High | Change | ±2 SE | Positive pairs |
| ------------------------------------------ | -----: | -----: | -----: | ----: | -------------: |
| Center shot, shots                         |   3.10 |   4.85 |   1.75 |  0.73 |             44 |
| Center shot, goals                         |   0.35 |   0.65 |   0.30 |  0.23 |             21 |
| Goalie reflexes, save fraction             |  0.810 |  0.923 |  0.113 | 0.029 |             52 |
| Center aggression, hits                    |   0.98 |   1.90 |   0.92 |  0.47 |             34 |
| Center aggression, penalty minutes         |   0.57 |   0.68 |   0.12 |  0.43 |             13 |
| Center creativity, passes                  |  40.48 |  46.72 |   6.23 |  2.84 |             44 |
| Starting energy, early distance in feet    | 401.20 | 478.07 |  76.86 | 24.36 |             46 |
| Starting energy, early puck seconds        |   3.25 |   4.77 |   1.52 |  0.90 |             42 |
| Protect to Attack, pinching skater-seconds |   5.02 | 447.95 | 442.93 | 20.85 |             60 |
| Protect to Attack, team shots              |  29.88 |  36.58 |   6.70 |  1.89 |             47 |
| Protect to Attack, team goals              |   2.88 |   3.18 |   0.30 |  0.72 |             29 |

Shots, scoring by the tested center, goalie reflexes, aggression-related hits, passing opportunities taken, early movement and early puck time all increased by more than two paired standard errors. Attack increased pinching and team shots by that margin. Team goals and the tested center's penalty minutes remained within two standard errors of zero change. The evidence for creativity increasing the number of passes was stronger than in the previous sample. The evidence for a difference in team goals was weaker.

### Separation at the ends of live ticks

I replayed pairs 1000–1039 in both venues with `packages/engine/src/play.ts` from `80b54f6`, then again with the new contact and pass logic. All other modules were the same for both passes. The control reproduced the earlier held-out goal and shot totals in all 80 games. This comparison uses a subset of the main sweep. It contributes no extra independent matches.

For each step that began and ended in live play, I recorded the minimum horizontal center distance among all active skaters, excluding goalies. I classified the tick by possession **before** the step. A distance below 1.6 feet is half the current 3.2-foot contact distance. The audit counts at most one such incident per tick, even in a cluster. It measures simulation centers every 0.2 seconds. It cannot detect contact between samples or certify mesh clearance.

| Measure, 80 games                                                |   Prior | Revised |
| ---------------------------------------------------------------- | ------: | ------: |
| Ticks starting with a loose puck                                 | 216,956 | 214,581 |
| Minimum skater separation on those ticks, feet                   |   0.000 |   3.101 |
| Ticks below 1.6 feet                                             |  36,479 |       0 |
| Ticks below 1 foot                                               |  18,650 |       0 |
| Longest run below 1.6 feet, ticks                                |      47 |       0 |
| Loose ticks still tagged pass after loss of the release position |  15,893 |       0 |
| Skater gaps below 1.6 feet during goalie control                 |     508 |       0 |
| Combined penalty minutes per game                                |   25.54 |   24.81 |

The solver uses up to five passes. Projection near a board or another body can leave a small residual gap below 3.2 feet. The pair impulse removes only inward relative speed and preserves combined momentum for equal masses. The tests cover mirrored slot collisions, coincident stationary centers, board and post deflections, deterministic checkpoints and recovery statistics.

At this revision, close contacts remained when a **skater already controlled** the puck. In the revised subset, this happened on 622 of 1,233,060 ticks (0.05%). Of those, 304 had a takeaway and 260 a hit. The existing contact loop can return after either event. The longest observed run for one pair was five ticks. In pair 1037, flip 1, ticks 6297–6301, slots 6 and 7 took the same route from a simultaneous bench change. Goalies have separate crease logic. The skater spacing measurements exclude goalie-to-skater distances.

## Severe overlaps during possession (06881dcd)

### Behavior and measured spacing

Once the physical contact loop returns, an extra spacing pass now runs in live play only. The trigger is a pair of skaters less than 1.6 feet apart. The solver aims for 3.2 feet and stops after five passes at most. It excludes goalies, leaves the current puck carrier anchored and uses the boards’ tangent near the edge of the rink. A hit or takeaway still draws only once. Existing stick timing, release attribution and possession decisions remain in the contact loop. Subsequent choices can change as nearby players move.

Repeating the 80 games for club pairs 1000–1039 gave the following tick counts. The minimum gap across all three groups was 1.600049 feet. No direct pass survived the loss of its release position on a sampled loose tick.

| Possession before the step | Live ticks after the change | Ticks below 1.6 ft before | Ticks below 1.6 ft after |
| -------------------------- | --------------------------: | ------------------------: | -----------------------: |
| Skater                     |                   1,221,816 |                       622 |                        0 |
| Goalie                     |                       2,627 |                         0 |                        0 |
| Loose                      |                     214,688 |                         0 |                        0 |
| Total                      |                   1,439,131 |                       622 |                        0 |

An instrumented replay found 564 ticks that needed this correction. It moved 1,130 skater positions, including 28 near a bench gate. The largest correction was 3.194 feet. This pass moved no puck, carrier or goalie and increased no group’s kinetic energy. A separate spot check used the actual skating pose with an immediate turn toward play and no swing, then projected the stick blade against the curved boards. None of the 1,130 corrected poses crossed the wall. This is a limited sample. In a deliberately compressed set of 20,192 synthetic boundary cases covering stationary and moving pairs, straight and curved boards, the minimum center gap was 3.113 feet and all centers stayed inside the rink. A change in the actor’s facing direction still let an extended blade cross the boards in 543 of those artificial cases. Body spacing alone cannot guarantee blade clearance.

The [engine fixtures](../packages/engine/src/loose.test.ts) check simultaneous bench arrivals, both attack directions, a stationary tie around a pinned puck carrier in a corner, and a takeaway followed by an unresolved pair. The historical `rush-87` and `realism-122` full-length games retain their behind-the-net checkpoints. `rush-627` supplies a four-round 2–1 shootout and `realism-1363` a goalie shot on target.

### Distribution and player decisions

The second command in Reproduction ran again with the optional raw file omitted. All three workers reported `06881dcd`. The 2,000 games and 720 interventions took 289.2 seconds with zero invariant failures. The comparison uses the same seeds as `d1685d71`. Reusing these games makes this a regression check. Values are per-game means except where marked.

| Measure                                        | Previous | Severe overlap correction |
| ---------------------------------------------- | -------: | ------------------------: |
| Goals on ice                                   |     6.19 |                      6.26 |
| Shots on goal                                  |    62.88 |                     62.83 |
| Shot attempts                                  |   114.00 |                    113.80 |
| Pooled save fraction                           |   0.9051 |                    0.9039 |
| Covered puck whistles                          |    25.25 |                     25.37 |
| Covers per 100 recorded saves                  |    44.62 |                     44.92 |
| Glove rebounds per 100 glove saves             |    25.60 |                     25.66 |
| Blocker rebounds per 100 blocker saves         |    62.34 |                     61.93 |
| Turnovers and recoveries across teams          |   345.67 |                    344.91 |
| Passes to intended receiver, %                 |    72.81 |                     72.81 |
| Hits                                           |    46.77 |                     46.71 |
| Penalty events                                 |    10.56 |                     10.59 |
| Combined penalty minutes in the 80-game subset |    24.81 |                     26.50 |
| Mean shift, seconds                            |    43.35 |                     43.32 |
| Longest shift, seconds                         |   120.74 |                    120.62 |
| Net displacement per observed second, feet     |    13.18 |                     13.18 |
| Movement below 0.5 feet in one second, %       |     3.17 |                      3.18 |
| Fast reversals, %                              |     3.78 |                      3.77 |
| Home wins, %                                   |    50.30 |                     49.35 |
| Overtime, %                                    |    15.55 |                     14.55 |
| Shootout, %                                    |     6.50 |                      5.70 |

The 5th–95th percentiles stayed at 2–11 goals, 50–77 shots and 5–17 penalties. The covered puck interval moved from 17–34 to 17–35. There were 112,964 live save contacts and 33 tied-puck whistles. Pair 1998, flip 1, ended 6–11. Pair 1878, flip 0, registered 88 shots. The longest sampled shift reached 219.2 seconds in pair 1578, flip 0, during overlapping penalties. The 95th percentile for the longest shift was 148 seconds. The highest sampled skater speed fell from 29.74 to 29.44 ft/s.

With 60 matched worlds per comparison, a stronger shot added 1.62 shots for the tested center. Higher goalie reflexes added 0.127 to the save fraction. Aggression added 0.87 hits, creativity added 3.93 passes, and starting energy added 75.13 feet and 1.50 seconds on the puck early in the game. Switching from Protect to Attack added 466.68 pinching skater-seconds, 9.65 shots and 0.70 team goals. Each of these differences exceeded two paired standard errors. The tested center’s own goals and penalty minutes changed by less than that margin. The sign of the scoring effects was consistent with the last run, but which effect cleared the two-error threshold changed.

After the sweep, a frame gained the newly assessed skater’s ID and the replay code gained an exported helper for the result tick. This changed the source fingerprint to `0040c64a`. Substituting the previous `base.ts`, `types.ts`, `breakaway.ts` and `index.ts` from `4dc0bf4` reproduced `06881dcd` exactly. Reviewing those diffs found no change to simulation decisions. Serializing the complete final game under each source version produced identical bytes for `winter0`, `critic4`, `rush-627`, `rush-2577` and `scope-26`.

### Reproduction of the spacing measurement

Run the same code on each revision after the workspace install.

```ts
import { makeLeague } from "@blipit/league";
import { start, step, dist } from "@blipit/engine";
const totals = { ticks: 0, compressed: 0, minimum: Infinity };
const groups = { loose: { ...totals }, skater: { ...totals }, goalie: { ...totals } };
let stale = 0,
  pim = 0;
for (let i = 1000; i < 1040; i++) {
  for (const flip of [0, 1]) {
    const clubs = makeLeague("clubs-" + i, 2, "Mix", 80);
    const g = start(clubs[flip], clubs[1 - flip], "realism-" + i);
    while (g.phase !== "final") {
      const live = g.phase === "play" && !g.approach;
      const owner = g.puck.owner;
      step(g);
      if (!live || g.phase !== "play") continue;
      const sample = owner < 0 ? groups.loose : owner % 20 < 18 ? groups.skater : groups.goalie;
      const p = g.active
        .flat()
        .filter((i) => i % 20 < 18)
        .map((i) => g.players[i]);
      let gap = Infinity;
      for (let a = 1; a < p.length; a++)
        for (let b = 0; b < a; b++) gap = Math.min(gap, dist(p[a], p[b]));
      sample.ticks++;
      sample.minimum = Math.min(sample.minimum, gap);
      if (gap < 1.6) sample.compressed++;
      if (owner < 0 && g.flight === "pass" && !g.releasePoint) stale++;
    }
    pim += g.stats.reduce((s, p) => s + p.pim, 0);
  }
}
console.log({ groups, stale, meanPIM: pim / 80 });
```

## Camera projection checks

Run the headless checks from the repository root with Node 24.

```sh
node --import tsx scripts/camera-audit.ts
node --import tsx scripts/camera-audit.ts critic4
```

Each run advances 18,000 ticks with default clubs. Four samples per tick represent a 20 Hz display. The script drives the real scene interpolator, camera selection logic and Three perspective projection at aspect ratios 16:9, 1:1 and 0.55. Director, Wide, Rinkside, Goal line, High slot, Draw, End zone and Overhead must keep the puck center in view. There are two explicit Director cutaways. An intermission checks the head and upper-spine bones of the three staff members on the correct bench. A penalty checks the active assessed skater’s feet, torso and head, with an additional horizontal centering constraint on the torso.

The center, corner and goal seats must stay at the selected location and follow the puck throughout, including stoppages. When a player releases the puck from the same position as the player’s center, the script selects the named first-person view and projects a point 5.5 feet ahead along the release velocity. It also checks that the sightline extends over five feet and faces the forward half-plane. A hard reset must land at the destination tick. A one-sample station change fails the run.

The expanded seat checks first caught 44 offscreen projections for `winter0` and 36 for `critic4`, all at 0.55 aspect. Limiting the camera’s tracking lag according to seat distance brought every sampled projection inside the frame.

| Projected subject              |   winter0 |   critic4 | Outside, both runs |
| ------------------------------ | --------: | --------: | -----------------: |
| Puck, broadcast views          | 1,727,232 | 1,727,040 |                  0 |
| Bench staff                    |     2,880 |     2,880 |                  0 |
| Assessed skater                |       864 |     1,440 |                  0 |
| Puck, selected seats           |   648,000 |   648,000 |                  0 |
| First-person release direction |     3,084 |     3,060 |                  0 |
| Total                          | 2,382,060 | 2,382,420 |                  0 |

The two runs checked 4,764,480 projected points in all. They recorded 70 and 65 resets, 181 and 176 automatic cuts, 1,028 and 1,020 coincident releases and zero one-sample cuts. The test measures positions, depth and framing. It does not detect intervening skaters, scoreboard overlays, final motion of a puck onto an animated glove, or frames skipped by a device.

## Normal speed viewing and listening

In Chromium, a production build ran the default clubs with game seed `realism-669`. Checked Classic at Normal speed, the 3D Director at Realistic speed, a replay around the first goal and Radio. The near-side carrier crossed the line with wide support and the goalie shifted toward the shot. Multiple defenders overlapped in Classic at 19:57. In the crowded 3D approach the puck became obscured before crossing the line. Both findings went to the rendering owners. The scene engineer added a high-contrast locator in traffic. This visual inspection predates that change.

An independent listener caught opening commentary covering the draw, a shot without an outcome and a long series of passes without analysis. A subsequent 45-second Chromium Web Audio pass with seed `critic4` at normal speed played 35 decoded voice segments. The opening named Inoue on the draw, the next shot was called as a miss for Toma and Mara commented on covering the points. A further check forced the shot result to arrive 100 milliseconds after the attempt. The narrator played a 0.547 second name followed by a 1.132 second result, with no duplicate or cut-off surname. These checks produced no script errors. This is a short sample. Listener preference, every arena angle and real mobile audio hardware remain unmeasured.

## Limits

These are measurements of the game. No external hockey tracking dataset was used for this audit. The speed and height distributions, deke success rate and reach limits are simulation measurements without independent calibration to professional event data. Puck and skater coordinates, logged decisions and event counts are observable proxies. An intent to defend the slot does not guarantee a prevented goal. Visual observations cover sampled sequences only. League fatigue over a season, human coaching and endless playoff overtime are outside the regular season sweep.

## Independent release sample, December 26

At 3d1ca2b, run `node --import tsx scripts/realism.ts 1000 60 "" 45000` under Node 24.24.0. This omits the raw dump. The three workers reported source fingerprint 2083e941 and finished in 229.657 seconds. None of the simulation assertions failed. Pairs 45000–45999 switched venues for 2,000 regulation-format games. Matched seeds 145000–145059 contributed another 720 games. Both the seed range and fingerprint differ from the prior sample, so differences across the two sweeps cannot establish causality.

| Per game                                 |    Mean | 5th–95th percentile |
| ---------------------------------------- | ------: | ------------------: |
| Goals in play, excluding shootout awards |   6.116 |                2–11 |
| Shots on goal                            |  62.852 |               50–77 |
| Attempts                                 | 113.765 |              97–130 |
| Frozen pucks                             |  25.164 |               17–35 |
| Hits                                     |  46.534 |               36–59 |
| Penalty events                           |  10.437 |                5–17 |
| Distinct fight sequences                 |   0.327 |                 0–1 |
| Mean shift, seconds                      |  43.361 |         41.28–45.34 |
| Longest shift, seconds                   | 121.819 |         100.4–154.0 |

The 125,704 shots reconcile in two ways. Goalies made 113,472 saves and the teams scored 12,232 times. Goalies faced 125,225 shots and 479 shots scored into empty nets. The pooled save fraction was .9061. Home clubs won 1,017 times, 317 games reached overtime and 115 reached a shootout. Of 14,525,610 team observations, 173,981 (1.20%) had multiple skaters intent on pressure or retrieval. In 222,865 observations (1.53%), at least three were within eight feet of the puck. In 510,554 of 520,167 shorthanded observations (98.15%) at least two skaters intended to protect the slot. These measure assignments, not their success. The simulation still produces outliers, including an 18-goal game and a separate game with 89 shots.

### Matched worlds

Each contrast uses the same 60 starting worlds on both sides of the change. Values below are the paired difference and twice its paired standard error, rounded. These are exploratory simulation measurements.

| Input change       | Outcome                         | Difference | Twice SE |
| ------------------ | ------------------------------- | ---------: | -------: |
| Center shot rating | Shots on goal                   |     +1.867 |    0.593 |
| Center shot rating | Goals                           |     +0.417 |    0.239 |
| Goalie reflexes    | Save fraction                   |    +0.1355 |   0.0301 |
| Center aggression  | Hits                            |     +0.733 |    0.572 |
| Center aggression  | Penalty minutes                 |     +0.067 |    0.554 |
| Center creativity  | Passes                          |     +4.483 |    3.517 |
| Fresh vs tired     | Early movement in feet          |    +94.481 |   26.694 |
| Fresh vs tired     | Early time with puck in seconds |     +1.827 |    0.991 |
| Attack vs Protect  | Pinching skater-seconds         |    +461.35 |   21.406 |
| Attack vs Protect  | Team shots                      |     +5.617 |    2.292 |
| Attack vs Protect  | Team goals                      |     −0.150 |    0.684 |

Coaching changed how often skaters pinched and how often the club shot. The team scoring difference changed sign across the independent samples. Neither a scoring benefit from Attack nor a penalty-minute effect from aggression was established in this sample.

### Final display coverage

Running `node --import tsx scripts/camera-audit.ts SEED` with winter0, winter1, critic4, onair9 and broadcast-night produced 11,880,000 projections with zero out-of-frame puck samples and zero unexpected flashes. This checks mathematical framing. It cannot detect temporary occlusion from players, equipment, glass or the dasher in a low seat. [In-game review](arena-review.md) describes the independent motion checks.

### What the extreme shift revealed

The one-second monitor last sampled the longest shift at 253.4 seconds. A tick-by-tick check of clubs-45203 with the venues reversed measured 254.0 seconds. Oskar Rios skated 1,270 live ticks and did not accrue ice time on eight stopped ticks. He spent much of the sequence defending. A change started at tick 4946 and was called back at 4962 after a dump-in. He was still more than 25 feet from the gate. At the next whistle both legal penalty kills would have kept one overdue player. The coach kept Rios at 195.8 seconds instead of the player at 93.6 seconds. This extended the shift by 58.2 seconds.

The new selection compares the number of overdue players first and then the sum of their time beyond 90 seconds. An exact tie retains the planned unit. Coaching constraints and the icing restriction remain in force. The same fixture now benches Rios at tick 5123. Older snapshots without the rule flag keep their original decision. The regression test in packages/engine/src/specialRelief.test.ts plays both branches.

### Special teams accounting

A separate check reconstructed active penalties on 756 goals in the first 120 games. All player credits matched. Across 240 games, 261 power-play and 110 short-handed goals earned player credit, while the single goal label counted only 257 and 104. The remaining four and six respectively were also empty-net goals. The audit now sums player credits. The score and player records needed no correction. In these games a higher proportion of the short-handed attempts came on the rush. A high short-handed scoring rate remains a calibration question.

### Matched rerun after the relief change

At ab86600, the same 2,000 games and 720 interventions completed in 252.571 seconds under fingerprint d10faef6 with zero invariant failures. The largest one-second shift sample fell from 253.4 to 225.6 seconds, now in pair 45769, flip 1. There is no artificial hard cap. A legal opportunity to change can take time. The 95th percentile of the longest shift in a game stayed at 154 seconds. Mean shift length was 43.359 seconds.

Scoring stayed at 6.116 per game. Shots averaged 62.8495, pooled save fraction was .90613, 317 games reached overtime and 115 reached shootouts. Correctly including simultaneous empty-net and special-team credit gave 1.1015 power-play and 0.450 short-handed goals per game. Since this changed the measurement, comparing these means to the old display-label counts would mix two effects. The paired creativity effect became +4.217 passes (twice SE 3.560). The other ten paired differences and their twice-SE values were unchanged to the displayed precision. The same nine effects exceeded the two-error margin.
