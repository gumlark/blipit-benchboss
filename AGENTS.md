# Bench Boss Hockey

Hockey, not baseball. Same idea as Legends: the game is a pure function, the page is a client.

The league is invented. Do not add NHL clubs, NHL seasons, or real players.

## Where things go

- A rule about one game belongs in `packages/engine`. It must not import React.
- A roster, a dressed lineup, a standings row, or the made-up league belongs in `packages/league`.
- A spoken line belongs in `packages/broadcast`.
- The page in `src/` calls `makeLeague()`. It does not fetch a real league.

## Randomness

Use `draw(seed, key)` from the engine. Do not call `Math.random`. `makeLeague` has its own keyed draw so the league package does not depend on the engine at runtime.

## A game night

Dress 12 forwards, 6 defensemen, and 2 goalies. The rest of that club’s list are scratches. Do not invent a player who is not in `makeLeague`.

## Checks

Follow [testing rules](docs/testing.md). Start with one unit and typed mocks. Prove each new check fails when broken. Run affected integrations and browser or visual checks locally where available. Mark ready as soon as applicable local verification passes, without waiting for hosted CI. Keep required merge gates.

`yarn test` and `yarn typecheck` must pass.

Use [project context](docs/project-context.md) for skill routing, testing and evidence. Skills for agents are in `.agents/skills/`. `CLAUDE.md` is the longer map of the repo.

## Accessibility is part of every code review

Review accessibility on every change, including direct pushes and work by subagents. Record the affected screens, manual checks and automated results, or explain why the change has no user interface impact. For a changed flow add or extend a production Playwright test tagged @accessibility in e2e/. Run yarn build and yarn test:a11y with both desktop and phone projects in the Playwright container. Fix violations at their source. Do not blanket-disable rules or hide working controls from assistive technology.

Check keyboard-only operation, logical focus order and restoration, visible focus, Escape, names and states in the accessibility tree, status announcements, contrast, non-color cues, 200% text and narrow reflow, touch targets, reduced motion, captions and alternatives to audio or canvas where applicable. Automated checks alone cannot confirm conformance. Report any untested manual or screen reader scenarios explicitly. Reviewers must flag missing evidence or regressions before approval.

## Integration and releases

Use short-lived branches and pull requests into main. Only the lead pushes and merges. Delegated reviews stay local unless explicitly authorized. Make separate conventional commits for meaningful units, aiming for 10–20 minutes of active development when changes are ready. Integrate regularly through the protected branch. Never force-push, discard work, bypass checks or use administrator overrides for routine merges. Keep docs/swarm-status.md, docs/legends-parity.md and docs/implementation-status.md current.

Open a draft pull request as soon as the first coherent branch commit is pushed. Keep the same draft current with each meaningful push, including the latest tested commit, checks, pending work, material risks and preview status. Keep it in draft while implementation and local verification continue. Once ready, request review promptly. Hosted checks can still be running. All required gates apply before merge.

Use the owner's authenticated GitHub identity (maniator) and GitHub-provided private commit email for Ice commits. Public credits use gumlark, and feedback links use hello@gumlark.com. Keep the public mailbox out of Git author fields because Vercel requires a recognized account. Do not change global Git settings or rewrite history.

Follow [the release guide](docs/ci.md) and [.changes](.changes/README.md). Only main builds directly from Git, for staging.dynasty.blipit.net. Use the preview label on an open same-repository PR for a separate preview. Never push by hand to preview/pr-* or production. Never publish Ice from a Legends project or alter its game. The shared domain migration is [backlogged](docs/backlog.md).

Reserve production for a meaningful playable, audible or visible milestone or significant fix. For a release, review the change notes, typecheck, run relevant tests and build. Verify the game locally on desktop and phone with no critical runtime errors. Merge the release PR with a merge commit after the required checks. The Release workflow waits for CI on the exact main SHA and publishes through the existing maniator/blipit-ice production branch. Use the documented hotfix and rollback paths for exceptions. Verify production in the browser, record the release and limitations in docs/deployments.md and report the URL, source revision and what to try. Ordinary updates, documentation, scaffolding and refactors must never publish to production.
