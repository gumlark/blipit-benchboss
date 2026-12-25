# Blipit Ice

Hockey, not baseball. Same idea as Legends: the game is a pure function, the page is a client.

The league is invented. Do not add NHL clubs, NHL seasons, or real players.

## Where things go

- A rule about one game belongs in `packages/engine`. It must not import React.
- A roster, a dressed lineup, a standings row, or the made-up league belongs in `packages/league`.
- A spoken line belongs in `packages/broadcast`.
- The page in `src/` calls `makeLeague()`. It does not fetch a real league.

## Randomness

Use `draw(seed, key)` from the engine. Do not call `Math.random`. `makeLeague` has its own keyed draw so the league package does not depend on the engine at runtime.

## A game night

Dress 12 forwards, 6 defensemen, and 2 goalies. The rest of that club’s list are scratches. Do not invent a player who is not in `makeLeague`.

## Checks

`yarn test` and `yarn typecheck` must pass.

Skills for agents are in `.agents/skills/`. `CLAUDE.md` is the longer map of the repo.
