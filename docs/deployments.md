# Production history

The owner approved the [protected release flow](ci.md#branch-and-deployment-policy) on December 26. Older entries describe the manual deployment policy in effect at that time. Verify the live revision, date, URL, visible changes, checks and limitations for every release.

Changed the Git guard in 2cf2583. GitHub reported no Vercel status on the new push. The Vercel CLI still reported f9477d8 as the latest READY revision after the push. Verified project maniator/blipit-ice, gumlark/blipit-dynasty main. CLI project default Node 26, package engines now select 24.x.

## 2026-12-25, check after 65ddbcb

The 19:43 Eastern push passed GitHub CI (51872600105). At 19:46:42 a Git-sourced Vercel production build appeared for 65ddbcb despite git.deploymentEnabled being false. Vercel lists dpl_ECFmBfegJjCwtiN2vBkS2sZXHBXV with the main ref. No deploy command was issued by the lead. The API did not establish whether this came from a dashboard action or the push. No project deploy hooks were configured. Preserve the Git flag and add an ignored-build guard for Git builds. Recheck the deployment list after the next push.

Verified [live site](https://blipit-ice.vercel.app) in Chromium at 1360 × 880 and 390 × 880. Both ran the Gumlark intro, home, exhibition setup, Manager Mode, a 3D sequence and a complete instant game from Classic. Seed winter0 ended 8–5 with 45–24 shots on each device. No page errors appeared. Screenshots retained outside source. Known issues in that revision included overly aggressive goalie pulls, early Three.js downloads, and limited seat selection. These were addressed locally in the next set of commits.

## 2026-12-25, Git guard check

The CLI still listed 65ddbcb as the latest ready deployment after pushes through 69217de and be56704. No additional deployment appeared. GitHub CI succeeded for both.

## 2026-12-25, manual Git deployment blocked

The push through 0f89913 passed both check and browser jobs in run 51877477529. No automatic build appeared. At 20:32 Eastern the owner manually requested a Git build. Vercel blocked dpl_8qTG19veSihpbrPbZ5C5YY1g1B3Y before a build because the public feedback address was unlinked to GitHub. Production still served 65ddbcb. Reinstated the authenticated account for new commits using its private GitHub address. Retained git.deploymentEnabled false. Removed the blanket exit-zero build command to allow owner-requested Git builds. Verify the next push and deployment independently.

## 2026-12-25, Git identity and verification

[Production](https://blipit-ice.vercel.app) served 7efb9ba20e73b04e9a349fdf746b0d8db22fdaad through dpl_Bm18UUcMDHZgWdiJseqxjoGyZpvV. GitHub resolved the owner account. Vercel recorded Git as the source and did not distinguish a dashboard request from a push in the returned metadata. CI run 51878274120 passed, along with desktop and phone intro, Classic, TV, instant final, replay, offline teams and contact checks against the clean build and production. Try the Hockey Dynasty title and TV controls. This build predates the human rig, editor overhaul and league-led home. The subsequent push through 6d16be0 left that production deployment unchanged.

## 2026-12-25, preflight for the arena update

After the b16c7fd and d023a55 pushes, the Ice project still listed 7efb9ba as its latest ready production deployment. The earlier CI job waited for an obsolete separate Radio button. d023a55 uses Watch from in the test. The clean d023a55 checkout passed its immutable install, formatting, lint, typecheck, 280 tests with coverage and production build. Held publication to fix landscape visibility and show the referee dropping the puck. Disk space temporarily interrupted the typecheck. Cleared only the four local source archives created by the verification jobs and reran the command successfully.

## December 25, 2026 · 22:15 Eastern · Arena and home

Released [ba25fcd4b0e9a0637854cc1b843737a3fa9b29c0](https://github.com/gumlark/blipit-dynasty/commit/ba25fcd4b0e9a0637854cc1b843737a3fa9b29c0) from a clean main checkout to [Hockey Dynasty](https://blipit-ice.vercel.app) through the Ice CLI project. Vercel confirmed main and the exact Git SHA on [dpl_3v66scCMymRHEJmiri4h9ibYtv7A](https://vercel.com/maniator/blipit-ice/3v66scCMymRHEJmiri4h9ibYtv7A). No Git deployment was created after the push. The previous release stayed active through verification.

- Try the new home music, the two gameplay covers, league setup and roster cards. In 3D leave Director on through a draw, a freeze and a goal. Change the replay view and return to live. Try a seat or a player's view and open the announcer options during play.
- Immutable install, format, lint, typecheck, 303 tests in 40 files, production build. The clean build passed Chromium on 1360 and 390. The live alias passed Chrome at both sizes including intro, contact, Classic, 3D, replay, live, final, reload and offline teams. Neither run had a script error or horizontal overflow. Local Docker became unresponsive during the live check. A fresh native Chrome profile verified production.
- Touch was emulated. The models remain stylized. A frozen puck, goal depth and replay alignment received additional native GPU review. Avoid editing the same league in two tabs until the next save update. A separate review found overlapping skaters off the puck.

## 2026-12-25, 23:04 Eastern

Released [ea67dfc1b32e96670054da31ae1ccf4e0f0bb82d](https://github.com/gumlark/blipit-dynasty/commit/ea67dfc1b32e96670054da31ae1ccf4e0f0bb82d) from the clean main checkout to [Hockey Dynasty](https://blipit-ice.vercel.app). The CLI target was the existing Ice project. Vercel confirmed this exact Git SHA for [dpl_6A5CPuPcgkLXtd6qZEVA78gLUYMr](https://vercel.com/maniator/blipit-ice/6A5CPuPcgkLXtd6qZEVA78gLUYMr). The previous alias remained on ba25fcd until the manual release. No automatic deployments appeared from intervening pushes.

- Director follows penalty shots and shootouts and shows penalty calls and intermission benches. Try a player or spectator seat, binoculars, instant replay, return to the same position, then step through Highlights. The game includes playoff filters, consistent cross-tab saves, career recovery, skater separation and the latest goalie and puck presentation. Settings now offers Auto, Low, Medium, High and Ultra and separate resumable optional downloads.
- Immutable install, workspace build, format, lint, typecheck, coverage (375 tests in 51 files) and production build passed. Local preview served index-D0dK0_aq.js from the verified checkout. Native Chrome at 1360 and 390 passed locally and on the public alias including intro, home, contact, new exhibition, Classic, 3D, replay, return, instant finish, reload and offline navigation. No page errors or horizontal overflow. Additional GPU checks covered 15 quality changes, a cold offline install, WebGL context recovery and a fullscreen manager choice.
- Physical touch, standalone installation and screen reader review remain open. Players are stylized and rare stick overlaps remain possible. Pinned container checks for c0f5c5c passed both jobs. The new revision's container run was queued at release. The new opening lineup presentation is separate development work.

## 2026-12-25, 23:46 Eastern

Released [c5d9f03](https://github.com/gumlark/blipit-dynasty/commit/c5d9f0316ed47207a147c39cea9fe77d4b0958bc) to [BlipIt Hockey Dynasty](https://blipit-ice.vercel.app). The manual CLI release to the existing Ice project created [dpl_GVqz8Ysx7btEoYZ8oCFn7CRHCrpM](https://vercel.com/maniator/blipit-ice/GVqz8Ysx7btEoYZ8oCFn7CRHCrpM). Production stayed at ea67dfc after the intervening pushes. Vercel confirmed the new Git SHA and alias after the CLI release.

- Try a new 3D exhibition, Night lighting and Director. The opening goes from the arena to the goalies, the two starting units and center ice. More opens Stats and play-by-play without leaving fullscreen. Five plans are available to coaches. Replays now use elapsed playback time even on slow graphics hardware. Highlights return to normal speed. TV scores align with the rendered crossing, and the mesh remains visible against ice.
- The clean release checkout passed immutable install, formatting, workspace build, lint, typecheck, 419 tests in 59 files with coverage, and production build. Native Chrome passed the local and public journeys at 1360 and 390 pixels including the full introduction, home, mail link, Classic, 3D, replay, live return, final, reload and offline navigation. Both public introductions showed the draw handoff after 37.39 seconds. No console errors or horizontal overflow. Production served index-CddromE0.js, the same as the clean checkout.
- Additional public checks used the keyboard at 200% text. All six axe scans of Settings, More and report passed on the two profiles. No failed requests in 142 responses on either. Physical phone, actual screen reader and OS notification checks remain open. Models are stylized. The hosted browser run was queued at release. A later TV recording revealed a truncated and repeated shooter surname on a fast goal. See the broadcast follow-up in implementation-status.md.

## 2026-12-26, 00:02 Eastern

Released [3d1ca2b](https://github.com/gumlark/blipit-dynasty/commit/3d1ca2bc1ce3b8680b7cef8813645fe3503afb3a) to [BlipIt Hockey Dynasty](https://blipit-ice.vercel.app). [dpl_G5psPTRVqi7uLWKosW3No7iKhFnq](https://vercel.com/maniator/blipit-ice/G5psPTRVqi7uLWKosW3No7iKhFnq) was a manual release to the existing Ice production project. Vercel listed c5d9f03 after the push and only changed the alias on manual deployment. The published Git SHA matches the verified checkout.

This fixes a broadcast accessibility problem. Automatic replays used to hide the live speaker's captions during the goal call and analysis. Short shots could also cut off and restart an announcer's name. The name now finishes once, and the captions follow the words actually played. To reproduce, choose the default clubs with seed winter0, 3D, TV, Realistic speed and Captions. Watch the first-period power-play goal at 9:24 and let the automatic replay run.

- Clean release verification passed the immutable install, shared workspace build, formatting, lint, typecheck, production build and 426 tests in 60 files. Statement coverage 61.13%, branch coverage 90.55%. Verified local index-C-58pZNw.js from the release checkout.
- Local preview and public production both passed home, contact, Classic, 3D, playback, final, reload and offline navigation at 1360 and 390. No page errors or horizontal overflow. A separate normal-speed check loaded the same local game checkpoint in a new browser profile, enabled TV captions and fullscreen and played through the goal, replay and next draw. All ten clips matched the visible text in both production profiles. The mobile run measured 390 × 844 CSS pixels. No replay call covered the puck in the sampled frames.
- Voice delivery was verified using the included recordings in Chrome. Device voices, physical touch, OS notifications and native screen readers still depend on device-level checks. The meshes remain stylized. The release contains no changes to rules, stored games or deterministic outcomes.

## December 26, protected delivery

Seeded the protected production branch at the currently deployed 3d1ca2b and switched Vercel branch tracking to production. No new production build was requested. The permanent staging domain follows main. Temporary preview builds require a labeled pull request. The GitHub and Vercel settings apply to gumlark/blipit-dynasty and the existing blipit-ice project.

Vercel accepted dynasty.blipit.net for production and staging.dynasty.blipit.net for main. External DNS was still pending when the mappings were created. The original blipit-ice.vercel.app address remains available. Each hostname has separate browser storage. See [the migration backlog](backlog.md) before changing existing links or redirecting players.
