# Legends reference run

The reference is a disposable copy of master `1c3832f0ce59842c7b61b225787442f6e1cbc9e8`, run locally with Node 24.24.0, the checked-in Yarn release, and Playwright Chromium in `mcr.microsoft.com/playwright:v1.58.2-noble`. The Legends checkout remained read-only. The audit inspected its route table, project context, broadcast architecture, style guide, help, source, package exports and test cases. The [matrix](legends-parity.md) records behaviors and where to check them in Ice.

## Observed in Chromium

The two reference scripts in the working directory above Ice, `ref.cjs` and `refdeep.cjs`, ran inside /reference against localhost port 5241. They captured 34 screenshots in `ref-check/refs` outside Ice to keep the source repository free of unrelated imagery. The viewports were 1330×880 and 390×880 CSS pixels. They emulate window sizes. Neither substitutes for a physical phone.

- Home has a skippable first launch, League Mode above exhibition options, team management, load, help, contact and version. Two local demo clubs appear immediately. The empty saves page states that import and export are unavailable. Stats before the first final offers a game and a team editor.
- New team begins on Name with optional city, required name and short code. Back and progress controls persist. Look includes Colors, Jersey and Mascot. Desktop places the 3D uniforms next to the form. The phone puts them above. Empty roster save shows linked errors. Filling gives a 26-person roster, undo, appearance regeneration, a roster switcher on mobile and a full player view. The focused player has Info, Face, Body, Gear, Ratings and neighboring players. Unknown club edits offer a way out.
- Exhibition preselects two different teams, watch, an adjustable seed and lighting. Choosing the same club twice shows an immediate error. Classic auto-starts at Normal and abbreviates teams on mobile. Decision tuning exposes per-question switches and thresholds, opponent aggressiveness and reset. On a phone this is a lower sheet.
- League setup begins with 8 teams, 14 games per team and a two-team final. The next page offered Mixed with 1–7 required and zero selected, themes, parity slider, seed and re-roll.

## Source-only evidence

Opening Broadcast settings after switching to Radio timed out in both reference windows. Camera, booth and download behavior in the matrix come from `packages/broadcast/src/components/settings.ts`, the 3D help, and the broadcast specs. The defaults are television, Realistic speed, automatic camera and quality, replays and shortcuts on, captions off. Commentary, crowd, effects, music and PA start at 100%, 70%, 80%, 60%, 60% with per-channel mute. The reference stores announcer selection per viewing mode. Full playoffs, storage migration and exceptional browser/device behavior were read in Legends help and tests. They still require independent Ice testing.
