# Testing Bench Boss Hockey

## Pick the smallest test

1. Search for the assertion, seed and fixture first. Begin with one unit in a neighboring .test.ts or .test.tsx file. Keep quick, deterministic calculations and fixed data real. Replace collaborators that own behavior, state, timing, I/O, randomness, audio, rendering or whole simulations. Type each mock with vi.mocked, satisfies or Pick. Never copy production calculations into a fake. Give each mocked unit its own tests in the same change. Restore globals, timers and spies.
2. Name tests requiring real collaboration .integration.test.ts or .integration.test.tsx. This includes full seeded simulations, real model measurements, storage recovery and upgrades. Split mixed files. Never rename a test just to bypass a guard. Use the smallest hand-built play or saved state that exercises the behavior. Compare deterministic events, not recording durations. Keep full play for end-to-end progression, invariants and calibration.
3. Draw 3D only in the production browser. Measuring real geometry without a renderer belongs in integration. The guard in fixtures/unit-guard.ts rejects real Three.js and Rapier in units. CI checks direct imports and renderer construction too.
4. Prove a new or newly mocked check fails on a deliberate fault. Restore only that change and rerun. Record the fault and both outcomes. Check each behavior once at the lowest useful level. Never increase a wait, retry count, timeout or tolerance to hide failures.

## Commands and timing

Use the [CI setup](ci.md). Run `node scripts/test-lane.mjs unit` or `node scripts/test-lane.mjs integration`. Append `--list` for discovery without execution. The integration lane deliberately runs all integrations so shared workspace changes cannot evade selection. Run `yarn test` for both, or target a file such as `yarn test fixtures/director.integration.test.ts`. Run `node --test .github/scripts/test-policy.test.mjs` for classifier and spec checks.

Vitest isolates files. Its reporter prints the ten slowest with collection, setup and execution costs and fails CI above 45 seconds per unit file or 60 seconds per integration file. Reduce work and reuse setup. Browser specs warn from 500 lines and fail from 900. Keep the existing format, lint, type, coverage and build checks.

## Browser and visual evidence

Run the production build in the pinned Playwright container. Use both desktop and phone, including the full @accessibility flow for UI changes. Follow [the accessibility checklist](../AGENTS.md). Use e2e/fixtures/exhibition.ts for the winter0 input. For actual save recovery follow e2e/backup.spec.ts. Always use a new context and synthetic data. Test the real launch path when testing startup, final progression or determinism.

Keep device routing static. Never skip a failing browser at runtime. Check the smallest breakpoint, reflow, focus restoration and motion. Use the 3D journey in e2e/game.spec.ts and offline arena coverage for rendering changes. Check the same event, seed, viewport and orientation before and after. Review images manually and retain only relevant differences. There is no committed visual baseline suite. Never regenerate images blindly. Node measurements alone cannot verify browser motion or sound.

## Draft and review policy

Keep work in draft through local verification. Drafts run every unit with coverage plus formatting, lint, types and build. Before ready, run affected integrations, browser journeys and visual comparisons. As soon as implementation and applicable local tests pass, mark the PR ready for review. Do not wait for hosted CI to start or finish, reviewer feedback or a separate coordinator handoff. Record local results, unavailable checks and pending hosted jobs separately. Review readiness grants no merge or release permission. Every lane enforces isolated unit coverage under `coverage-unit/`. Ready PRs, main and manual CI also run the combined suite with coverage and both device profiles. Keep all five required checks. Hockey's 3D journeys run in the normal browser matrix. No extra dispatch is required.

Target main for engine, saves, privacy or service worker changes and verify them independently. When the owner establishes a batch, target it for small related work, keep component PRs in draft and run every check including 3D on the combined revision. Never use batching to bypass protected checks.
