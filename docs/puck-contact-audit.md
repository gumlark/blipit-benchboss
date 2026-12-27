# Puck contact audit

Tested the engine at `3e8e178` with Node 26.15.1 and the installed `tsx`. The probes below isolate [play](../packages/engine/src/play.ts) or [saveResponse](../packages/engine/src/goalie.ts) without running a browser or modifying the game. They expose specific failure modes. They do not measure incident rates in complete matches. This document has no UI or accessibility impact.

## What needs to change first

1. Resolve the earliest surface contact, whistle or goal crossing on the path. Carry the remaining time into the next segment unless play stops. At present `flight` advances to the end of a substep, bounces off the ice, then rewinds to the goal line. `atNet` tests iron and whether the flight counts as a shot before checking a goalie who may be several feet in front.
2. Separate physical entry, goal legality and scoring credit. A legal puck can enter on a pass, rebound or own goal. Preserve relevant touches independently from possession, even when the defending team recovers the puck.
3. Preserve the blade release position and time, introduce continuous launch speeds and constrain passive rebounds by the relative motion of the puck and the equipment.

## Measured cases

Coordinates are in feet and velocities in feet per second. The game advances 0.2 s per tick. Expected values below retain the existing gravity and end-of-tick horizontal damping so individual errors can be isolated.

### Ice and boards

- **Rest.** A motionless puck at the origin stays at `z=0` but gains `vz=+1.472`. With `vx=9` the result is the same. With `vx=9.00001` it drops to `+0.56672`. The number of substeps doubles at the threshold. Floor contact must support a resting puck without adding upward energy.
- **Side wall.** From `y=42, vy=8` the puck stops at `y=42.37` for that tick with `vy=-6.06144`. It hits after 0.04625 s. With the existing 0.77 normal restitution the remaining 0.15375 s should take it back to `y=41.4229` before horizontal damping.
- **Rear net.** From `x=95, y=0, vx=-8` the puck jumps sideways to `(93.4, 3.3)` with zero lateral velocity. Sweep the back and side mesh instead of setting `y` to an arbitrary side of the cage.

### Goal mouth and goalie

- **Time lost on a miss.** From `y=8, vx=90`, changing initial `x` from 80.1249 to 80.1251 moves the final `x` from 96.325 to 98.125. A 0.0002 ft difference causes a 1.8 ft jump. No collision occurs. Both runs should travel 18 ft, ending at 98.1249 and 98.1251.
- **Bounce after the goal.** From `x=89, z=0.1, vx=8, vz=-1`, the current scoring plane at 89.125 is reached after 0.015625 s. At that instant `z=0.1-t-16t²=0.08046875` and `vz=-1.5`. The floor is reached at about 0.05376 s. The scored frame instead records `z=0, vz=+7.602`, using the later bounce in the rewind.
- **What counts as a goal.** The same empty-net entry scores for a shot and dump. A pass, loose puck or defender's own shot reverses at `vx=-4.56576`. A rebound reverses at `-4.64`. The `-0.58` reflection in `atNet` has no physical surface. The handling of a rebound also skips end-of-tick damping.
- **Goalie before iron.** With goalie 38 at `(85, 2.88)`, the shot from `x=75.125, z=1, vx=90, vz=2` at `y=2.8799` records a save at `x=84.55`. At `y=2.8801` it skips that save, hits iron and is collected at `x=87.937`. At `y=3.2001` it passes the keeper without testing contact and reaches `x=92.725`. Test the moving equipment first even for a potential miss. Decide separately whether a stop counts as a statistical save.
- **Passive rebound.** With seed `pad0`, a stationary goalie and identical pad contact, incoming `vx=5` and `100` both yield `(-25.870275, 10.955435, 4.374504)`, speed 28.433. A stationary passive pad cannot impart that energy to the slower puck. For an active kick, model the moving pad and record the impulse.
- **Visual line agreement.** [The rink](../packages/scene3d/src/rink.ts) paints the line from 88.89 to 89.11. A flat 0.125 ft radius puck centered at 89.125 still overlaps that paint by 0.11 ft. Establish one authoritative back edge for rule checks and rendering. Test the trailing point of the oriented puck against it on both ends.

### Release, ice friction and spin

For shooter 0, seed `shot31`, `y=0`, moving the player from `x=59.1249` to `59.1251` reduces horizontal release speed from 104.520 to 78.805. At the second location the result is identical for skater `vx=-15, 0, +15`. The speed bonus switches off at 30 ft from the player's center. The blade release point itself moves smoothly. Blend the distance effect or explicitly model a different windup, preserve [release-origin checks](../packages/engine/src/releaseOrigin.test.ts) and integrate with the same damping used for shot aiming.

The probes at `x=80, y=8, vx=45` end at `vx=44.28` from either `z=0` or `z=5`. Horizontal speed is multiplied by 0.984 per completed tick in air and on ice. Gravity is 32 ft/s². The vertical bounce factor is 0.23, normal wall restitution 0.77 and the iron scales `vx` by −0.66 with a lateral kick on posts. [Engine state](../packages/engine/src/types.ts) contains no puck mass, inertia, orientation or angular velocity. There is no wind or separate aerodynamic model. [Visible spin](../packages/scene3d/src/puckModel.ts) is inferred from position and tick. Keep indoor wind zero by default. Separate sliding resistance, air resistance and contact response. Include angular state in saves and replays if it affects contacts.

## Rules and attribution

- [NHL 2025–26 Rules 78.2–78.4](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=130) support a legal stick pass entering from the front, entirely across the line and under the crossbar. A defending player's own shot credits the last attacking player to touch the puck with no assists. Other defending touches may preserve assist eligibility subject to intervening play or control. [The current scorer](../packages/engine/src/rules.ts) derives the team from the scorer and helpers from `g.touches`. Since `gain` clears this list on a turnover, retain the last eligible touch per side and distinguish controlled play from deflection. Never pass the own-goal defender as the scorer.
- [Rule 78.5](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=131) still excludes interference, illegal kicks, high sticks and other disallowed goals. Under 78.5(xi), during a delayed penalty the offending team can benefit from the non-offending side shooting into its own net. An offender's deflection or physical action causing the entry disqualifies it.
- [Rule 83.4](https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf#page=139) disallows the original shot creating delayed offside even if the attackers clear before it enters. A defending side independently putting it in its own net is the exception. In the final probe player 1 clears after the first tick. The offside flag changes from 0 to −1 and the original untouched shot scores on tick four. Track the original entry separately from the current obligation to clear.

Use these fixtures when comparing [Rapier shape sweeps](physics-evaluation.md) with the engine. Mirror the cases, vary the initial substep phase, check the order and time of contacts, then save and resume before impact and compare the resulting trace. A sensor must never apply an impulse. Record one ruling and one scoring event per legal entry.

## Reproduce

Run from the checkout root in PowerShell with installed project dependencies. Each `run` prints position, velocity and owner, then score, shots, save contact X and flight. The pad and release checks call the relevant functions directly. The final probe advances four ticks with controlled player positions.

```powershell
$env:TSX_DISABLE_CACHE="1"
$env:NODE_DISABLE_COMPILE_CACHE="1"
@'
import { makeLeague } from "@blipit/league"
import { start, step } from "./packages/engine/src/index.ts"
import { play } from "./packages/engine/src/play.ts"
import { saveResponse } from "./packages/engine/src/goalie.ts"

const [away, home] = makeLeague()
function setup(p, flight = "loose", seed = "probe", last = 0) {
  const g = start(away, home, seed)
  while (g.phase === "faceoff") step(g)
  g.active = [[], []]
  g.puck = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, ...p }
  g.loose = 0
  g.flight = flight
  g.icing = g.offside = -1
  g.last = last
  g.shotBy = flight === "shot" ? last : -1
  return g
}

function run(g) {
  play(g)
  const { x, y, z, vx, vy, vz, owner } = g.puck
  console.log([x, y, z, vx, vy, vz, owner].map(v => +v.toFixed(6)),
    g.score, g.shots, g.saveContact?.x, g.flight)
}

for (const p of [
  {}, { vx: 9 }, { vx: 9.00001 }, { y: 42, vy: 8 }, { x: 95, vx: -8 },
  { x: 80.1249, y: 8, vx: 90 }, { x: 80.1251, y: 8, vx: 90 },
  { x: 80, y: 8, vx: 45 }, { x: 80, y: 8, vx: 45, z: 5 }
]) run(setup(p))

const line = { x: 89, z: 0.1, vx: 8, vz: -1 }
for (const f of ["shot", "dump", "pass", "loose", "rebound"]) run(setup(line, f))
run(setup(line, "shot", "probe", 20))

for (const y of [2.8799, 2.8801, 3.2001]) {
  const g = setup({ x: 75.125, y, z: 1, vx: 90, vz: 2 }, "shot")
  g.active = [[], [38]]
  Object.assign(g.players[38], { x: 85, y: 2.88 })
  g.releasePoint = { x: 75.125, y }
  g.shotQuality = 0.01
  run(g)
}

for (const vx of [5, 100]) {
  const g = setup({ x: 84.55, y: 1.1, z: 0.05, vx }, "shot", "pad0")
  g.active = [[], [38]]
  const b = Object.assign(g.players[38], { x: 85, y: 0, vx: 0, vy: 0 })
  console.log(saveResponse(g, b, false), b.trace, g.puck)
}

for (const [x, vx] of [[59.1249, 0], [59.1251, 0], [59.1251, -15], [59.1251, 15]]) {
  const g = setup({ owner: 0 }, "", "shot31")
  g.active = [[0], []]
  g.held = 8
  Object.assign(g.players[0], { x, y: 0, vx, vy: 0 })
  play(g)
  console.log(g.flight, g.releasePoint, Math.hypot(g.puck.vx, g.puck.vy))
}

const g = setup({ x: 24, vx: 90, vz: 12 }, "shot")
g.active = [[1], []]
Object.assign(g.players[1], { x: 26.5, y: 12 })
for (let i = 0; i < 4; i++) {
  if (i === 1) g.players[1].x = 23
  run(g)
  console.log("offside", g.offside)
  g.tick++
}
'@ | node --import tsx --input-type=module -
```
