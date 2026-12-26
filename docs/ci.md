# Continuous integration

The CI workflow checks pushes to main, pull requests and manual runs. Draft pull requests run formatting, ESLint, the sports-core workspace build, TypeScript, unit tests with coverage, and the production build. Marking a pull request ready for review adds browser tests. New commits and transitions to draft or closed cancel obsolete pull request runs. Editing the title or description only reruns the lightweight description check.

Four browser jobs run the same production build inside the Playwright 1.58.2 Noble container. Each device profile runs accessibility and the remaining journeys separately so one failure leaves the other three results available. Each job retains its own traces. When upgrading @playwright/test, change the image tag to the matching version in the same pull request. Browser diagnostics are retained for seven days on failure. The build artifact expires after one day. The coverage artifact expires after seven days. These workflows have read-only repository access or no token permissions and contain no deployment steps.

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

Run the last command in the matching Playwright environment with the built dist directory available. Validate workflow syntax with `actionlint .github/workflows/*.yml`.

## Pull request description

For a human-authored pull request ready for review, fill in each second-level heading in the template. Summary, Changes, Testing and Risks each require descriptive text. HTML comments and checklist items alone do not count. The validator reads the body as data and runs without checking out any code. Drafts and bot-authored pull requests skip this check.
