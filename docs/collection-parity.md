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

1. **Protect writes.** Implemented in `src/synchronizedLibrary.ts` and `src/store.ts`. Compare each changed club with its baseline, merge unrelated changes and reject competing edits. Keep the actual revision for each saved game. Reject mismatched keys, rewinds, deleted slots and divergent coaching commands. On browsers with Web Locks, serialize new exhibitions across tabs. Confirm the current oldest revision, insert before removal and roll back that specific insert on a conflict. Devices without Web Locks retain revision checks, but simultaneous independent inserts can exceed the limit. Abrupt shutdown between the two writes can also leave an extra game. Retain both copies and let the player choose which to delete.
2. **Keep the season safeguards.** `src/synchronizedSeason.ts` merges against current revisions, replays accepted results through `finalize` and rejects disputed boxes. `src/recoverHistory.ts` repairs missing season records without replacing protected rows. It also rebuilds missing exhibition records from validated final slots. New-season enrollment uses Web Locks where available and a fresh overlap check against current clubs. Without Web Locks, independent simultaneous enrollments cannot be fully serialized.
3. **Split only with a recovery plan.** Start with typed club, player and indexed fixture records. Retain ordered, immutable game lineups with player IDs and the actual starting goalie. Key future workload by season, club and player. Keep a versioned, resumable game snapshot and a committed event boundary if old periods move out. Derive skater and goalie indexes from accepted results. A partial multi-collection write must be repairable before the next fixture advances.

Legends uses explicit disk reads and conflict retries in `src/storage/storedDocs.ts`, season locking in `src/features/league/storage/leagueStore.ts` and stale-save guards in `src/features/engineGames/storage/engineGameStore.ts`. Dynasty enables RxDB multi-instance updates. Its per-tab write queue alone cannot resolve stale intentions.

## Before any migration

Copy into a separate versioned store, preserve unreadable rows, verify IDs, chronology, lineup order, totals and deterministic resume before switching. Keep the original recoverable through quota failure, interruption or a competing tab. Extend `src/store.integration.test.ts`, `src/synchronizedSeason.integration.test.ts`, `src/recoverHistory.integration.test.ts` and `e2e/season-concurrency.spec.ts` with independent club edits, deleted slots, same-tick decisions, simultaneous enrollment and interrupted exhibition finals.
