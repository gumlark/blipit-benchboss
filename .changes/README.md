# Change notes

Every pull request that changes the game includes a new Markdown file here. Give it the branch name with slashes replaced by hyphens. For example, use `fix-goalie-camera.md` for `fix/goalie-camera`. If a note with that name is already on `main`, add a suffix such as `-2`. A batch should keep a separate note for each change.

```markdown
---
level: patch
---

- The goalie camera follows the puck through traffic.
```

| Level   | When to use it                                             |
| ------- | ---------------------------------------------------------- |
| `major` | An incompatible change to saved games or a named milestone |
| `minor` | A new feature or a visible improvement                     |
| `patch` | A fix for players                                          |
| `none`  | An internal change with no effect on players               |

Write one bullet per change for players. End each bullet with a period, question mark or exclamation mark. Leave the body empty for `none`. Documentation, tests and checks alone need no file. Leave the version in `package.json` alone on ordinary branches. Run `yarn release:check` to check committed changes against `origin/main`.

## Preparing a release

On a `release/` branch, run `yarn release`. It raises the version by the largest waiting level, moves the bullets into [the changelog](../CHANGELOG.md) and removes the collected notes. To choose a milestone, run `yarn release 1.0.0` with a version at least as high as the calculated one. Review the wording and commit the version, changelog and note removals together.

For a single urgent fix, branch from the live tag under `release/` and include its note. Keep unrelated changes on `main` pending. If the fix has a duplicate note on `main`, remove that note when merging the fix back. A merge that leaves the version unchanged cannot publish a release.

Adapted from the change-note guide in `gumlark/blipit-legends` under GPL-3.0-only.
