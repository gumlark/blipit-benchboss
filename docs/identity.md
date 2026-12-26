# BlipIt Hockey Dynasty

The browser title, TV presentation, app icon and announcers use BlipIt Hockey Dynasty. The repository is gumlark/blipit-dynasty. The existing Vercel project, original URL and on-device save keys retain blipit-ice. This preserves previously saved games and settings.

## Brand code and provenance

The Gumlark family wordmark outlines in scripts/brand/wordmark.svg and curled moustache contour in scripts/brand/helmet.svg come from gumlark/blipit-legends scripts/brand/logo.svg at 1c3832f0ce59842c7b61b225787442f6e1cbc9e8, GPL-3.0-only. Ice adds a new hockey helmet, ventilation, visor, hockey tape and subheading. The icon rendering workflow adapts Legends scripts/brand/generate-icons.mjs. Run yarn brand:icons in the project's Playwright container. The header uses the full lockup. The large title and watermark use the separate wordmark and helmet.

## Camera still

The Summit and Bolts game uses seed `Game` (case sensitive). The photograph is tick 2208, one step before the blocker-side rebound. It shows a puck in flight in front of the goalie and the studio signs painted by Core. Use the development server. Capture the canvas at JPEG quality 95 once the crowd and faces have loaded and the title reads Frame 2208. Gameplay changes can move the shot to another tick.

- [Desktop and tablet](http://localhost:5173/scripts/cover.html?tick=2208&eye=76.3,5.55,11.9&target=79.5,1.55,-3.6&fov=30.5&seed=Game) at 1220 × 510 with device scale 1.6 produces public/rush.jpg.
- [Portrait phone](http://localhost:5173/scripts/cover.html?tick=2208&eye=77.8,5.7,11&target=83.55,.95,-1&fov=35.5&seed=Game) at 490 × 390 with device scale 2 produces public/rush-phone.jpg.

The live wordmark, contrast, saturation and gradients are in src/app.css. The picture source in src/main.tsx selects the lens for each layout. No stock or generated player is composited into either frame.

## Broadcast components

The controls visibility and out-of-view hooks in sports-core derive from packages/broadcast/src/components/useIdleControls.ts and useOutOfSight.ts of the same Legends revision. The shared camera director delegates positions and sport-specific shots to the consumer. See shared-audit.md for the other exports.
