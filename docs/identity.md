# BlipIt Hockey Dynasty

The browser title, TV presentation, app icon and announcers use BlipIt Hockey Dynasty. The repository, existing Vercel project, URLs and on-device save keys remain blipit-ice. This preserves previously saved games and settings.

## Brand code and provenance

The Gumlark family wordmark outlines in scripts/brand/wordmark.svg and curled moustache contour in scripts/brand/helmet.svg come from gumlark/blipit-legends scripts/brand/logo.svg at 1c3832f0ce59842c7b61b225787442f6e1cbc9e8, GPL-3.0-only. Ice adds a new hockey helmet, ventilation, visor, hockey tape and subheading. The icon rendering workflow adapts Legends scripts/brand/generate-icons.mjs. Run yarn brand:icons in the project's Playwright container. The header uses the full lockup. The large title and watermark use the separate wordmark and helmet.

## Camera still

The title image is a clean high-quality render of real in-game play, with the ordinary scene, rig, crowd and skates. No generated person or external photo is used. With the app running in development, open [/scripts/cover.html?tick=1141&eye=20,3,0&target=-2,2.55,-12&fov=22&seed=winter0](http://localhost:5173/scripts/cover.html?tick=1141&eye=20,3,0&target=-2,2.55,-12&fov=22&seed=winter0) at 1220 × 510 with a scale of 1.6. Capture the rendered canvas as a JPEG at quality 95 after the play settles. The refreshed image in 5f8e92b shows the new player kit and real bench staff from 2baafe0. A change to simulation behavior can move the players in later builds. The page's overlay gradients and responsive framing are in src/app.css.

## Broadcast components

The controls visibility and out-of-view hooks in sports-core derive from packages/broadcast/src/components/useIdleControls.ts and useOutOfSight.ts of the same Legends revision. The shared camera director delegates positions and sport-specific shots to the consumer. See shared-audit.md for the other exports.
