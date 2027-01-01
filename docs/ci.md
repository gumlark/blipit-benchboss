# Continuous integration

The CI workflow checks pushes to main, pull requests and manual runs. Draft pull requests run formatting, ESLint, the sports-core workspace build, TypeScript, unit tests with coverage, and the production build. Ready PRs, main and manual runs also run integration tests. See [testing rules](testing.md). Marking a pull request ready for review adds browser tests. New commits and transitions to draft or closed cancel obsolete pull request runs. Editing the title or description only reruns the lightweight description check.

Four browser jobs run the same production build inside the Playwright 1.58.2 Noble container. Each device profile runs accessibility and the remaining journeys separately so one failure leaves the other three results available. Each job retains its own traces. When upgrading @playwright/test, change the image tag to the matching version in the same pull request. Browser diagnostics are retained for seven days on failure. The build artifact expires after one day. The coverage artifact expires after seven days. These workflows have read-only repository access or no token permissions and contain no deployment steps.

## Test selection and evidence

CI deliberately runs every unit test, including for documentation changes. On ready PRs, main and manual runs it also runs every journey once per device. The two suites use complementary Playwright filters on @accessibility. Each job first lists the entire device inventory without a filter and compares the expected test IDs with the completed report. Keep the tag on changed accessibility flows. No path shortcut can satisfy a required browser check. CI rejects focused tests. An empty run, a skipped test, a flaky result or an unexpected device fails the browser job. Look for results.json, screenshots, traces and attached axe violations in its failure artifact.

Use a seeded unit test close to the owning package. Mock time, storage and expensive rendering at the boundary, restore mocks after each test and keep unit files isolated. Reserve fixtures/ for cross-package contracts such as the Core consumer and the in-memory release CLI. For persistence, start from a known seed in a fresh browser context, save through the UI, reload and compare resumed state. See e2e/game.spec.ts and e2e/library-isolation.spec.ts. Exercise the service worker with the production build and offline context, including reconnection. Review visible changes on both devices. There is no shared screenshot baseline to regenerate.

Drafts measure unit coverage separately. Run 53133824066 measured 40.67% statements and lines, 59.1% functions and 88.04% branches without integrations. The draft-only floors are 40%, 59% and 88% respectively. No other job selects the unit-only profile.

The main build at run 52044665332 measured 72.26% statements and lines, 70.18% functions and 90.64% branches. V8 enforces floors of 70%, 68% and 88% respectively across the existing source set. Review the HTML report before changing a floor. CI caches Yarn archives only and always installs immutably. Update the pinned Yarn file, configuration, commands and lock together. Review action updates alongside the runner and Node requirements.

## Running the checks locally

Use Node 24 from .nvmrc and the pinned Yarn release from the repository root. The workspace build, typecheck and coverage commands cover the same steps as packages:check with coverage enabled. Running both would repeat the suite.

```sh
node .yarn/releases/yarn-4.19.0.cjs install --immutable
node .yarn/releases/yarn-4.19.0.cjs format:check
node .yarn/releases/yarn-4.19.0.cjs lint
node .yarn/releases/yarn-4.19.0.cjs workspace @blipit/sports-core build
node .yarn/releases/yarn-4.19.0.cjs typecheck
node .yarn/releases/yarn-4.19.0.cjs test:coverage
node .yarn/releases/yarn-4.19.0.cjs build
node .yarn/releases/yarn-4.19.0.cjs e2e
```

Run `node --test .github/scripts/*.test.mjs` for deployment mocks and browser selection. For one CI lane use `node .github/scripts/browser.mjs accessibility phone` or substitute gameplay and desktop. These require the same browser environment as e2e.

Run the last command in the matching Playwright environment with the built dist directory available. Validate workflow syntax with `actionlint .github/workflows/*.yml`.

## Pull request description

For a human-authored pull request ready for review, fill in each second-level heading in the template. Summary, Changes, Testing, Accessibility and Risks each require descriptive text. HTML comments and checklist items alone do not count. The validator reads the body as data and runs without checking out any code. Drafts and bot-authored pull requests skip this check.

## Branch and deployment policy

Ice follows the [Legends release workflow](https://github.com/gumlark/blipit-legends/tree/40d6f30/.github/workflows). The branches and the project are specific to hockey.

| Event                                                           | Result                                                                                                                       |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Ordinary feature branch or unlabeled PR                         | No Vercel build                                                                                                              |
| Open same-repository PR targeting main with the `preview` label | The Preview workflow builds the current PR head, refreshes one bot comment and repeats on each push                          |
| Remove `preview` or close the PR                                | Remove the generated branch and the marked bot comment. Historical Vercel deployment URLs remain subject to Vercel retention |
| Push to `main`                                                  | Update [permanent staging](https://staging.benchboss.blipit.net). The Release workflow checks for a version increase         |
| Merge a valid release and pass CI                               | Tag the tested source, publish a GitHub release and advance `production` for [Bench Boss](https://benchboss.blipit.net)      |

Two active GitHub rulesets on main block deletion and force pushes for everyone and require PRs with checks for normal changes. The latter has the same organization administrator exception as Legends. No approval count or strict up-to-date requirement is set. Required GitHub Actions checks are `check`, `accessibility on desktop`, `accessibility on phone`, `gameplay on desktop` and `gameplay on phone`. The description, change note and preview jobs are separate. Auto-merge is available and merged branches are cleaned up. The production branch also blocks deletion and force pushes.

### Changing hockey addresses

The production and main hosts are separate browser origins. Keeping the same app ID and storage keys preserves data only on the same origin. Before retiring an address, use Back up or restore on that address, prepare and download a .blipit file, then review and restore it on the replacement. Verify saved games and standings before removing the original. Keep staging behind Vercel sign-in and verify the staging label and noindex header on each staging hostname.

### Preview operations

The preview job checks out only deployment tooling from main and re-reads the PR state and exact head. It uses the GitHub token and never executes the PR checkout in the deployment job. Consider same-repository writers trusted. Forks cannot get a preview. A scheduled sweep removes stale preview refs missed by events, for example after a skipped CI run. To retry, run **Preview** on main with the PR number. Without a number it only cleans up. With a number the current label is still required.

The original vercel.json allows only main. Synthetic commits made by GitHub Actions preserve the app, install and build commands and rewrites, omit .github, stamp the original source and enable just the intended branch. The exact branch is `preview/pr-N` or `production`. Each update appends to that branch without rewriting history. Only generated preview branches belong under this prefix. No Vercel access token is stored in GitHub. Keep Vercel connected to gumlark/blipit-benchboss with production tracking **production** and staging tracking **main**.

### Production

1. Add [a change note](../.changes/README.md) for player-facing changes. Leave the app version alone. No release occurs on an unchanged version.
2. When the milestone passes staging review, the repository owner runs **Cut release** from main. The optional version must meet the bump from the pending notes. The workflow opens a `release/<version>` PR. Keep GitHub Actions permission to create pull requests enabled. If GitHub suppresses checks on a bot-created PR, start them in GitHub or close and reopen the PR as a maintainer.
3. Inspect the changelog and run the desktop and mobile game checks. Merge using a merge commit under an account recognized by Vercel. The **Release** workflow waits for a successful CI run on that exact push. It validates the changelog, pending notes and tag history, publishes the tag and GitHub release, then advances production. It checks the source SHA and version at [the stable Ice alias](https://blipit-ice.vercel.app/version.json). Compare that stamp with the custom domain after publication. Record the result in [deployment history](deployments.md).
4. For a time-critical fix, start a trusted `release/` branch from the live tag. Apply only the fix and its note, cut the version, run **CI** manually on that branch, then run **Release** on the same branch and commit, leaving the tag input blank. Merge the fix back. Retain other pending notes.
5. For rollback, first verify saved-data compatibility. Run **Release** from main with a previously published stable tag such as `v1.2.0`. Confirm the live source and check gameplay again. Never move the tag or force-push the branch. Releases before this workflow have no managed tag or stamp. Keep the corresponding Vercel deployment available for recovery.

Run `node --test .github/scripts/deploy.test.mjs`, `yarn test fixtures/release.test.ts` and `actionlint` after any workflow changes. Verify real preview creation and cleanup on a same-repo test PR. Never create a production release for an infrastructure test.
