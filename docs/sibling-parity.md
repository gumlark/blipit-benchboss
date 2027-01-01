# Legends and Bench Boss Hockey

Each game owns its code and its own copy of these notes. Compare the current sibling revision before changing a shared flow. Update the source revision, paths, observable behavior and verification when it ships. The owner plans a separate review for a private GitHub npm package. This project does not publish packages to a registry.

## Reference points

- [Legends master at 00d250f2](https://github.com/gumlark/blipit-legends/tree/00d250f25aeab8eeb336a0cc2c6f962565f20f8f) and [broadcast home PR 584 at 2497ab30](https://github.com/gumlark/blipit-legends/tree/2497ab30eb76987a46b35262494c8f67c3f7d75a). The PR is a moving target. Confirm its latest revision before signing off.
- [Ice at 15a9680](https://github.com/gumlark/blipit-dynasty/tree/15a9680) includes the league-first home, compact divisions and required accessibility reviews. See [full parity matrix](legends-parity.md) and [shared code audit](shared-audit.md).
- The Legends agent confirmed on December 25 that 16 teams and Next fit at 390 × 844 in Legends, with 53 responsive and navigation checks and accessibility passes on phone and desktop. Both games are tracking differences. Keep private thread IDs and personal details out of this repository.

| Area         | Shared behavior and code ownership                                                                                                                                          | Implementation and evidence                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Header       | Shared sports-core controls measure room, move items to More, preserve accessible names and support Escape. Each game supplies its own crest, palette, routes and icons.    | Ice header and navigation in packages/sports-core/src/controls.tsx. Test active league games, long names and 320px phone menu.             |
| Home         | Use real gameplay under the wordmark. Start a league, continue one, or list several. Keep exhibitions accessible. Show paused games with scores and resume the right game.  | Ice a3c71c8, src/homeLeagues.ts, e2e/home-leagues.spec.ts. Six local desktop and phone journeys passed.                                    |
| Footer       | Studio link, running version, available update, credits, contact, how to play, report link. Use each game's issue URL and offline fallback.                                 | Ice src/Footer.tsx adapts the Legends HomeScreen at 2497ab30. Verify links, narrow layout and update state.                                |
| Player cards | Reuse cream stock, club rule, badge, identity block, selectable season rows, career totals, extra mobile stats and earned facts. Sports supply position and stat semantics. | Legends features/careerStats/components/CareerCard and SeasonPlayerPage. Ice sports-core CareerCard and src/cardHistory.ts in integration. |
| League setup | Preserve predictable step history and swaps with no dragging requirement. Sport-specific conference and playoff rules.                                                      | Ice acba0af. Sixteen clubs and Next in view at 390 × 844 and 1360 × 900. Keyboard, reflow and validation checks in e2e/divisions.spec.ts.  |
| Broadcast    | Preserve automatic coverage, seats, player views, replay and alternatives to audio and WebGL. The game supplies its own direction and event semantics.                      | Ice TV overlay, shared stage, playback and voice scheduling. Camera keyboard checks on desktop and phone.                                  |
| Review       | Require keyboard, zoom, focus, motion, state names and visual contrast review alongside axe.                                                                                | Ice 6d313da, AGENTS.md, PR template and CI. Six desktop and phone journeys and two camera journeys passed on the first integrated pass.    |

## December 25 review

- 738871c brought Legends-style compact navigation, cards, footer and in-picture controls to Ice. A later PR 584 head, e1aa818a, was observed while the Legends agent reviewed the release. Keep workflows independent and recheck its release before changing shell geometry.
- The desktop and phone test suite covered division setup, card navigation, footer links, header overflow and keyboard restoration. Checked 320, 390, 768 and 1360 CSS pixels for the home. Ice uses a dedicated phone lens to keep the attacking skater, net and goalie together.
- More, Settings, Manager and Simulation sit in the broadcast area. Choose a seat and Whose eyes preserve the current game. Opening the menu holds a pending coaching decision. The replay camera has its own state so a replay change cannot replace the live view. Announcer preferences follow the viewing source.

Compared the post-intro Ice release with the Legends captures at 390 and 1360 CSS pixels. The phone and desktop header and hero align within two pixels. On December 25 the lead sent the live 7bb6a14 revision to the Legends session, including the per-channel volume, failed-save and concurrent-tab checks. Each game retains its own sport, palette, CTA copy, views and gameplay cover.

## December 26 handoff

The Ice lead relayed the fullscreen team report, responsive score clearance, post-save focus timing, replay captions and recorded-fragment handoff notes to the Legends update session. See [editor](editor-audit.md), [broadcast layout](late-game-audit.md) and [sound](audio.md). The handoff refers to Ice main 639eef5. The Legends checkout remains read-only, and receipt of a handoff does not establish that Legends has adopted a change.
