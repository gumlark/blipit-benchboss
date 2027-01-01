# Bench Boss usage reports

The production game uses the shared BlipIt [privacy notice](https://gumlark.com/privacy) and profile service. Only eligible visits on https://benchboss.blipit.net can send reports. The recovery page is excluded. The four switches in `integrations/usage/build.ts` control the release. Recording still requires a fresh OK and a valid receipt.

## Reporting choices

An enabled build inserts the provider before the game mounts. It uses BlipIt project 838286 via e.gumlark.com. Core owns eligibility, visit and choice state, event delivery, profile leases and recorder masking. The shared components package supplies the recording question, styles and controls. Settings reopens the same question.

| Choice                                        | Visit and action counts       | Returning recognition and replay                                                         |
| --------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| Unanswered, No thanks or Close                | Anonymous                     | Disabled                                                                                 |
| OK                                            | Enabled                       | Requires fresh hockey permission, an active profile lease and the corresponding switches |
| Don’t count me here or on another BlipIt host | Stop, discard pending reports | Stop and withdraw                                                                        |

A past counts answer cannot authorize replay. Recording also requires the shared strict masking policy and an exact public path without query, fragment or dynamic identifier. No custom hockey recording transport is used. A player who changes their mind can open Settings. Escape dismisses Settings’ question without changing a prior answer.

Only the production HTTPS origin is eligible. On offline launch, allow a change in Settings and queue withdrawal for reconnection. Drop offline events. Exclude previews, staging, automation, known bots, privacy signals and excluded tabs. Vercel receives filtered page views only. Use a known route template for each page, including team, league and game paths. Discard unknown routes, query strings, fragments and free text.

| Surface                     | Allowed reports                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Navigation, help and footer | Known screen, fixed control or link code                                                                                  |
| Teams, saves and leagues    | Create, edit, delete, failure, start or completion and bounded league totals                                              |
| Exhibition and league games | Start, resume, completion, view, competition and manager on or off                                                        |
| Broadcast and sound         | Open, module load under two seconds or longer, failure, quality change, menu, replay, fullscreen, sound mode and captions |
| Reliability                 | Fixed error category and navigation duration under one second, under three seconds or longer                              |

Never add names, typed values, seeds, save contents, roster data, raw addresses, exception messages or stack traces. Reporting failures must leave game and storage behavior unchanged.

## Verification and releases

Use the [Core 0.15.1 release](https://github.com/gumlark/blipit-core/releases/tag/v0.15.1) for profile checks. The components package has its own pin in `package.json`. Verify each archive against its release SHA-256 manifest and npm SHA-512 integrity. Keep the Yarn lockfile and the SDK peers pinned. The workspace type check also checks the integration.

1. Run `yarn install --immutable`, `yarn workspace @blipit/sports-core build` and `yarn typecheck`.
2. Before enabling a release, run `yarn vite build --config integrations/usage/review.config.ts` followed by `yarn playwright test --config integrations/usage/playwright.config.ts --workers=1`. Never publish the review folder.
3. For the production build run `yarn build`, then `yarn playwright test e2e/consent.spec.ts --workers=1`. Both profiles exercise the actual shipping switches. Run the full required accessibility and gameplay checks before merging.

All consent tests intercept requests before navigation, block service workers, serve local game files and simulate profile receipts. Check that both first admission and renewal send the current page once after approval. A denied check or withdrawal must discard the pending page. Verify that payloads exclude raw addresses, private labels and typed values. Never generate live test visits.

Enable the four source switches together only after project, disclosure, receiver and package verification and owner approval. To disable the integration restore all four switches to false, rebuild and release through the same protected workflow. No saved game or profile migration is required.
