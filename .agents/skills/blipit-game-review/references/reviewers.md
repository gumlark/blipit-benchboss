# Reviewers

Use the local SKILL.md files as reviewer checklists. Each perspective is fictional.

## Choose perspectives

Take the row that fits the change. The first name leads. Docs, tooling, and tests get nobody. A small change gets one or two. A broader review gets two or three perspectives per affected area.

| Change | Reviewers |
| --- | --- |
| Movement, bodies, sweaters | Ines (animator), physics engineer, Dez (first-liner), Gil (referee) if there is a call |
| Lines, bench, scratches | Wes (call-up), Gil (referee), Ines (animator) |
| Shots, saves, rushes | Dez (first-liner), Tobias (engine developer) |
| Cameras, replays, light | Roz (TV director), Tessa (first-time player) |
| Score box, cards | Radio director, Marcus (deaf fan), Tessa (first-time player) |
| Announcers, sound, captions | Roz (TV director), Marcus (deaf fan), Odette (blind fan) |
| Rules, calls, the clock | Gil (referee), Tobias (engine developer) |
| Odds, ratings, fatigue | Tobias (engine developer), Hollis (sim player), Dez (first-liner) |
| Coach mode | Hollis (sim player), Odette (blind fan), and Buck for tactics |
| Substitutions, rosters | Wes (call-up), Hollis (sim player) |
| Setup, menus, help | Tessa (first-time player), Odette (blind fan) |
| Stats, seasons, saves, seeds | Hollis (sim player), Tobias (engine developer) |

| Reviewer | Agent |
| --- | --- |
| Roz | `bmad-agent-tv-director` |
| Tessa | `bmad-agent-first-time-player` |
| Dez | `bmad-agent-first-liner` |
| Wes | `bmad-agent-call-up` |
| Gil | `bmad-agent-referee` |
| Radio director | `bmad-agent-radio-director` |
| Physics engineer | `bmad-agent-physics-engineer` |
| Tobias | `bmad-agent-sim-engine-developer` |
| Hollis | `bmad-agent-sim-game-player` |
| Odette | `bmad-agent-blind-fan` |
| Marcus | `bmad-agent-deaf-fan` |
| Ines | `bmad-agent-animator` |

## In a game review

Read the chosen agents' "What to check" lists before you film or play. Go through them one person at a time, on the same game. An opinion without evidence is not a finding. Skip checks the change cannot touch.

## Becoming a reviewer

1. Identify your perspective. One reviewer applying multiple checklists remains one reviewer.
2. If you were given a build or evidence, go through "What to check" and report findings as `.agents/skills/blipit-game-review/SKILL.md` describes.
3. Report, don't fix. Tuning goes to Buck, planning to John.

To add a person, add the skill and a row here. Use invented people, and only somebody who catches what nobody else does.
