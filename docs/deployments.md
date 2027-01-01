# Production history

## 2027-01-01 · Bench Boss Hockey 0.5.0

[Release PR #27](https://github.com/gumlark/blipit-benchboss/pull/27) shipped [v0.5.0](https://github.com/gumlark/blipit-benchboss/releases/tag/v0.5.0) from [bc134f3](https://github.com/gumlark/blipit-benchboss/commit/bc134f349d30230315111e84830e287e124d4f73). The [release workflow](https://github.com/gumlark/blipit-benchboss/actions/runs/53154292982) published it after all five [main checks](https://github.com/gumlark/blipit-benchboss/actions/runs/53154292884) passed. Both the [game domain](https://benchboss.blipit.net/version.json) and [Vercel alias](https://blipit-ice.vercel.app/version.json) returned the tagged version and full source revision.

[Bench Boss](https://benchboss.blipit.net/) now counts eligible visits. The shared BlipIt prompt lets players opt into masked replay. Choosing No thanks leaves anonymous counts on. Players can reopen the prompt in Settings or stop all reporting. See [usage reports](usage-reports.md) for consent, withdrawal and exclusions.

The desktop and phone suites each passed 83 accessibility and 50 gameplay checks. The [activation PR](https://github.com/gumlark/blipit-benchboss/pull/24) also passed 26 intercepted browser checks on the production build. The live service worker manifest matched the built game and both PostHog bundles. Intercepted checks verify the client without generating analytics traffic. Physical phones and a live screen reader remain unverified.

## 2027-01-01 · Bench Boss Hockey 0.4.0

[Cut release](https://github.com/gumlark/blipit-benchboss/actions/runs/53145940400) opened [PR #22](https://github.com/gumlark/blipit-benchboss/pull/22). The [release workflow](https://github.com/gumlark/blipit-benchboss/actions/runs/53149006777) published [v0.4.0](https://github.com/gumlark/blipit-benchboss/releases/tag/v0.4.0) from [30809ac](https://github.com/gumlark/blipit-benchboss/commit/30809ac24ccbff0faeb496dbf9e28294f55dddd8) after [main CI](https://github.com/gumlark/blipit-benchboss/actions/runs/53149006772) passed. The [game domain](https://benchboss.blipit.net/version.json) and [Vercel alias](https://blipit-ice.vercel.app/version.json) both reported 0.4.0 and the full tagged source revision.

Your locker room groups leagues, teams, saves and career stats. The player editor adds number swaps, individual player transfers and a teammate selector on phones. The 3D preview shows the skater's grip and taped blade and the goalie's blocker and catcher. Analytics stayed off in this release.

On [production](https://benchboss.blipit.net/), isolated Chromium sessions at 1360 × 900 and 390 × 844 showed all four locker room destinations and the six footer links. At each size we traded jersey numbers, moved between skaters, opened the goalie controls and paused a Classic exhibition with seed `winter0` and the scoreboard visible. Neither session raised a page error. These checks used temporary teams and disabled service workers. They did not test an installed app update, a physical phone or a live screen reader.

## 2026-12-26 · Hockey Dynasty 0.2.0

[Release PR 8](https://github.com/gumlark/blipit-dynasty/pull/8) packages [main at 232144e](https://github.com/gumlark/blipit-dynasty/commit/232144edc88162edcdcb10e817b64c14b090c949) for [Hockey Dynasty](https://dynasty.blipit.net/). The [published tag](https://github.com/gumlark/blipit-dynasty/releases/tag/v0.2.0) identifies the tested main merge. The [release review](https://github.com/gumlark/blipit-dynasty/pull/8) tracks CI, the production workflow, final source SHA and live browser checks. Verify the [custom domain](https://dynasty.blipit.net/version.json) and [project alias](https://blipit-ice.vercel.app/version.json) against that tag. The deployment branch contains a generated snapshot with its own commit ID.

This release bundles shared BlipIt navigation, league setup, backups, audio settings and TV controls, 3D and captions for new viewers, and the skater, goalie and puck updates. The Beta label applies to all hockey views. [PR 7](https://github.com/gumlark/blipit-dynasty/pull/7) passed 730 unit tests and the desktop and phone suites. Save any active game before accepting the first update from 0.1.0. The previous updater lacks the new save check. Existing installs keep their identity. Staging requires sign-in. No DNS changes or new hockey physics engine.

## 2026-12-26 · protected main updates

[PR 5](https://github.com/gumlark/blipit-dynasty/pull/5) merged as e99231b with the first-run broadcast defaults. [PR 4](https://github.com/gumlark/blipit-dynasty/pull/4) merged as 03f69c8 with the crease save, skater and face updates. [PR 6](https://github.com/gumlark/blipit-dynasty/pull/6) follows on the same [protected staging](https://staging.dynasty.blipit.net/) workflow. Signed-in staging at 03f69c8 opened 3D with captions, six sound sliders, all four settings tabs, and Escape dismissal on mobile and desktop with zero page errors. Check the PR merge and staging version for the later SHA. Production and DNS remain unchanged.

## 2026-12-26 · protected staging merge

[PR 3](https://github.com/gumlark/blipit-dynasty/pull/3) merged as 7866e6b. Verified [authenticated staging](https://staging.dynasty.blipit.net/) at 7866e6b. The 390 × 844 and 1360 × 910 profiles found Full screen in bounds, four selectable panels, six Sound sliders, Escape dismissal and no page errors. Staging follows main. The [private realism preview](https://blipit-ice-git-preview-pr-4-maniator.vercel.app/) served 3e8e178. Authenticated Chrome loaded the 980 and 1952 px game photos on phone and desktop and changed Face 6 from Amber to Light ivory without runtime errors. Anonymous requests redirected to Vercel SSO. No production promotion.

## 2026-12-26 · signed-in review builds

The [preview for PR 3](https://blipit-ice-git-preview-pr-3-maniator.vercel.app/) follows the preview label. Source 69cb58a was confirmed with authenticated Vercel CLI and all five GitHub CI jobs passed. [Staging](https://staging.dynasty.blipit.net/) still served 4d625d3 from main at that check. Anonymous requests to both game previews and both permanent staging sites redirected to Vercel sign-in. Do not make staging public. Install the permanent staging origin after signing in. Previously cached local copies may open offline even after sign-out. Protect the device and use a separate profile for test saves.

Verified source 60e3132 through the authenticated preview in Chrome at 390 and 1360 pixels. Both opened the league wizard, showed all 16 clubs and produced no runtime errors. This preview has separate storage from permanent staging.

No production promotion, nameserver, domain or existing app routing change.

The public repository preserves the game history from the first hockey commit. Earlier entries use the corresponding public commit IDs. Vercel retains the original private source identifiers for builds created before the move. In particular, public commit 639eef5 has the exact game tree deployed from the former 3d1ca2b. The existing Vercel project and its original game URL are unchanged.

The owner approved the [protected release flow](ci.md#branch-and-deployment-policy) on December 26. Older entries describe the manual deployment policy in effect at that time. Verify the live revision, date, URL, visible changes, checks and limitations for every release.

Changed the Git guard in e63f7d2. GitHub reported no Vercel status on the new push. The Vercel CLI still reported cb9087d as the latest READY revision after the push. Verified project maniator/blipit-ice, gumlark/blipit-dynasty main. CLI project default Node 26, package engines now select 24.x.

## 2026-12-25, check after 80fb449

The 19:43 Eastern push passed GitHub CI (51872600105). At 19:46:42 a Git-sourced Vercel production build appeared for 80fb449 despite git.deploymentEnabled being false. Vercel lists dpl_ECFmBfegJjCwtiN2vBkS2sZXHBXV with the main ref. No deploy command was issued by the lead. The API did not establish whether this came from a dashboard action or the push. No project deploy hooks were configured. Preserve the Git flag and add an ignored-build guard for Git builds. Recheck the deployment list after the next push.

Verified [live site](https://blipit-ice.vercel.app) in Chromium at 1360 × 880 and 390 × 880. Both ran the Gumlark intro, home, exhibition setup, Manager Mode, a 3D sequence and a complete instant game from Classic. Seed winter0 ended 8–5 with 45–24 shots on each device. No page errors appeared. Screenshots retained outside source. Known issues in that revision included overly aggressive goalie pulls, early Three.js downloads, and limited seat selection. These were addressed locally in the next set of commits.

## 2026-12-25, Git guard check

The CLI still listed 80fb449 as the latest ready deployment after pushes through 9083c00 and f57fd2a. No additional deployment appeared. GitHub CI succeeded for both.

## 2026-12-25, manual Git deployment blocked

The push through fdf7227 passed both check and browser jobs in run 51877477529. No automatic build appeared. At 20:32 Eastern the owner manually requested a Git build. Vercel blocked dpl_8qTG19veSihpbrPbZ5C5YY1g1B3Y before a build because the public feedback address was unlinked to GitHub. Production still served 80fb449. Reinstated the authenticated account for new commits using its private GitHub address. Retained git.deploymentEnabled false. Removed the blanket exit-zero build command to allow owner-requested Git builds. Verify the next push and deployment independently.

## 2026-12-25, Git identity and verification

[Production](https://blipit-ice.vercel.app) served 3415fdd08771f15d65802a3bfa3bd1f6f3ad5c61 through dpl_Bm18UUcMDHZgWdiJseqxjoGyZpvV. GitHub resolved the owner account. Vercel recorded Git as the source and did not distinguish a dashboard request from a push in the returned metadata. CI run 51878274120 passed, along with desktop and phone intro, Classic, TV, instant final, replay, offline teams and contact checks against the clean build and production. Try the Hockey Dynasty title and TV controls. This build predates the human rig, editor overhaul and league-led home. The subsequent push through e15399c left that production deployment unchanged.

## 2026-12-25, preflight for the arena update

After the 738871c and 0e9be92 pushes, the Ice project still listed 3415fdd as its latest ready production deployment. The earlier CI job waited for an obsolete separate Radio button. 0e9be92 uses Watch from in the test. The clean 0e9be92 checkout passed its immutable install, formatting, lint, typecheck, 280 tests with coverage and production build. Held publication to fix landscape visibility and show the referee dropping the puck. Disk space temporarily interrupted the typecheck. Cleared only the four local source archives created by the verification jobs and reran the command successfully.

## December 25, 2026 · 22:15 Eastern · Arena and home

Released [7bb6a1480bfbd0e9861eb3d724ea8ebb6211fc15](https://github.com/gumlark/blipit-dynasty/commit/7bb6a1480bfbd0e9861eb3d724ea8ebb6211fc15) from a clean main checkout to [Hockey Dynasty](https://blipit-ice.vercel.app) through the Ice CLI project. Vercel confirmed main and the exact Git SHA on [dpl_3v66scCMymRHEJmiri4h9ibYtv7A](https://vercel.com/maniator/blipit-ice/3v66scCMymRHEJmiri4h9ibYtv7A). No Git deployment was created after the push. The previous release stayed active through verification.

- Try the new home music, the two gameplay covers, league setup and roster cards. In 3D leave Director on through a draw, a freeze and a goal. Change the replay view and return to live. Try a seat or a player's view and open the announcer options during play.
- Immutable install, format, lint, typecheck, 303 tests in 40 files, production build. The clean build passed Chromium on 1360 and 390. The live alias passed Chrome at both sizes including intro, contact, Classic, 3D, replay, live, final, reload and offline teams. Neither run had a script error or horizontal overflow. Local Docker became unresponsive during the live check. A fresh native Chrome profile verified production.
- Touch was emulated. The models remain stylized. A frozen puck, goal depth and replay alignment received additional native GPU review. Avoid editing the same league in two tabs until the next save update. A separate review found overlapping skaters off the puck.

## 2026-12-25, 23:04 Eastern

Released [88757a37bbe3af3179f9610d95ada64e3aae71ad](https://github.com/gumlark/blipit-dynasty/commit/88757a37bbe3af3179f9610d95ada64e3aae71ad) from the clean main checkout to [Hockey Dynasty](https://blipit-ice.vercel.app). The CLI target was the existing Ice project. Vercel confirmed this exact Git SHA for [dpl_6A5CPuPcgkLXtd6qZEVA78gLUYMr](https://vercel.com/maniator/blipit-ice/6A5CPuPcgkLXtd6qZEVA78gLUYMr). The previous alias remained on 7bb6a14 until the manual release. No automatic deployments appeared from intervening pushes.

- Director follows penalty shots and shootouts and shows penalty calls and intermission benches. Try a player or spectator seat, binoculars, instant replay, return to the same position, then step through Highlights. The game includes playoff filters, consistent cross-tab saves, career recovery, skater separation and the latest goalie and puck presentation. Settings now offers Auto, Low, Medium, High and Ultra and separate resumable optional downloads.
- Immutable install, workspace build, format, lint, typecheck, coverage (375 tests in 51 files) and production build passed. Local preview served index-D0dK0_aq.js from the verified checkout. Native Chrome at 1360 and 390 passed locally and on the public alias including intro, home, contact, new exhibition, Classic, 3D, replay, return, instant finish, reload and offline navigation. No page errors or horizontal overflow. Additional GPU checks covered 15 quality changes, a cold offline install, WebGL context recovery and a fullscreen manager choice.
- Physical touch, standalone installation and screen reader review remain open. Players are stylized and rare stick overlaps remain possible. Pinned container checks for 4579f48 passed both jobs. The new revision's container run was queued at release. The new opening lineup presentation is separate development work.

## 2026-12-25, 23:46 Eastern

Released [a3d5d68](https://github.com/gumlark/blipit-dynasty/commit/a3d5d68761d3a225d1b47907f74acc11171a22eb) to [BlipIt Hockey Dynasty](https://blipit-ice.vercel.app). The manual CLI release to the existing Ice project created [dpl_GVqz8Ysx7btEoYZ8oCFn7CRHCrpM](https://vercel.com/maniator/blipit-ice/GVqz8Ysx7btEoYZ8oCFn7CRHCrpM). Production stayed at 88757a3 after the intervening pushes. Vercel confirmed the new Git SHA and alias after the CLI release.

- Try a new 3D exhibition, Night lighting and Director. The opening goes from the arena to the goalies, the two starting units and center ice. More opens Stats and play-by-play without leaving fullscreen. Five plans are available to coaches. Replays now use elapsed playback time even on slow graphics hardware. Highlights return to normal speed. TV scores align with the rendered crossing, and the mesh remains visible against ice.
- The clean release checkout passed immutable install, formatting, workspace build, lint, typecheck, 419 tests in 59 files with coverage, and production build. Native Chrome passed the local and public journeys at 1360 and 390 pixels including the full introduction, home, mail link, Classic, 3D, replay, live return, final, reload and offline navigation. Both public introductions showed the draw handoff after 37.39 seconds. No console errors or horizontal overflow. Production served index-CddromE0.js, the same as the clean checkout.
- Additional public checks used the keyboard at 200% text. All six axe scans of Settings, More and report passed on the two profiles. No failed requests in 142 responses on either. Physical phone, actual screen reader and OS notification checks remain open. Models are stylized. The hosted browser run was queued at release. A later TV recording revealed a truncated and repeated shooter surname on a fast goal. See the broadcast follow-up in implementation-status.md.

## 2026-12-26, 00:02 Eastern

Released [639eef5](https://github.com/gumlark/blipit-dynasty/commit/639eef5baa635bcbfad8ffb735b687494b096983) to [BlipIt Hockey Dynasty](https://blipit-ice.vercel.app). [dpl_G5psPTRVqi7uLWKosW3No7iKhFnq](https://vercel.com/maniator/blipit-ice/G5psPTRVqi7uLWKosW3No7iKhFnq) was a manual release to the existing Ice production project. Vercel listed a3d5d68 after the push and only changed the alias on manual deployment. The published Git SHA matches the verified checkout.

This fixes a broadcast accessibility problem. Automatic replays used to hide the live speaker's captions during the goal call and analysis. Short shots could also cut off and restart an announcer's name. The name now finishes once, and the captions follow the words actually played. To reproduce, choose the default clubs with seed winter0, 3D, TV, Realistic speed and Captions. Watch the first-period power-play goal at 9:24 and let the automatic replay run.

- Clean release verification passed the immutable install, shared workspace build, formatting, lint, typecheck, production build and 426 tests in 60 files. Statement coverage 61.13%, branch coverage 90.55%. Verified local index-C-58pZNw.js from the release checkout.
- Local preview and public production both passed home, contact, Classic, 3D, playback, final, reload and offline navigation at 1360 and 390. No page errors or horizontal overflow. A separate normal-speed check loaded the same local game checkpoint in a new browser profile, enabled TV captions and fullscreen and played through the goal, replay and next draw. All ten clips matched the visible text in both production profiles. The mobile run measured 390 × 844 CSS pixels. No replay call covered the puck in the sampled frames.
- Voice delivery was verified using the included recordings in Chrome. Device voices, physical touch, OS notifications and native screen readers still depend on device-level checks. The meshes remain stylized. The release contains no changes to rules, stored games or deterministic outcomes.

## December 26, protected delivery

Seeded the protected production branch at the currently deployed 639eef5 and switched Vercel branch tracking to production. No new production build was requested. The permanent staging domain follows main. Temporary preview builds require a labeled pull request. The GitHub and Vercel settings apply to gumlark/blipit-dynasty and the existing blipit-ice project.

Vercel accepted dynasty.blipit.net for production and staging.dynasty.blipit.net for main. External DNS was still pending when the mappings were created. The original blipit-ice.vercel.app address remains available. Each hostname has separate browser storage. See [the migration backlog](backlog.md) before changing existing links or redirecting players.

## December 26, 2026, first protected staging build

[PR #1](https://github.com/gumlark/blipit-dynasty/pull/1) passed all seven checks, including gameplay and accessibility on desktop and phone. Its merge eacaf20 triggered the [release decision](https://github.com/gumlark/blipit-dynasty/actions/runs/51993898033). The app version stayed at 0.1.0, so the publish job skipped.

The existing Vercel hockey project now tracks gumlark/blipit-dynasty. Vercel confirmed the full merge SHA, the main branch, a successful deployment and the staging.dynasty.blipit.net alias. The production deployment on [the original hockey URL](https://blipit-ice.vercel.app) remained unchanged. A configured alias alone does not establish public DNS availability.

On [PR #2](https://github.com/gumlark/blipit-dynasty/pull/2), the initial push of 221600d produced no preview ref, Vercel status or deployment. Adding the preview label generated a separate branch and a single link in the GitHub Actions comment. Authenticated requests to the staging and PR branch aliases returned version 0.1.0 with the full source hashes for eacaf20 and 221600d respectively.

The labeled push to 8fc0f3a fast-forwarded the generated preview branch and refreshed the same comment and link. The new stamp matched the full source SHA. Removing the label deleted the generated branch and the marked comment. Historical Vercel deployments remain subject to retention. All five main checks for eacaf20 passed. No game release was made. See the [domain handoff](dns-migration.md) for alias and registrar checks.
