# Blipit Ice progress

See the [January screen plan](ui-parity.md) for the presentation-only pass. The hockey simulation remains on hold.

## Current checkpoint

**Keep new hockey development paused until baseball physics is validated.** [PR 3](https://github.com/gumlark/blipit-benchboss/pull/3) merged at 7866e6b, [PR 5](https://github.com/gumlark/blipit-benchboss/pull/5) at e99231b and [PR 4](https://github.com/gumlark/blipit-benchboss/pull/4) at 03f69c8. [PR 6](https://github.com/gumlark/blipit-benchboss/pull/6) merged at 8108bfa with the stride, runner, shot release, portrait framing, cover, flight order and cage changes. [PR 7](https://github.com/gumlark/blipit-benchboss/pull/7) merged at 232144e with the game-wide Beta label. See [release 0.2.0](https://github.com/gumlark/blipit-benchboss/pull/8) for deployment checks, [production history](deployments.md) and [swarm status](swarm-status.md).

When work resumes, review baseball’s results with Core before evaluating hockey cylinder contacts. Use the [puck audit](puck-contact-audit.md), [moving blade cases](blade-motion.md), [mass and recoil](equipment-physics.md), [ice and air](rink-environment.md) and [contact tolerances](physics-evaluation.md). Revisit passes and own goals, residual post and board time, goalie contact across an earlier bounce, camera redraw while paused, short replay seeks and low-rate skating. Repeat the seeded and device comparisons. Keep live hockey on its existing engine until those checks support a change.

## December 26 · protected shared UI branch

Draft PR 3 uses the five official Core 0.6.1 packages. At 69cb58a the full GitHub matrix passed. The signed-in preview uses a separate origin from permanent staging. See [swarm status](swarm-status.md) for follow-up results and [deployments](deployments.md) for access and revision history. Portable .blipit restore verifies and opens a separate library, keeping the original. App upgrades preserve the origin, manifest id and existing database selection.

League setup uses optional repeat settings and guards discards and duplicate names. The staging build has its own visible identity. Music continues through Help. The rink now includes shared house artwork and an organ that responds to whistles. The revised grips, pads and planted blades are visible in play and in the two new home photographs. The [shared UI review](shared-interface.md) records the cross-sport music proposal. Next up are the common wizard and editor controls, and a staging-only route back to sign-in.

Ice main cb9087db5ca217a7d74a8772604bb1c089736ecb was clean. Isolated feature/ice-rink. Removed tracked src and packages by path without reading them. Legends separate clean master checkout, commit in legends-parity.md. Node 24.24.0, pinned Yarn 4.19.0. Manager Mode follows the brief over the old CLAUDE file.

Start with the engine and Classic. Follow with league, teams, audio, arena and acceptance evidence. Commands from ice with Node 24 use node .yarn/releases/yarn-4.19.0.cjs in place of yarn if needed. See legends-parity.md for pending checks.

## Headless match

Node 24.24.0 with pinned Yarn install, node node_modules/vitest/vitest.mjs run (14 tests passed) and node node_modules/typescript/bin/tsc --noEmit passed. Initial winter0 sample had excessive shots and offsides. After reducing the propensity to shoot and tuning conversion, node node_modules/tsx/dist/cli.mjs scripts/calibrate.ts 10 gave 63.5 shots and 6.9 goals. Shifts and offsides still too high. Recalibrate after intelligence updates. First local Qwen review hit HTTP 500. Smaller Qwen returned an incomplete roster review with speculative collision and swap scenarios. Direct tests check preservation, numbering, eligibility and locks.

## 2026-12-25 integration

- Pushed through 80fb449. Node 24 typecheck, unit tests, production build and GitHub CI succeeded. Docker Playwright 1.58.2 verified 28/28 browser journeys across phone and desktop builds, including a completed season, offline shell, coaching and camera use.
- 56492d6 through 971ff79 add 24 seat choices, an arena scoreboard, improved voice calls (523 clips), new penalty and substitution logic, improved memory safety and validated settings. Ran node node_modules/typescript/bin/tsc --noEmit, node node_modules/vitest/vitest.mjs run (142 tests), node node_modules/eslint/bin/eslint.js src packages and yarn build successfully. Classic HTML no longer preloads the separate Three.js or arena chunks.
- Fourth independent paired simulation sweep underway. Keep investigating long shifts and goalie pulls. See docs/swarm-status.md, docs/qa.md and docs/realism.md. Work in progress on Legends-style hockey branding, the in-game cover shot, TV graphics, shootout approach and advanced records. Check every route after changes. All captures should use genuine game geometry and state.

## Integration through a6d9c7e

- The title is BlipIt Bench Boss Hockey. Package IDs, database keys and the existing Vercel project stay unchanged. The repository is now gumlark/blipit-benchboss. Contact is hello@gumlark.com. Existing historical commits are preserved.
- Integrated validated shootouts, TV controls on the rink, stats drilldowns, streak ordering on reload and interruption-safe calls. Five simulation sweeps in docs/realism.md. See docs/ci.md for browser commands. Local checks with Node 24, yarn lint, yarn typecheck and yarn test passed 168 tests. Browser checks use the Playwright container and one worker to avoid parallel software renderer contention.
- Additional priorities after this push are human body geometry, skating, stick reach, screen captures and an editor comparison against the updated read-only master 00d250f25aeab8eeb336a0cc2c6f962565f20f8f. Keep investigating the longest recorded shifts.

## 2026-12-25 through e15399c

- Verified GitHub account attribution for 3415fdd, direct push through e15399c and the disabled deployment rule. No automatic deployment appeared on that push.
- Integrated 102b560 through 4ea055a for clash-safe kits, 30 faces, full-body rigs, suited bench staff, seated fans, skater and goalie helmets, editor details, goalie decision logic, calls and records. 1e53e6f relieves overdue skaters. a3c71c8 adapts the league-led launch of Legends PR 584. e15399c keeps saved units on replay and the result hidden.
- Node 24 with yarn typecheck, yarn lint, yarn test (218 passed) and yarn build. Browser checks use the pinned Playwright container. Current assignments in swarm-status.md cover compact division editing, league cards, rendering cost, real-time motion, regression checks and accessibility. Recheck desktop and phone on exact pushed revision before publishing.

## December 25, 21:35 Eastern

- 2b55b36 is on main. Last known ready production release is 3415fdd. Subsequent pushes through 2b55b36 did not trigger a new Vercel deployment.
- Integrated the Legends-style player card over saved league rosters, club editor save failures and keyboard navigation, mobile header and footer, and the in-game TV settings and coaching panels. AppHeader now provides a deterministic server media fallback for consumers. The desktop player journey had two Career stats buttons and now exercises the player link explicitly.
- In 260 matched games, away versus home breakaway attempts were 512 to 265. Reversing the move order flipped them to 250 to 543. Reading positions before anyone glides gave 591 to 570. Check the tuned threshold and resolve shot contacts in order of flight, then repeat on unseen seeds.
- See sibling-parity.md, swarm-status.md and deployments.md. Next review the net, broadcast angles, real gameplay home art and browser histories before the next manual release.

## December 25, 22:02 Eastern

- 0e9be92 pushed and verified against origin/main. The 280-test clean checkout reported 59.13% statements and 88.70% branches in the unit coverage run. The main entry was 249.69 kB gzip. Arena and Three load separately at 213.05 and 179.79 kB gzip. See docs/realism.md for retained seeds, shots, effects and measurement limits.
- Repeatable real-shot covers are documented in docs/identity.md. Matched 390 and 1360 CSS pixel references from the Legends session and checked the Ice home at 320 and 768 as well. Header and title now share the same landmarks, league action and overflow navigation. The official goal diagram informs both meshes. See the [NHL rulebook](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=6).
- Native review found the landscape toolbar was cut off, immediate pause needed starting players, a marker could cover a frozen glove and officials needed to physically release the puck. The menu test exposed a paused video stream without an initial frame. Address these in the next integrated revision. Validate production startup as well as typecheck because an earlier local split put a synchronous camera helper inside the lazy arena chunk.
- Menu music is [First Shift](hockey-music.md). It follows music volume, waits for the studio, continues during navigation and suspends during a game.

## December 25, 22:22 Eastern

Released 7bb6a14 from clean main after an immutable install, format, lint, typecheck, 303 tests, build and local desktop and phone journeys. Verified the public production alias and its Git SHA. See deployments.md. Compared fresh post-intro hero screenshots with Legends. Sent the sibling agent the layout and storage review. In the next tree, season edits reconcile through RxDB, advancement awaits the winning revision, obsolete slots are excluded on load and disputed career boxes cannot replace an existing result. Explicit saves now wait for a successful write and keep the dialog open on failure. Physical spacing, pass recovery and frame behavior are under a new 2,720-game check. See realism.md, arena-review.md and swarm-status.md for evidence and limits.

## December 25, 22:38 Eastern

Pushed 732822a, 8c2ed75, eeeb01a and d043d88. Confirmed Git did not trigger a new deployment. Release 7bb6a14 passed both jobs of CI 51888292994. Follow-up e004669 and 6e50f92 address residual spacing and interrupted history writes. Camera coverage in 9434b26 and 1a54820 includes penalty calls, both benches, shootout and penalty shot attempts, historical end selection and seat follow limits. The integrated local run passed 350 checks. Native screenshots and test coverage are in arena-review.md. The second held-out rerun evaluated 2,000 games and 720 controlled comparisons with no invariant failure. Recovery infers chronology from days and surviving timestamps if exact completion times are missing, and preserves the frozen lineup and recorded usage for a split goalie game.

## December 25, 22:56 Eastern

Pushed 570b1ce, bcec758 and 8ac3dff. Production stayed on 7bb6a14 with Git deployments disabled. Highlights restore the historical score, clock, goalie attempts and live view. The seat binoculars use the shared lean and optical zoom. A camera in reduced-motion mode keeps a fixed point of view through play, resets after a restart and reveals the moving skater. Two-profile native Chrome checks verified a stationary 73.21° view, 56° seat reset, wheel and pinch, the final recap, focus and score restoration. The meter before and after a seat change measured a 1.00 to 1.50 to 1.00 crowd gain with voice returning to its original level.

A first-time installation failed if a voice file was missing and a cold 3D reload could miss both module scripts. The service worker now installs the 37-entry core independently. Settings manages 20 verified broadcast files and 96 separate arena files with per-file retries. Missing optional files leave Classic available. Tested from a fresh profile with HTTP cache disabled, including reconnection without a reload, simulated graphics loss, four corrupt assets and a stopped download. Keyboard focus on download and removal passed after fixing disabled controls. Chrome phone emulation, desktop and 320px at doubled text passed 20 Settings axe scans. Physical device and screen reader verification remain open.

Repeat with Node 24.24.0 and pinned Yarn. Run format:check, lint, workspace @blipit/sports-core build, typecheck, test:coverage and build. Run the pinned CI browser jobs including e2e/highlights.spec.ts, seat-picker.spec.ts, arena-offline.spec.ts and offline-broadcast.spec.ts. Use a fresh browser profile, disable the HTTP cache, let the worker finish installing and disconnect only after Settings confirms the selected files are saved.

## December 25, 23:47 Eastern

Release candidate a3d5d68 integrates twelve-player lineup coverage, three arena lighting choices, a fullscreen team comparison with play-by-play, five coaching plans, targeted replies to alerts and editor, timing and score fixes. All 67 entries in [the matrix](legends-parity.md) have evidence. Read the verification limits separately. The renderer uses stylized players and interpolated 5 Hz simulation frames. The optional voice library is synthetic. No physical screen reader or OS notification delivery claim is made.

- Start a 3D exhibition with seed winter0, choose Night, and keep Director on. Check the goalie and two lineup cards, clock handoff, and Skip intro using Enter. The two starting centers were Jules Yates and Cody Inoue. Muting, pausing, switching to radio and disabling speech mid-open were exercised. On the phone with voice assets and device voices unavailable, caption-only mode followed the same play.
- With the default matchup and seed onair9, the desktop and phone comparisons found identical 2,901-event records, all 40 player lines, shots 36–34 and final 5–3. The four paths were Instant, 3D with automatic replay and a reload, radio with manual replay, and Classic with six skips. See e2e/modes.spec.ts. The slow-renderer run after the timer fix showed all the way to frame 40 of 40, ending the replay in 8.72 seconds. The first Highlights chapter took 8.006–8.019 seconds across Classic, 3D, mobile and desktop after changing manual speed. It no longer inherits the previous replay rate.
- See [camera verification](arena-review.md), [editor and save failures](editor-audit.md), [late game and overlays](late-game-audit.md), [realism results](realism.md), [shared packages](shared-audit.md) and [CI procedures](ci.md). Clean checkout, immutable install, format, lint, workspace build, typecheck, 419 tests in 59 files, coverage and production build passed. Statements 60.74%, branches 90.47%. Pinned browser tests run on hosted CI. Local verification used installed Chrome and its GPU with separate desktop and touch contexts.

## December 26, broadcast and independent audit

[Production 639eef5](deployments.md) preserves the name of a shooter, keeps captions during automatic replay and restores immediate goal captions in silent mode. The hosted browser runs on the previous build identified an ambiguous report heading and a race inspecting an advancing highlight. The heading now uses its exact accessible name. The test pauses the reel using the keyboard before checking the initial focus, score and playback state.

The 390 × 844 public mobile check disabled HTTP caching, waited for both optional downloads, disconnected and reloaded the exhibition route. The worker held 37 core entries, 20 broadcast entries and 97 arena cache entries including metadata. The 3D goalie introductions ran with audio while offline. After Skip intro and Pause, 3D and Classic showed the same 19:59. No browser errors. See [audio](audio.md) for the segment check, [independent sample](realism.md) for the statistical evidence and [sibling notes](sibling-parity.md) for coordination with Legends.

The following simulation change is separate from that release. A rare special-team substitution tie after a long defensive shift now favors the group with less accumulated time beyond 90 seconds. Saved games preserve their previous substitution policy. This affects a coaching decision only. The score and goal credits themselves were correct. The independent measurement script now counts overlapping empty-net and special-teams credits.

Integrated 1ec15e9 (relief) and d023423 (statistical accounting). Format, lint, typecheck, workspace build, coverage and production build passed with 434 tests across 61 files. Native Chrome replay, reload, radio, skip and instant paths at 390 and 1360 retained all 2,901 events and 40 player lines for onair9. The second 2,000-game sweep plus 720 controlled trials passed, with the same nine effects above the two-error margin. See the end of [realism.md](realism.md). These narrowly targeted changes do not require replacing the current production release.

## December 26, 2026, protected delivery

[Bench Boss Hockey](https://github.com/gumlark/blipit-benchboss) is the public source for the hockey project. Open a PR against main and use the preview label for an isolated preview. The initial protected merge built staging from eacaf20. The current public game remains the build corresponding to 639eef5. See [the verification record](deployments.md) and [release instructions](ci.md) before publishing. The sports directory and saved-game migration remain in the [backlog](backlog.md).

See the [live DNS handoff](dns-migration.md) before resuming any DNS work. Keep the apex and www on Legends pending explicit owner approval.

## December 26, 2026, shared Core and game continuity

Published development work on [draft PR 3](https://github.com/gumlark/blipit-benchboss/pull/3). Versions 0.5.0 and 0.5.1 integrated the themed Legends shell, league-first home, team steps and player cards, TV and radio transport, camera and seat menus, update notices, credits and contact. Dynasty adapts hockey content, points, equipment, decisions, rules and rendering. See [interface differences](shared-interface.md). A separate [collection review](collection-parity.md) tracks storage safeguards and follow-up work. The game database is unchanged.

- 91f78cb passed 94 desktop and phone accessibility cases. df18f72 passed both GitHub gameplay jobs. The first accessibility run of that revision found the mobile Swap action and the TV Skip intro name. The local run also hit a warmup clock timeout.
- 224637e and 6582ac3 include those fixes plus focus, full-body reset, Ctrl+wheel and landscape editor behavior. Verified with Yarn 4.19.0 on Node 24, `yarn workspace @blipit/sports-core build`, `yarn typecheck`, `yarn lint`, `yarn test` (544), `yarn format:check`, a production build, then eight desktop and phone container cases for pregame, portrait and setup. Native Chrome comparisons sampled the actual rendered portrait before and after each action. The phone and desktop update test used two production builds and successfully resumed the same game after a service worker change.
- The initial Core 0.6 source check at 9efde05 passed all 14 native browser cases for directory navigation, all 16 topics, credits, contact, reader focus, 200% text, an in-game coaching prompt, frozen clock, query restoration and Save over More. This is preliminary integration evidence. Do not commit temporary package paths. Verify the signed-off archives, repeat the production build, both Playwright projects and review the draft before a preview.

## Shared voice playback

Hockey uses Core Voices for clip playback and bank keys. Walt and Jim remain a [private rehearsal](audio.md#shared-player-and-private-hockey-rehearsal). Jules, Mara and the PA keep their offline banks.

## Player editor

The player editor imports and exports individual Bench Boss player files. An import gets a fresh identity, takes an available number and enters the normal draft and rating checks. The preview now poses the skater separately from the match and fits the stick to the ice. See [editor checks](editor-audit.md).

## Exhibition keyboard focus

Exhibition setup rechecks the focused field after the form, sticky header or viewport resizes. A field that already clears the header and fits inside the visible area stays in place.
