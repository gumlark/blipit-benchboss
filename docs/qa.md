# Independent rule and simulation checks

## Repeat the run

Use Node 24 and the repository's Yarn version. From the Ice workspace root, run the following.

```sh
yarn test packages/engine packages/league packages/scene3d
yarn tsx scripts/qa.ts 48 1200
yarn tsx scripts/qa.ts 48 1200 reverse
```

The diagnostic takes a count and period duration in seconds. The optional final argument reverses the first two clubs from `makeLeague("audit")` while keeping seeds `audit-0` through `audit-47`. It continues after individual failures, groups problems by type, prints the earliest example of each with game seed and tick, and exits nonzero if any group exists. Three leading transcripts have hashes for repeatability checks. A count of six is enough for a fast smoke run. The main realism study uses a separate club sample and script.

Every live tick checks legal team identity and head count, possession, finite coordinates inside the rounded rink, fatigue, available players and one goalie at most. Clock checks also run during stoppages. Every faceoff needs an explanation and one of the nine dots. Penalties must have a valid side and time. A fight cannot run during live play. Completed games reconcile scorer and period totals, credited helpers, shot totals, save totals, empty nets, shootout winners, penalty minutes and a bound on total ice time. A 100,000-tick guard catches stalled games.

## Observations

This 96-game sample followed the revised goalie-pull timing, the Rule 26 release queue and the Rule 84.4 shooter eligibility correction. It is a snapshot of an evolving simulation. Changes to physics, tactics or event formatting can change counts and hashes. No invariant failures occurred in this run.

| Measure                                   | Original clubs | Reversed clubs |
| ----------------------------------------- | -------------: | -------------: |
| Games                                     |             48 |             48 |
| Away / home wins                          |        21 / 27 |        29 / 19 |
| Player goals, away / home                 |      140 / 154 |      151 / 110 |
| Shots, away / home                        |  1,351 / 1,470 |  1,435 / 1,271 |
| Reached overtime                          |              5 |              7 |
| Reached a shootout                        |              3 |              5 |
| Simulation ticks                          |        900,355 |        903,694 |
| Events                                    |        133,399 |        133,988 |
| Whistle records including period restarts |          2,507 |          2,620 |
| Penalty event records                     |            426 |            505 |
| Individual penalty minutes                |          1,096 |          1,272 |
| Bench minors                              |              7 |              7 |
| Hits                                      |          2,042 |          2,073 |
| Fighting pairs                            |             10 |             16 |
| Ejected players                           |             14 |             11 |
| Longest live loose-puck interval, ticks   |             90 |             90 |
| First seed event hash                     |     `56c08379` |     `d4f91f7a` |

Away teams won 50 of 96 games. The second sampled club won 56, combining 27 as host with 29 as visitor. The side comparison suggests a stronger second club in this pairing. Two rosters and 48 paired seeds are insufficient to exclude a league-wide bias. The sample averaged 57.57 shots, 5.78 player goals, 42.86 hits, 24.67 penalty minutes and 0.27 fights per game. Penalty event counts include separate assessments for a single incident and queue starts. Whistle records include five loose-puck tie-ups from the safety timer, 1,020 icings, 870 immediate offsides and 676 delayed calls reaching an ordinary whistle. Scope and player-eligibility assumptions are in [Hockey rules](hockey-rules.md) and [Discipline](discipline.md).

## Regressions and review

An earlier run of `audit-37` with reversed clubs produced 29 opponent shots but only 28 charged to goalies after empty-net adjustment. A keeper too far from the crease had been treated as absent. The regression case deliberately leaves the active keeper far from the net. A second check caught 0.2 seconds disappearing from a queued penalty at the moment the previous penalty expired. Tests now inspect the full waiting duration on activation. Nine queue scenarios also check who may leave the box, including simultaneous expiries on both sides and reload while a player awaits a gate opening. The rulebook cross-check also corrected an initial assumption that an ordinary minor made a skater ineligible for a shootout.

The scenario tests additionally cover isolated playbacks interleaving updates with another game, checkpoint recovery, high posts, banks, scoring line, rebound accounting, delayed tag-ups, shorthanded icing, icing substitutions, regular and playoff overtime, timers spanning period boundaries, a defensive release over the glass, actual goalie removal and the delayed-call exception to the overtime point rule. See [Arena checks](arena.md) for the separate Playwright visual and software-renderer exercise.
