# Blipit Ice

Self-playing, talking hockey. A made-up league, the way Legends is a made-up baseball league.

No NHL clubs, no NHL season, and no real players. Sixteen invented teams play a season that has not started. Every game is simulated from that club’s rates. The same seed always makes the same game.

A club lists a full roster. On game night the dressed list is 12 forwards, 6 defensemen, and 2 goalies. Everyone else is a scratch.

The repo stays private until the game looks like it belongs next to Legends.

## Packages

| Package | Job |
|---|---|
| `@blipit/engine` | One game. Rates in, a tape out. No screen. |
| `@blipit/league` | The invented league, rosters, the dressed lineup, standings. |
| `@blipit/broadcast` | The sentence Leo reads, and the clip ids. |

The page is a Vite app in `src/`. It does not own the rules.

## Scripts

```bash
yarn install
yarn test
yarn typecheck
yarn dev
```

Deploys go to Vercel (`vercel.json`). There is no GitHub Pages workflow.
