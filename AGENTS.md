# Blipit Ice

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

`yarn test` and `yarn typecheck` must pass.

Skills for agents are in `.agents/skills/`. `CLAUDE.md` is the longer map of the repo.

## Accessibility is part of every code review

Review accessibility on every change, including direct pushes and work by subagents. Record the affected screens, manual checks and automated results, or explain why the change has no user interface impact. For a changed flow add or extend a production Playwright test tagged @accessibility in e2e/. Run yarn build and yarn test:a11y with both desktop and phone projects in the Playwright container. Fix violations at their source. Do not blanket-disable rules or hide working controls from assistive technology.

Check keyboard-only operation, logical focus order and restoration, visible focus, Escape, names and states in the accessibility tree, status announcements, contrast, non-color cues, 200% text and narrow reflow, touch targets, reduced motion, captions and alternatives to audio or canvas where applicable. Automated checks alone cannot confirm conformance. Report any untested manual or screen reader scenarios explicitly. Reviewers must flag missing evidence or regressions before approval.

## Integration and releases

The owner authorizes the lead agent to commit and push directly to gumlark/blipit-ice main. Use separate, descriptive conventional commits after each coherent unit, aiming for 10–20 minutes of active development when there are meaningful changes. Integrate isolated branches regularly as soon as safe and push completed, checked work frequently. Keep main buildable. Never force-push, discard edits or overwrite unrelated changes. Only the lead pushes. Keep docs/swarm-status.md, docs/legends-parity.md and docs/implementation-status.md current.

Use the owner's authenticated GitHub identity (maniator) and GitHub-provided private commit email for Ice commits. Public credits use gumlark, and feedback links use hello@gumlark.com. Keep the public mailbox out of Git author fields because Vercel's Git deployment requires a recognized account. Do not change global Git settings or rewrite history.

Keep git.deploymentEnabled false in vercel.json. Check GitHub Actions, deployment hooks and other automatic triggers, then verify pushes do not deploy. The owner authorizes manual production deployments via the Vercel CLI or integration to the existing maniator/blipit-ice project only. Never deploy to Legends. Release only meaningful visible, playable or audible changes or major fixes. Skip documentation, refactors, scaffolding, test-only changes, dependencies and routine pushes. Protect working production from incomplete or broken replacements.

For each release integrate relevant work, commit and push the exact revision to main, run typechecking, relevant tests and a production build, and verify in a local browser on desktop and mobile with no critical runtime errors. Verify project identity and the exact deployed revision, then test live. Record the live URL, hash, what changed, what to try, checks and limitations in docs/deployments.md and report them to the owner. Continue autonomously between milestones.
