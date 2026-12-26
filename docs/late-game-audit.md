# Watched late-game checks

The baseline is production build 48 in standalone Chrome with fresh profiles at 1360 × 900 and touch 390 × 844. These checks used Classic, Normal speed, reduced motion, default risk and disabled OS alerts. The game supplied the score, penalties, player stats and event histories. No scores or timers were edited. Every listed journey ran on both profiles.

## Recreate a checkpoint

Use Summit at Bolts, the first two clubs from `makeLeague()`. Manage Summit with seed `winter0` or Bolts with `winter1`. Choose **Keep current** at every offered decision before the target. The following is the equivalent headless setup for this simulation revision.

```ts
const [away, home] = makeLeague();
const managed = seed === "winter0" ? 0 : 1;
const other = managed === 0 ? 1 : 0;
const g = start(away, home, seed, { managed, id: crypto.randomUUID() });
if (g.coaches[other].risk !== 50) coach(g, other, { risk: 50 });
while (g.tick < checkpoint && g.phase !== "final") {
  if (g.prompt) g.prompt = "";
  step(g);
}
```

Serialize the resulting game into an exhibition slot with `seasonId: ""`, a name and the current timestamp. The probe validated each slot using `decode`, loaded it into an isolated copy of the browser save schema and selected **Resume** under Saves. Replaying these dates on a later simulation revision may produce different event ticks.

## Observations

| Case       | Seed and tick                     | Observed outcome                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1, G3, G5 | winter0 · 3935                    | Tied 1–1 with 6 and 8 shots, P1 7:23, 4 v 5. Eli Roy had 2:00 for goaltender interference. At the held decision, All events and repeated Earlier plays returned all 605 texts, newest first, exactly matching engine events before and after reload. Protect the slot set forecheck 1.                                                                                                                                                                                                                      |
| G1         | winter0 · 8684                    | Finn Toma's hooking clock ran from 0:03 through 0:01. At P2 12:05 his penalty disappeared, the away roster gained its sixth player including the goalie, strength returned to 5 v 5 and the feed announced his release.                                                                                                                                                                                                                                                                                     |
| G5         | winter0 · 8812 and winter1 · 2579 | Match lines and Crash the net dismissed their respective prompts. The home bench confirmed Crash on the power play with 0:16 left on Theo Ramos's holding minor.                                                                                                                                                                                                                                                                                                                                            |
| G5         | winter0 · 12552                   | Accepted Take timeout at P3 20:00. The bench showed Timeout used. See the timing issue below.                                                                                                                                                                                                                                                                                                                                                                                                               |
| G1, G5     | winter0 · 18250                   | Down 8–9 at 1:46, selected Pull goalie. At 1:41, Price joined Berg, both Jensens, Sharp and Ramos. The bench showed six skaters, their energy levels and Return goalie. Returning Xu put him back on the ice at 1:39.                                                                                                                                                                                                                                                                                       |
| G1, G3     | winter1 · 18585                   | Tied 1–1, shots 38–26. P3 0:03 expired, Intermission appeared and OT opened at 5:00 with 3 v 3, an OT score column and four players per side including the goalies. End of period 3, Start of period 4 and Sudden death remained in the feed after reload.                                                                                                                                                                                                                                                  |
| G1, G5     | winter1 · 20192 and 20207         | OT expired and Shootout order appeared. Lead with best shot applied, Yates faced Duran in round one, then Instant finished the game 1–2. Separate OT and SO columns appeared.                                                                                                                                                                                                                                                                                                                               |
| B7, G3     | winter1 · 20207                   | The resumed watch generated eight shootout chapters. Pause, Next, Previous and Done worked. The first two chapters identified Jules Yates and Cody Inoue. The game score reverted from 1–2 to 1–1 during review, then Done restored 1–2 and focus to Highlights. Reload preserved the result without the session's chapters. Player stats collapsed and reopened, both teams and Live/Career were selectable. Duran's career card counted one game, 65:00, 41 shots against, 40 saves and one goal against. |

## Findings sent for correction

- Pausing a live game did not always save its latest events. Resume `winter1` tick 18713, wait 3310 ms, pause, switch to All events and wait 950 ms. Both profiles displayed OT 4:43 with “Lorne chips it deep”. Reload and immediately pause. The clock returned to 4:44 and the latest line became “Lorne settles the pass”. The held-decision reload above had no loss.
- The scorebug still read 5 v 5 after Price actually replaced Xu. In the shootout the same display retained OT's 3 v 3 through attempts, replay and Final. The score itself and attempt labels were correct.
- The timeout prompt appeared at the start of the third period after the engine had already replenished all energy. Spending the team's only timeout at that point provided no recovery.
- The shootout-order feed line displayed roster indices as “FRB · order 0,1,3,2,4”. Manager feedback should identify the selected shooters.

## Build 51 follow-up

Both profiles repeated the affected journeys with the same seeds and inputs.

- The OT pause and reload at 4:43 retained “Lorne chips it deep”, the same five most recent event texts, puck carrier, and shot counts.
- Once six Summit skaters were on the ice the scorebug showed **6 v 5 · STS EN**. Xu's return at 1:39 removed the empty-net flag and restored **5 v 5**.
- To verify the new timeout logic, restart from the `winter0` P2 checkpoint at tick 12507, two game seconds before the intermission. The first P3 decision is now Opening strategy. With the same Keep current choices, the first Timeout offer occurs at tick 13767 (P3 15:59, offside) when the least-rested active player has 63.6% energy. Spending it brought the on-ice players to 100% and disabled another timeout.
- At `winter1` tick 20207 the order event named Cody Inoue, Rory Lorne, Max Yates, Billie Koivu and Aaron McNeil. First attempt, replay and final displayed **SO · Round 1**, **Replay · SO** and **Final · SO**. Both profiles completed the same eight-chapter check. Before the first attempt, while the choice was held, the Classic header repeated **SO · SO**. That redundant label was reported separately.

## Television and build 52

Both profiles used the actual Three.js view with reduced motion. In build 51 the TV scoreboard stacked STS above FRB at P1 7:23. Its penalty strip read **Goaltender interference 2:00** at 4 on 5. Opening scoreboard details showed six Summit shots and eight Bolts shots. The empty-net check went from 5 on 5 at 1:46 to **6 on 5 · STS EN** at 1:41, with Berg identified as puck carrier.

Build 52 corrected the duplicate shootout indicator. At `winter1` tick 20207, pausing before answering the order prompt displayed **SO · Round 1** in Classic. Switching to TV retained the 0–0 shootout tally, a single SO indicator and Round 1. The first attempt named Jules Yates and Theo Duran.

### B1 stats and play-by-play

Resume `winter0` tick 3250 and pause. Switch to TV and open **More → Stats and play-by-play**. In both browser profiles the check covered the embedded panel, actual browser fullscreen, the live goal and a replay paused before that goal.

| Point in the watch                             | Observed comparison and feed                                                                                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 9:30, embedded and fullscreen               | 0–0 with shots 4–5, faceoffs 5–7, hits 2–2, blocks 1–5, takeaways 16–18 and PIM 4–2. Goals had no plays.                                                   |
| P1 9:24, after Jensen scored on the power play | 0–1 with shots 4–6. Goals showed Jensen's goal and the All events feed included the subsequent penalty release.                                            |
| Replay paused before the score                 | 0–0 with shots 4–5. The panel showed only those two metrics. Kaur's release was the latest event. Neither the goal nor the later penalty release appeared. |
| Return to live and exit fullscreen             | Live 0–1 at 9:24 and 5 on 5.                                                                                                                               |

All events expanded from 15 entries to 35 using Show earlier events. Opening focused Close. Escape and the close button returned keyboard focus to More. The button preserved fullscreen when closing the report. No horizontal page or panel overflow appeared. Across eight scoped axe scans of the report panel (four states per profile), WCAG 2.0 A/AA, WCAG 2.1 A/AA and best-practice rules returned no violations. This result covers the report panel only.

### Build 53 phone layout

Resume `winter0` tick 3935, pause and switch to TV. With Roy's 2:00 goaltender interference penalty displayed, open **More → Stats and play-by-play**. Build 52 overlapped 27 px of the 28 px penalty strip in 390 × 844 portrait. Build 53 kept the entire strip visible.

The figures below measure the gap between the penalty strip and report in CSS pixels. The measurement uses the greater separation along the horizontal or vertical axis. The gap remained stable after scrolling to earlier events.

| Touch viewport | Embedded | Browser fullscreen |
| -------------- | -------: | -----------------: |
| 390 × 844      |       17 |                 17 |
| 844 × 390      |      144 |                193 |
| 320 × 640      |       17 |                 17 |
| 667 × 375      |       63 |                 14 |
| 640 × 360      |       51 |                 69 |
| 568 × 320      |       17 |                 36 |

Every layout showed the full 2:00 strip, expanded All events from 15 to 35, returned two goals when filtered and returned focus to More on close. The page, panel and penalty strip had no horizontal overflow. All twelve scoped panel axe checks passed using the same rule tags. The shortest embedded layout left 76 px below the sticky panel header, so reading several rows required scrolling.
