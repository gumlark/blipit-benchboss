---
name: blipit-realism-audit
description: Assess seeded hockey distributions and impossible outcomes after rules, rating or strategy changes.
---

Read [realism](../../../docs/realism.md) and [hockey](../blipit-game-review/references/hockey.md). Start with yarn test packages/engine/src/invariants.test.ts and yarn calibrate 5. Treat five games as a smoke check. For comparisons use matching seeds and clubs on both revisions, swap sides, report denominators, spread, tails and uncertainty for goals, shots, penalties, saves and overtime. Separate shootout scoreboard credit from individual scoring. Report the first impossible state with a seed and event. Never fit rates to one unusual result.
