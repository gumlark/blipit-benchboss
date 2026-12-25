# CLAUDE.md

Guidance for Claude Code working in this repository.

## What this is

Blipit Ice is a self-playing hockey game. The league is invented. There is no manager mode. Players and the coach are AI. Do not add NHL clubs, NHL seasons, or real players.

**Stack today:** React 19 · TypeScript · Vite 6 · Vitest · Yarn Berry 4 · Node 22. React Router, the service worker, and Playwright are not in the app yet.

## Commands

```bash
yarn dev          # http://localhost:5173
yarn test         # unit tests
yarn typecheck
yarn build        # production build
```

## Where a change goes

| Kind of change | Where |
| --- | --- |
| One game, rates, the tape | `packages/engine` — no React |
| Invented league, dressed lines, points | `packages/league` |
| Spoken lines | `packages/broadcast` |
| The page | `src/` |
| Theme and shared controls | `packages/design` — ice palette, swap by replacing the CSS variables |

Use `draw(seed, key)`. Do not call `Math.random`.

A dressed club is 12 forwards, 6 defensemen, and 2 goalies.

## Agents

Hockey-tuned skills live in `.agents/skills/`. Routing notes are in `.github/agents/`. `AGENTS.md` is the short version of the rules above.

## 3D meshes

`src/rink/assets/` reuses the Legends Rocketbox body (face, arms, hands, jersey, pants, shoes). The bat, glove, and cap are not worn. The stick, helmet, and puck are hockey. The license is `src/rink/assets/LICENSE-rocketbox.txt`.
