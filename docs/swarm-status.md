# Blipit Ice working groups

All code paths relative to Ice. Four simultaneous seats including the integration owner. The work rotates in waves. Only the lead may push and manually release verified milestones. See implementation-status and legends-parity for test evidence.

| Agent | Responsibility | Files | Current task, dependency, result and open work |
|---|---|---|---|
| Lead | integration, shared platform UI, hockey engine, individual intelligence, coaching, league contracts, Classic and storage | root, packages/engine, league types, sports-core UI/playback, src unless assigned | Active. Pinned reference, clean branch, dependency install, contracts and initial matrix in place. Simulation and integration checks pending. |
| parity | Legends parity auditor | docs/legends-parity.md, reference-audit.md | First audit complete, 34 screenshots incl. phone. Active as UI and team editor engineer owning src/Clubs.tsx, clubs.css, editor tests. |
| arena | shared platform 3D, 3D and animation engineer | sports-core/src/stage*, scene3d, public/people, docs/arena.md | Active. Rig, face assets, free and seat controls delivered for review. Visual and performance checks pending. |
| booth | shared audio, broadcast and audio engineer | sports-core/src/sound*, mixer, types, variety, broadcast, scripts/*voices*, public/voices, docs/audio.md | Active. Kitten TTS model located. Recording local MP3 banks. Pack, fallback and playback checks pending. |
| Next wave | UI and team editor engineer, league and management engineer, QA and simulation analyst, independent critic | ownership announced before handover | Waiting for available seats. Integration review required for every handover. |



## Second wave

- parity finished editor initial UI, now active as player intelligence engineer, owning engine/src/brains.ts and its tests. Reduce offside and shift churn. Browser acceptance remains.
- booth delivered audio, 7 Vitest checks and local Chromium smoke. Active as league and management engineer owning league/src/season*, stats, src/Seasons and worker. Integrates with lead storage.
- arena delivered initial scene and portrait. Active fixing camera occlusion in Docker. Lead integration pending.
- Lead verified 14 tests and TS, reviewing deliveries and building application shell, records, Classic and coaching.
