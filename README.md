# Blipit Ice

Self playing, talking hockey.

Played games in the 2026–27 NHL season are the league’s own play-by-play, frozen on 24 Dec 2026.
Games that have not been played yet are projected from each club’s real goals, shots, penalties, and the league’s home edge.
The same seed always makes the same game.

A club’s full roster is on the page. On game night the dressed list is 12 forwards, 6 defensemen, and 2 goalies. Everyone else is a scratch. No player is invented.

Leo calls the play from recorded clips. Sal joins on the goals.

## Packages

| Package | Job |
|---|---|
| `@blipit/engine` | One game. Rates in, a tape out. No screen. |
| `@blipit/league` | Rosters, the dressed lineup, standings. |
| `@blipit/broadcast` | The sentence Leo reads, and the clip ids. |

The page is a Vite app in `src/`. It does not own the rules.

## Scripts

```bash
yarn install
yarn test
yarn typecheck
yarn dev
```

`python3 scripts/refresh_nhl.py` rebuilds `public/data` from the NHL web API and the MoneyPuck team summary. The committed snapshot is the one the tests and the page use.

## Data

- Standings, schedule, rosters, and play-by-play: `api-web.nhle.com`
- Per-game rates: MoneyPuck 2026 regular-season team summary

A shootout win is two points and one goal on the scoreboard, and that extra goal is not added to the goal column. That matches the NHL.

## License

GPL-3.0-only. See [LICENSE](LICENSE).
