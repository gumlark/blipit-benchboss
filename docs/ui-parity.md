# Hockey UI parity · January 1, 2027

Compare Dynasty 187e4b3 with [Legends ad8a5d5](https://github.com/gumlark/blipit-legends/tree/ad8a5d5/src/features/gameplay/components) and Core 2972f6f. The presentation pass is separate from the simulation hold and the proposed rename in #9. Keep the existing brand, fictional clubs, controls, routes and local preferences. No new modes or changes to saved games.

| Priority and screen | Desktop and phone comparison | Acceptance |
| --- | --- | --- |
| 1. Shell and navigation | Both use NavigationHeader. Legends measures the entire sticky bar even when safe area padding changes. Hockey has local label and Beta constraints. | Share header measurement. Keep the skip link, route state, reachable menu and visible keyboard focus at every width. |
| 1. Home | Legends HomeScreen places play above progress, then a single divided Clubhouse list. Hockey has four shortcut tiles and a beta note. | Keep hockey art, game scores and league order. Use one labeled destination list with four columns on wide screens and stacked rows on phones. Keep the footer at the bottom on short pages. |
| 2. Menu, settings and dialogs | Legends groups controls inside the shared panel. Hockey has a mixer, backups and native dialog content. | Align spacing and type, keep controls touch sized, allow long labels to wrap, check Escape and return focus. |
| 2. Exhibition and leagues | Both use Core page elements. Hockey has lineups, goalies, divisions and longer club names. | Align page gutters, headings and action spacing. Keep side selection, wizard order and horizontal table scrolling. |
| 3. Broadcast | Legends prioritizes the picture in short landscape. Hockey wraps the rink, score, controls and coaching together. | Keep the scoreboard, captions and transport reachable, reduce wasted margins and protect focus. Do not reorder pending decisions or change playback. |

Use released components where possible. Test additions against packed Core without committing local paths. Compare desktop and phone, check 320 px and doubled text, keyboard, reduced motion, accessibility and seeded game regressions. Record gaps and evidence in the draft. No deployment.
