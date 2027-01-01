# BlipIt Bench Boss Hockey developer guide

Start with AGENTS.md and README.md. The public game name is BlipIt Bench Boss Hockey. Keep the repository, app ID, on-device keys and Vercel project stable. This is a fictional, self-playing and coachable game.

Use Node 24, the pinned Yarn release, React 19, Vite, TypeScript and Vitest. Follow docs/ci.md for Docker Playwright tests. Run the production build before testing the PWA. Changes to the game clock, rules or decisions should include seeded tests. Keep presentation, browser time and sound outside the engine. Use draw(seed, key) for repeatable decisions.

Keep portable UI, sound and camera lifecycle code in packages/sports-core. Put hockey equipment and pose calculations in packages/scene3d. Keep the asset notices under public/people and preserve the origins described in docs/shared-audit.md. Read docs/audio.md before changing spoken lines or generating the voice pack.

Record finished work and gaps in docs/implementation-status.md and docs/legends-parity.md. Only the lead integrates changes and releases the verified Ice revision. Follow AGENTS.md for the full workflow.

Read [project context](docs/project-context.md) for the BMAD and GDS roles, playtest evidence and operational checks. Use the local checklist when a role cannot run in the current host.
