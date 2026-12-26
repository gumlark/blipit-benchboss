# Local collection parity review

This source review compares [Legends PR 587](https://github.com/gumlark/blipit-legends/pull/587) with Dynasty. It proposes follow-up work. The shared interface changes leave existing databases intact.

## What each game stores

Legends defines 13 typed RxDB collections in `src/storage/db.ts`. Dynasty validates TypeScript game models in `src/store.ts` and stores them as JSON in one RxDB collection named `items`, with fields `id`, `v` and `value`. Startup reads all rows. The database cannot index fields inside the JSON string.

| Data              | Legends collections                                                | Dynasty today                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clubs and players | `teams`, `players` with global player IDs, club and roster order   | One `teams` row contains every club and ordered roster. Player IDs, replacement counters, locked ratings and team revisions exist in `packages/league/src/roster.ts`.                             |
| League            | `seasons`, `seasonTeams`, `seasonGames`, `seasonPlayerState`       | One `season:<id>` row holds frozen teams, fixtures, completed boxes, series and year. Standings derive from results. No separate season workload record exists.                                   |
| In progress       | Legacy `saves`, `events` and current `engineGames`, `engineEvents` | A `slot:<id>` contains the whole engine snapshot, events, commands and pending choice. Legends also deliberately keeps each playable checkpoint atomic. It separates finished half-inning events. |
| Career            | `completedGames`, `batterGameStats`, `pitcherGameStats`            | A `record:<id>` contains the box and both teams. The box uses 20 ordered slots per side. Reading players from today's roster would corrupt historical attribution.                                |

## Priorities

1. **Protect writes first.** In `src/main.tsx` a tab submits its whole club list. In `src/store.ts` both teams and slots use unconditional `incrementalUpsert`. A stale edit can revert a different club. A late page-hide save can rewind a game or recreate a deleted slot. Compare the edited club's base revision against the current row, preserve independent changes, and recheck active-season locks at commit. Separate game creation from updates. Reject deleted, finished, incompatible or newer checkpoints and conflicting same-tick coaching choices. A timestamp alone cannot establish which game advanced.
2. **Keep the season safeguards.** `src/synchronizedSeason.ts` merges against current revisions, replays accepted results through `finalize` and rejects disputed boxes. `src/recoverHistory.ts` repairs missing season records without replacing protected rows. Add the same recovery check for an exhibition interrupted between its final slot and career write. Serialize new-season enrollment across tabs so overlapping clubs cannot enter two active leagues.
3. **Split only with a recovery plan.** Start with typed club, player and indexed fixture records. Retain ordered, immutable game lineups with player IDs and the actual starting goalie. Key future workload by season, club and player. Keep a versioned, resumable game snapshot and a committed event boundary if old periods move out. Derive skater and goalie indexes from accepted results. A partial multi-collection write must be repairable before the next fixture advances.

Legends uses explicit disk reads and conflict retries in `src/storage/storedDocs.ts`, season locking in `src/features/league/storage/leagueStore.ts` and stale-save guards in `src/features/engineGames/storage/engineGameStore.ts`. Dynasty enables RxDB multi-instance updates. Its per-tab write queue alone cannot resolve stale intentions.

## Before any migration

Copy into a separate versioned store, preserve unreadable rows, verify IDs, chronology, lineup order, totals and deterministic resume before switching. Keep the original recoverable through quota failure, interruption or a competing tab. Extend `src/store.test.ts`, `src/synchronizedSeason.test.ts`, `src/recoverHistory.test.ts` and `e2e/season-concurrency.spec.ts` with independent club edits, deleted slots, same-tick decisions, simultaneous enrollment and interrupted exhibition finals.
