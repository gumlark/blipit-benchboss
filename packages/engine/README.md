# @blipit/engine

One hockey game, with no screen and no database.

Played NHL games are not simulated. Their play-by-play is stored as `TapeEvent`s.
Games that have not been played are projected from each club's real per-game rates
(goals, shots, penalties, special teams) and the league's home edge. The same seed
always produces the same tape. Nothing in here calls `Math.random`.

A dressed game uses 12 forwards, 6 defensemen and 2 goalies. That choice lives in
`@blipit/league`, which hands the engine the 20 players who are actually on the ice.
