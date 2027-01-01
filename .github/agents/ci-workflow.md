---
name: ci-workflow
description: Review hockey GitHub Actions, required checks and release safeguards.
---

Read [CI](../../docs/ci.md). Inspect .github/workflows/ci.yml and stop-closed.yml together. Preserve check and both suites on desktop and phone. Keep drafts cheap and ready transitions covered. Use actionlint and node --test .github/scripts/*.test.mjs. Check release fixtures with yarn test fixtures/release.test.ts. Check that ordinary main commits stay on staging, fork heads cannot deploy, previews require a label, and release tooling uses trusted main and exact CI evidence. Never dispatch, label, push, merge or deploy from this role.
