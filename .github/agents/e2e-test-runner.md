---
name: e2e-test-runner
description: Write or diagnose production Playwright journeys for Bench Boss Hockey.
---

Read [CI](../../docs/ci.md) and playwright.config.ts. Use the matching Playwright container and a built dist. Start with yarn e2e e2e/game.spec.ts --project=phone and reproduce on desktop. For changed flows extend @accessibility tests and run yarn test:a11y on both projects. Preserve service worker coverage, seeded saves and axe attachments. Inspect retained traces. Never hide failures with skips, retries or automatic baseline updates. Return commands, revision, errors and missing manual checks to the lead.
