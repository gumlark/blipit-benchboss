# Bench Boss usage reports

**Shipping is disabled.** The shared [privacy notice](https://gumlark.com/privacy) and profile service are separate from game activation. No reporting provider, prompt, browser identifier, profile service or replay starts in the normal game or recovery page. The four switches in `integrations/usage/build.ts` are source constants. A URL or saved preference cannot turn them on.

## What the review build exercises

The review build inserts the provider before the game mounts. It uses BlipIt project 838286 via e.gumlark.com. Core owns eligibility, visit and choice state, event delivery, profile leases and recorder masking. The shared components package supplies the recording question, styles and controls. Settings reopens the same question.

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

## Local verification and activation

Keep the candidate outside the game's installed dependencies. In a disposable checkout, unpack the matching Core and components archives under `integrations/usage/node_modules/@gumlark` alongside pinned peers posthog-js 1.467.6, @posthog/core 1.74.2 and @vercel/analytics 2.0.1. Do not publish or serve the review build. From the repository root run

```sh
yarn tsc -p integrations/usage/tsconfig.json
yarn vite build --config integrations/usage/review.config.ts
yarn playwright test --config integrations/usage/playwright.config.ts --workers=1
```

The tests serve only local files, block service workers, intercept all requests before navigation and use synthetic profile responses. Check desktop and phone choices, keyboard return, zoom, accessibility, withdrawal, privacy and payloads. Repeat on the published packages before activation.

Activation requires accurate public disclosure, approval for the production host and profile service, published dependencies pinned in the workspace lockfile, verification of the proxy, privacy and cross-host withdrawal safeguards, and separate owner approval. Recheck the production browser profiles, offline behavior and manual accessibility before enabling. Keep all gates closed until those checks pass.

## Release handoff

For an approved activation, set `enabled`, `profiles`, `recording` and `vercel` together in the shipping configuration. The recording question describes both returning recognition and replay. Do not ship it with a partial configuration. Keep the approval and package checks above. To disable the integration, restore all four switches to false and rebuild through the normal release workflow.

Suggested player note for the activation release

> You can choose whether to share masked recordings of your visits. Open Settings to change your answer or stop all reporting across BlipIt games. No thanks leaves anonymous visit counts on.
