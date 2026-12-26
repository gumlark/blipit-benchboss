# BlipIt Hockey Dynasty

The browser title, TV presentation, app icon and announcers use BlipIt Hockey Dynasty. The repository is gumlark/blipit-dynasty. The existing Vercel project, original URL and on-device save keys retain blipit-ice. This preserves previously saved games and settings.

## Brand code and provenance

The Gumlark family wordmark outlines in scripts/brand/wordmark.svg and curled moustache contour in scripts/brand/helmet.svg come from gumlark/blipit-legends scripts/brand/logo.svg at 1c3832f0ce59842c7b61b225787442f6e1cbc9e8, GPL-3.0-only. Ice adds a new hockey helmet, ventilation, visor, hockey tape and subheading. The icon rendering workflow adapts Legends scripts/brand/generate-icons.mjs. Run yarn brand:icons in the project's Playwright container. The header uses the full lockup. The large title and watermark use the separate wordmark and helmet.

## Camera still

Both homepage images show the same real blocker rebound. Run the development server and capture the canvas at JPEG quality 95 after the arena and crowd finish loading. The current replay is winter0, tick 573, with the synchronized skating update in a34f559, curved goal in e8fcb3f and rebuilt crowd in ab6e71f. Changes to gameplay may move the save to a different tick.

- [Desktop and tablet](http://localhost:5173/scripts/cover.html?tick=573&eye=68,2.45,11&target=83.65,2.65,-4.1&fov=22&seed=winter0) at 1220 × 510 with device scale 1.6 produces public/rush.jpg.
- [Portrait phone](http://localhost:5173/scripts/cover.html?tick=573&eye=70,2.4,10&target=83.8,2.48,1.0&fov=24&seed=winter0) at 490 × 390 with device scale 2 produces public/rush-phone.jpg.

The live wordmark, contrast, saturation and gradients are in src/app.css. The picture source in src/main.tsx selects the lens for each layout. No stock or generated player is composited into either frame.

## Broadcast components

The controls visibility and out-of-view hooks in sports-core derive from packages/broadcast/src/components/useIdleControls.ts and useOutOfSight.ts of the same Legends revision. The shared camera director delegates positions and sport-specific shots to the consumer. See shared-audit.md for the other exports.
