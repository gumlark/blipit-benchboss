# Simulation and player decision audit

## Reproduction

Use Node 24 from the repository root after the immutable workspace install. Choose an output path outside the source tree for the optional raw data.

```sh
node --import tsx scripts/realism.ts 1000 60 ../ice-realism.json
```

The first number counts club pairs and the second counts matched seeds per experiment. Three child processes split the work by seed. Each independently generates two clubs with `makeLeague("clubs-" + pair, 2, "Mix", 80)`. Pair numbers run from 0 through 999. The first game uses club 0 away, club 1 home. The second swaps venues. Both use game seed `"realism-" + pair`. In raw output, flip 1 means swapped. Every game runs the public step loop from opening draw through final. No forced scores, league fixtures, injected incidents or overrides occur in the distribution sample.

The audit checks for a stall, invalid puck coordinates or bench possession on active ticks. Every fifth tick it checks manpower, side, eligibility, duplicate players and finite skater state. At the final it reconciles player shots, shots faced, saves, goals, empty nets and the single shootout point. It requires one final and a winner. It exits unsuccessfully on a failed invariant or a mismatch among worker source fingerprints. These fingerprints identify the source used at worker startup. They include league files, so formatting or unrelated league edits can change them. Elapsed time is diagnostic and varies by machine.

## What changed during development

Five sweeps used the same 1,000 regular season pairs. The first added 288 matched experiments and each subsequent sweep added 720. These are 13,168 full simulations across five engine revisions, with 2,000 games per distribution. The reused seeds are deliberate and the revisions should not be pooled as independent observations.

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

## Final sweep

The 2,000 games and 720 matched experiments finished in 453.3 seconds in three workers on the development machine. There were 0 invariant failures. Quantiles use the observation at the lower integer index of the sorted values.

| Metric per game               |   Mean | Minimum |    5th | Median |   95th | Maximum |
| ----------------------------- | -----: | ------: | -----: | -----: | -----: | ------: |
| On-ice goals                  |   5.79 |       0 |      2 |      6 |     10 |      16 |
| Shots on goal                 |  58.64 |      31 |     47 |     58 |     71 |      83 |
| Shot releases                 | 113.08 |      80 |     97 |    113 |    130 |     146 |
| Mean shot distance in feet    |  17.69 |   14.47 |  15.81 |  17.69 |  19.66 |   22.16 |
| Blocks                        |  28.66 |      12 |     20 |     28 |     38 |      48 |
| Passes                        | 953.44 |     831 |    890 |    953 |   1022 |    1093 |
| Cross-team pickups            | 357.44 |     288 |    315 |    356 |    407 |     468 |
| Rapid pickups                 |   6.66 |       0 |      2 |      6 |     12 |      19 |
| Hits                          |  44.45 |      22 |     33 |     44 |     57 |      71 |
| Penalty events                |   10.6 |       0 |      5 |     10 |     17 |      25 |
| Fight stoppages               |   0.29 |       0 |      0 |      0 |      1 |       4 |
| Offside whistles              |   9.95 |       0 |      5 |     10 |     16 |      23 |
| Icing whistles                |    8.8 |       0 |      4 |      9 |     15 |      21 |
| Faceoffs                      |  60.83 |      39 |     49 |     61 |     73 |      96 |
| Skater shift starts           | 800.54 |     735 |    765 |    799 |    843 |     899 |
| Average shift in seconds      |  43.98 |   40.14 |  42.12 |  43.91 |   46.1 |   48.02 |
| Longest shift in seconds      | 129.37 |    88.6 |  104.6 |  125.4 |  167.2 |   220.2 |
| Longest loose puck in seconds |   14.1 |     9.4 |     11 |   13.4 |     18 |      18 |
| Peak puck speed in ft/s       | 115.63 |  111.64 | 113.58 | 115.37 | 118.24 |  133.21 |

- Home teams won 50.15% of games, with a two-standard-error band of ±2.0 percentage points computed across the 1,000 pair averages. Mean shots were 29.16 away and 29.47 at home. A small venue effect could fit this sample.
- 15.95% went to overtime and 10.05% reached a shootout. 7 games were goalless through overtime and 660 finished one goal apart. The pooled goalie save fraction was 0.9050, excluding empty nets. Mean power play goals were 1.11 and shorthanded goals 0.37.
- Of 357.44 possession changes, 211.06 were credited takeaways including 168.46 interceptions. The balance were uncredited recoveries. 71.2% of passes reached the intended skater. The puck was free in 17.2% of in-play ticks on average, including time in flight.

### Position and decision samples

The sweep observed every fifth tick during play, for 70,373,179 active skater samples. Position and decision checks use different measurements.

- On 1.80% of team samples, two or more skaters intended to pressure or retrieve. On 1.80% at least three were physically within eight feet of the puck. A skater assigned to create space represented 16.6% of individual skater samples.
- When opponents controlled the puck inside the defending blue line against a short-handed team, 97.8% of samples had two defenders assigned to protect the slot. At any strength against an opposing carrier within 34 feet of the goal line or deeper, 97.0% had a skater within the defensive rectangle, extending 18 feet either side of center and 34 feet ahead of the goal line to the end boards.
- Goalies were within ten feet of the goal center in 100.00% of defending zone samples, excluding goalie changes. They showed a seal-post intention in 44.83 samples per game and 8.7% of saves were called through traffic. An empty net was present in 39.62 combined team-seconds per game, including delayed penalties.
- Skaters used a remembered puck position in 7.2% of traces that reported vision. Late even-strength decision traces during the last five minutes of the third averaged 9.0 risk points leading and 86.7 trailing, out of 100.
- Skaters displaced 13.1 feet per observed second. 5.0% of intervals moved less than half a foot. 3.60% reversed heading over 120 degrees with speeds above ten feet per second at both ends. These movements merit visual inspection. A quick direction change can be deliberate.

### Outliers for replay

- The highest scoring game was pair 2, flip 1, an 8–8 tie through overtime and 9–8 final after the shootout. Pair 207, flip 1 had 83 shots on goal. Pair 587, flip 1 had 468 changes of possession.
- The longest skater shift was 220.2 seconds in pair 251, flip 1, global slot 3, tick 8480. 53 games had a sampled shift over three minutes. Long shifts remain a tuning target.
- On the fifth run, pair 50, flip 0, produced 0 empty net goals. The sweep maximum was 2 in pair 25, flip 1. Pair 669, flip 0, dropped to 421 possession changes.

## Matched experiments

Each row compares 60 pairs from a separate seed range starting at 100000. Both games in each pair begin with identical clubs, sides and seed. One input changes. For the skill tests, skating and passing are held at 65 and awareness at 68 in both arms. The first center is away slot 0. Goalie rows use the starting goalie. The seed selects the world. A changed decision can send play down a different path, so a single seed is insufficient.

The table shows the raw mean difference and two standard errors of the paired differences, rounded. The uncertainty column is descriptive. A range crossing zero gives weak evidence of direction. These estimates are specific to the chosen conditions and do not calibrate individual ratings against NHL players.

| Change and measured response                            |    Low |   High | Change | ±2 SE | Positive pairs |
| ------------------------------------------------------- | -----: | -----: | -----: | ----: | -------------: |
| Center shot 38 to 95, shots                             |   2.78 |   4.07 |   1.28 |  0.71 |             33 |
| Center shot 38 to 95, goals                             |   0.32 |   0.55 |   0.23 |  0.21 |             18 |
| Goalie reflexes 38 to 95, save fraction                 |  0.836 |  0.951 |  0.115 | 0.028 |             52 |
| Center aggression 38 to 95, hits                        |   1.10 |   1.93 |   0.83 |  0.47 |             30 |
| Center aggression 38 to 95, penalty minutes             |   0.70 |   1.23 |   0.53 |  0.85 |             16 |
| Center creativity 38 to 95, pass attempts               |  42.73 |  47.80 |   5.07 |  3.38 |             38 |
| Initial center energy 0.14 to 1, early distance in feet | 377.62 | 455.50 |  77.88 | 30.37 |             46 |
| Initial center energy 0.14 to 1, early puck seconds     |   3.76 |   5.05 |   1.29 |  1.00 |             39 |
| Protect to Attack, pinching skater-seconds              |   5.05 | 463.82 | 458.77 | 21.66 |             60 |
| Protect to Attack, team shots on goal                   |  29.73 |  34.15 |   4.42 |  2.04 |             42 |
| Protect to Attack, team scoreboard goals                |   2.93 |   3.15 |   0.22 |  0.69 |             29 |

Early movement integrates skating speed over the opening 185 ticks, just under 37 seconds including the opening draw. The fatigue condition changes initial energy only, so later recovery can erase part of the effect. Pinching counts the number of active skaters indicating a pinch each sampled second. A player can contribute more than one second to a single pinch.

The higher shot rating increased shots. In this sweep, the goal difference just exceeded two standard errors. Its margin was smaller than two standard errors in the fourth sweep, so that estimate remains tentative. Higher reflexes improved the save fraction, higher aggression increased recorded hits and higher creativity increased pass attempts. Fresh skaters covered more ice and had more puck time in the early sample. The attacking strategy increased pinching and shots on goal without a clear increase in scoring. The penalty minute difference was also inconclusive.

## Normal speed viewing and listening

In Chromium, a production build ran the default clubs with game seed `realism-669`. Checked Classic at Normal speed, the 3D Director at Realistic speed, a replay around the first goal and Radio. The near-side carrier crossed the line with wide support and the goalie shifted toward the shot. Multiple defenders overlapped in Classic at 19:57. In the crowded 3D approach the puck became obscured before crossing the line. Both findings went to the rendering owners. The scene engineer added a high-contrast locator in traffic. This visual inspection predates that change.

An independent listener caught opening commentary covering the draw, a shot without an outcome and a long series of passes without analysis. A subsequent 45-second Chromium Web Audio pass with seed `critic4` at normal speed played 35 decoded voice segments. The opening named Inoue on the draw, the next shot was called as a miss for Toma and Mara commented on covering the points. A further check forced the shot result to arrive 100 milliseconds after the attempt. The narrator played a 0.547 second name followed by a 1.132 second result, with no duplicate or cut-off surname. These checks produced no script errors. This is a short sample. Listener preference, every arena angle and real mobile audio hardware remain unmeasured.

## Limits

These are measurements of the game. No external hockey tracking dataset was used for this audit. Puck and skater coordinates, logged decisions and event counts are observable proxies. An intent to defend the slot does not guarantee a prevented goal. Visual observations cover sampled sequences only. League fatigue over a season, human coaching and endless playoff overtime are outside the regular season sweep.
