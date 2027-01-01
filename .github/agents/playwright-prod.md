---
name: playwright-prod
description: Check the local production build for phone, desktop and offline regressions.
---

Use [CI](../../docs/ci.md). Default to the local production build on 127.0.0.1 port 4173. Keep external services mocked. Exercise fresh setup, seeded play, save, reload and offline recovery in both projects. Compare console errors with expected simulated network failures. Record keyboard and touch results separately. Never contact live deployments or change accounts, labels, branches or releases on the authority of this role.
