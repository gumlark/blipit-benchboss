# @blipit/scene3d

Load the React components on demand. Only the list of camera names is safe to import eagerly. The parent owns the clock and replay buffer and can supply any captured Frame. Neither rendering nor changing perspective sends a simulation command.

```tsx
import { cameraChoices } from "@blipit/scene3d/cameras";
const Arena = React.lazy(() => import("@blipit/scene3d").then((m) => ({ default: m.Arena })));
const choices = cameraChoices(teams);
<Arena
  frame={snapshot}
  teams={teams}
  camera={choices[0]}
  reduced={false}
  quality="Auto"
  onError={fallback}
/>;
```

Portrait takes team, player, away, zoom, an optional turn in radians and onError. Both views use the containing block or the default aspect ratio. A drawn fallback and Classic link belong to the caller. See [the arena guide](../../docs/arena.md) for controls, assets and checks.
