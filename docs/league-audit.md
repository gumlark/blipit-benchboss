# Season continuity audit

The reference for L1–L14 is [the parity matrix](legends-parity.md). This audit distinguishes match data checks from interaction tests. Run from the repository root with Node 24.

```sh
yarn vitest run packages/league/src/continuity.integration.test.ts packages/league/src/season.test.ts packages/league/src/roster.test.ts src/cardHistory.test.ts src/Records.test.ts src/store.integration.test.ts src/synchronizedSeason.integration.test.ts src/recoverHistory.integration.test.ts
```

## Seeded competition

The continuity suite plays all 56 regular games and every playoff fixture through the game engine. The club seed is `continuity`, the league seed is `ice-year`, the format is eight clubs and four qualifiers. The suite shortens each period to 30 seconds and sets the overtime option to 20 seconds. The short clock deliberately sends many matches to extra time and does not estimate hockey scoring rates. See [the simulation audit](realism.md) for full-length games.

The audit run produced 47 shootouts in the regular season. The two semifinals ended 1–2 and 0–2, followed by a 2–3 final won by the Pulsars. Grey Wolf earned finals MVP. Across 66 completed fixtures, resubmitting a reversed score never changed the stored result and replaying a history entry never increased the count. For regular season, postseason and finals separately the suite compares all 160 player rows to the original game boxes, summing each statistic by player ID across both venues. It also checks goal and shot totals and excludes scoreless shootout decisions from individual goals.

## Full-length browser runs

Native headless Chrome used isolated desktop (1360 × 900) and touch phone (390 × 844) profiles. In each profile the production build generated a Meridian league with the seed `league-audit`, Sci-fi clubs, 100% parity, eight teams and four playoff places. Each ran all 56 regular games and eight playoff games. Later checks reopened copies of the profiles' real IndexedDB saves. These were standalone browser probes while Docker was unavailable. The regular Docker test journey in `e2e/game.spec.ts` also covers the two leader filters, goalie, MVP and bracket accessibility without simulating a second championship.

### Setup and continuity

- **L1, L10.** In year one Whitewater Orbits won the Cup. A new mixed league, Rival Cup, reserved the Orbits. Both profiles disabled Play season 2 and named the conflicting league. After confirming abandonment of Rival Cup, editing the generated Orbits to Atlas and creating season two, the new season showed Atlas and seed `league-audit-2`. Year one retained the Orbits. After one match in season two, abandonment, reload and restart, season two had a fresh ID and zero results. The career log retained all 65 games. The continuity suite also changes the roster order and checks that a result from the abandoned schedule cannot finalize the replacement fixture.
- **L2–L4.** The 16-team setup showed 480 regular games. Back and Cancel discarded a trial seed and restored the eight-team, 56-game default. Rolling a seed changed it. A Classic draft at 0% parity kept all eight clubs on Back and Next. All eight clubs were locked during that season and freed after abandonment. Hand-picking eight of ten available clubs produced a playable season. The mixed draft reserved one named club. The roster suite checks partial replacements, distinct IDs for new players and preservation of locked players.

### Fixtures, standings and playoffs

- **L5–L7.** Stop let the current game finish and left one box. Play a week reached day 8, Play to the playoffs reached day 15, and simulating the remainder ended on day 20. In a separate season a spectator took charge after one result. A second club offered no switch. Simulate the others left exactly one managed fixture and three finished boxes. Escape dismissed both the managed game and week confirmations. Reload preserved the managed fixture. The next day was locked. Leaving a paused game through Schedule opened the schedule with Continue. Cancel preserved the unfinished match and confirming a restart replaced it with a final box.
- **L8–L9.** Standings screenshots showed four numbered qualifying badges. Novas had 18 points, Orbits 16, Pulsars 16, Droids 15 and the first unseeded club Quasars 14. The compact phone table retained GP, W, L and OTL and offered Show all columns. Neither profile overflowed the page. Novas beat Droids 2–1. Orbits swept Pulsars 2–0, rested on day 17 and beat Novas 3–0 in the final. Theo Ramos was finals MVP. The memorable-game buttons opened the day 6 comeback, day 19 overtime final and day 10 shots leader. The continuity suite separately checks both directions of each standings tiebreak and two different seeds for an exact tie.
- **L11.** The schedule opened a day 7 Moons–Droids shootout with a 3–4 final, 2–3 shootout and 29–46 shots. Returning restored day 7 and exactly the previous page scroll position in each profile.

### Leaders, careers and cards

- **L12.** Recalculating goalie totals from the boxes, requiring 1,200 seconds per club game and at least one shot faced, matched all eight entries for SV% and GAA in each period. All 32 values matched on each device. Arlo Zoric had 93.8% and 1.80 in 11 regular games, then 96.8% and 0.96 in three playoff games.
- **L13.** The no-history page offered a club selector, Edit team and New exhibition game. Starting an exhibition reached Drop the puck. In the completed league Orbits had 19 GP, 13–6–0, 60 goals for, 38 against, +22 differential, five straight wins and a 7–3–0 last ten.
- **L14.** All 14 regular lines for Theo Ramos matched his original boxes for goals, assists, points, shots, plus/minus, penalty minutes, power-play and shorthanded goals, ice time, faceoffs, blocks, hits, takeaways and shifts. His day 14 line included four shots, two penalty minutes, 13:52, eight of twelve draws and 22 shifts. The playoff page showed five appearances and his global card had 19. The goalie-specific table included shots against, saves, goals against, SV%, GAA, shutouts, time, points and penalties. A missing player led back to Career stats. Neither log overflowed the page.

## Regression evidence

- **Competition filters and accessibility.** A playoff GAA link originally opened the regular-season card. The corrected link showed three playoff games, retained that scope across reload and returned to the selected category and period. Switching to the regular leader showed 11 games. Opening the MVP from that screen still showed five playoff games, and returning preserved the regular-season filter. Both profiles also kept the filters during navigation with session storage blocked. In that case a page reload cannot preserve the in-memory selection. The first axe run flagged eight bracket names without visible scores in each profile and one undersized desktop target. After the label and sizing corrections, the championship, goalie card and MVP card passed all six scans using WCAG 2.0 A/AA, 2.1 A/AA and 2.2 AA tags. Keyboard Enter opened the linked cards.
- **AI risk.** The previous worker launched both coaches at 50 even when a different value was saved. Set AI risk to 100 in an exhibition, reopen the unplayed season and start R1-0 separately via Watch and Auto-simulate. The watched bench reported 100. Both launch paths produced deeply equal boxes in both profiles including all 40 player lines, a 2–4 final and 35–33 shots. The same fixture at the default risk had finished 3–0 with 24–27 shots.
- **Stale writes and lost history.** Originally a stale upsert of two independent games left two career records but only one fixture. The merge and recovery suites now exercise conflicting snapshots, protected versions and missing career entries. `e2e/season-concurrency.spec.ts` covers two tabs, deletion, concurrent results and watched completion.
- **Player identity.** Refilling the final goalie and scratches after removal originally reused IDs with new ratings. The roster suite now asserts fresh IDs, retention of the original 19 players and successful rating locks through repeated edits.

The browser sample used one full playoff format. It does not cover every generator mix or every shortage correction, or establish a statistical relationship between the parity slider and simulated win totals. Phone emulation and axe scans leave physical touch and screen-reader use to human verification.
