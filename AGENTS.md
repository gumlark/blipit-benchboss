# Blipit Ice

Hockey, not baseball. Same idea as the legends repo: the game is a pure function, the page is a client.

## Where things go

- A rule about one game belongs in `packages/engine`. It must not import React.
- A roster, a dressed lineup, or a standings row belongs in `packages/league`.
- A spoken line belongs in `packages/broadcast`.
- The page in `src/` fetches `public/data` and plays clips from `public/voices`. It does not invent rates.

## Randomness

Use `draw(seed, key)` from the engine. Do not call `Math.random`. A played NHL game is not simulated. Its tape is the file in `public/data/tapes`.

## A game night

Dress 12 forwards, 6 defensemen, and 2 goalies. The rest of the NHL roster list are scratches. Do not add a player who is not in the snapshot.

## Checks

`yarn test` and `yarn typecheck` must pass. The engine test keeps a league-average club near the 2026–27 goals, shots, and penalties.
