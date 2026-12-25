# Hockey

The league is invented. Judge it against how hockey is played, not against a real NHL schedule or real clubs. A difference that is written down here is not a bug.

## Points

- A regulation win is 2 points. A regulation loss is 0.
- An overtime or shootout win is 2. The loser gets 1. That is not a baseball loss.
- A shootout win adds one goal on the scoreboard only. It is not added to the team's goal column.

## Impossible states: always Blocking

- More than six skaters a side, unless a delayed penalty or a pulled goalie is on the board and the log says so.
- A negative score, a period longer than its clock, or a clock that runs up.
- A goal, penalty, or faceoff credited to a scratch or to a player on the other club.
- Two goalies on the ice for one club at once, unless the change is mid-whistle and the log says so.
- Regulation ending tied, with no overtime and no shootout.
- The scoreboard, the play-by-play, and the picture telling different stories.
- Standings points that are not `2 * wins + overtime losses`.

## Does it read like a hockey game?

Read the log from the opening faceoff to the horn. Would a beat writer believe it?

- Goals come from shots. A team with far more shots is usually, not always, the one that scores.
- Penalties take a skater off. A power-play goal is marked as one.
- Pulling the goalie happens late, when the club is behind, not in the first period.
- Lines roll. The same three forwards do not play the whole night unless the roster is that short.
- Overtime is 3-on-3 until a goal or the end of the extra period. A shootout is one shooter at a time.

## Numbers

One game proves little about goals or save percentage. From ordinary hockey, a team scores about 3 goals, takes the high 20s in shots, and draws a few penalties. Report a gap of half again or more, and confirm it over more games.

```bash
yarn workspace @blipit/engine test
yarn workspace @blipit/league test
```

## Same seed, same game

Play one seed with the same clubs. If the logs differ, the change altered the game. That is Blocking unless the pull request says it means to. Draws are purpose-keyed: `draw(seed, key)`.
