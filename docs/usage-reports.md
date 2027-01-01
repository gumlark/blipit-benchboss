# Bench Boss usage reports · inactive

The public game collects nothing. Keep that promise until the studio policy and server explicitly cover hockey and a separate activation is approved. The game has no production import of integrations/usage/client.ts. No provider, question, profile, browser identifier, replay or network queue starts in the shipped game. The optional adapter is deliberately outside the game build. It imports Core, without vendoring a banner or adding another SDK.

## What a future approved build can count

The reference is Legends ad8a5d5, especially docs/analytics.md, docs/broadcast/analytics.md, the shared analytics policy and the recording client. Baseball's recording and cross-visit profile permissions do not apply. Project 838286 uses the BlipIt ingestion host e.gumlark.com. Reports say benchboss, hockey, production and the release version.

| Surface                                                          | Projection                                                                              | Excluded                                                                          |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Home, settings, guide, reports, saves, stats, editor and leagues | Page template, allowlisted control, studio link                                         | Raw routes, search text, form content, external destinations                      |
| Team editor and saves                                            | Create or edit after a successful write, explicit save, deletion, failure               | Names, rosters, game data and files                                               |
| League                                                           | Start and first championship transition, club count and scheduled days                  | League ID, standings, results and seed                                            |
| Exhibition and live play                                         | New game, resume, final result committed, manager on or off, league or exhibition, view | Play events, scores, player names and save contents                               |
| Broadcast and sound                                              | Classic, 3D or Radio, commentary mode, captions                                         | Audio, volume levels, device names and recordings                                 |
| Reliability                                                      | Fixed error category and coarse navigation duration under 1 s, under 3 s or longer      | Exceptions, stack traces, resources, raw timings from the game, click diagnostics |

Core validates shared screens, links, saved teams and completed seasons. Hockey-specific events avoid guessing a baseball engine or league source. Unlisted controls do nothing. Reports never drive the game. Recovery is isolated. No analytics script is loaded from the backup page.

## Activation gates

1. Get explicit policy and server approval. Verify production project, allowed origin, anonymous processing, proxy cookie and IP handling, and withdrawal across games. Keep recording and browser profiles disabled.
2. Require a published Core release with counts support for benchboss and the shared consent component. Typecheck the separate adapter against the exact release and its pinned PostHog peers. Commit only published dependencies and their lockfile. Use the packaged candidate for isolated checks. Never commit a local resolution.
3. Only then connect mountCounts before React mounts. Only https://benchboss.blipit.net with a current local yes may send. No, Close, off, missing permission, privacy signals, automated visits, count=off, staging, previews, unknown paths and offline use must not send. No retry. A new grant starts fresh in memory. Use the shared component in Settings to revise the choice.
4. Recheck the intercepted-request tests, keyboard, narrow and zoom layouts, both production browser profiles, screen reader behavior and the full release checks before requesting activation. Never use live player or test data for verification.
