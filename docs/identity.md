# BlipIt Bench Boss Hockey

The browser title, installed app and game use BlipIt Bench Boss Hockey. The helmet icon stays recognizable without text. The old spoken title is retired. The arena welcome remains. The repository is gumlark/blipit-benchboss. The existing Vercel project, original URL and on-device save keys retain blipit-ice. This preserves previously saved games and settings.

## Brand code and provenance

The Gumlark family wordmark outlines in scripts/brand/wordmark.svg and curled moustache contour in scripts/brand/helmet.svg come from gumlark/blipit-legends scripts/brand/logo.svg at 1c3832f0ce59842c7b61b225787442f6e1cbc9e8, GPL-3.0-only. Ice adds a new hockey helmet, ventilation, visor, hockey tape and subheading. The icon rendering workflow adapts Legends scripts/brand/generate-icons.mjs. Run yarn brand:icons in the project's Playwright container. The header uses the full lockup. The large title and watermark use the separate wordmark and helmet.

## Camera still

The game uses seed `cover150` at tick 31. Replay from tick 25 so Xu sets the glove and the shooter follows through. The puck is airborne, just in front of the open web. Use the development server. Capture the canvas at JPEG quality 95 once the crowd and faces have loaded and the title reads Frame 31. Gameplay changes can move the shot to another tick.

- [Desktop and tablet](http://localhost:5173/scripts/cover.html?from=25&tick=31&eye=-93.8,5,-7.85&target=-83.8,2.6,-5.83&fov=36&seed=cover150) at 1220 × 510 with device scale 1.6 produces public/rush.jpg.
- [Portrait phone](http://localhost:5173/scripts/cover.html?from=25&tick=31&eye=-93.8,5,-7.85&target=-83.8,1.48,-3.3&fov=40&seed=cover150) at 490 × 390 with device scale 2 produces public/rush-phone.jpg.

The live wordmark, contrast, saturation and gradients are in src/app.css. The picture source in src/main.tsx selects the lens for each layout. No stock or generated player is composited into either frame.

## Broadcast components

The controls visibility and out-of-view hooks in sports-core derive from packages/broadcast/src/components/useIdleControls.ts and useOutOfSight.ts of the same Legends revision. The shared camera director delegates positions and sport-specific shots to the consumer. See shared-audit.md for the other exports.
