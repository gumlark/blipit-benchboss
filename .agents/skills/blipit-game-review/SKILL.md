---
name: blipit-game-review
description: Playtest Bench Boss Hockey on phone and desktop for game feel, coaching, accessibility and broadcast quality.
---

Read [reviewers](references/reviewers.md) and [hockey](references/hockey.md). Use one or two perspectives for a small change and two or three for a broader review. Label author checks as self-review. Inspect behavior before the diff when possible. For tooling alone explain why there is no player impact.

Use the [CI guide](../../../docs/ci.md) and built game. Follow e2e/game.spec.ts for a repeatable journey. Open /exhibition/new locally, enter winter0 in Game seed, choose Classic and Drop the puck. Record the clubs and bench choice. Repeat with Away selected. Pause, change a tactic, save and reload, then compare the bench, score, time and play sequence. For a small UI change exercise the affected flow and one failure path on phone and desktop. For broader changes watch a full game through the final horn.

Check [play and feel](references/play-and-feel.md) and [broadcast](references/broadcast.md). For footage use blipit-video-review. For odds use blipit-realism-audit. Report revision, seed, device, period, clock, expected versus observed behavior, reproducer and smallest useful evidence. Separate observations from suggestions. List untested hardware, audio and assistive technology. Never infer physical frame rate or screen reader behavior from emulation.

From the repository root, run `node .agents/skills/blipit-game-review/scripts/play.mjs coach phone --plan` to inspect the selected journey. Choose coach, offline, backup or install and phone or desktop. Remove --plan only in the matching Playwright environment with a production build. The automated check complements direct observation.
