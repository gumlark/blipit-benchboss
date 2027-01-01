# BlipIt Bench Boss Hockey

Watch a fictional hockey league, coach a team, or start an exhibition. The app runs on your device, with a common simulation for Classic, 3D, Radio and season play. The GitHub repository is gumlark/blipit-benchboss. The Vercel project retains the blipit-ice name.

## Run it

Install Node 24 and use the pinned Yarn 4.19.0 release. If Corepack is unavailable, replace yarn with `node .yarn/releases/yarn-4.19.0.cjs`.

```sh
yarn install --immutable
yarn dev
```

Open [the game](http://localhost:5173). Choose **New exhibition game**, enter a seed, choose a bench or watch, and drop the puck. Use the broadcast settings to adjust commentary, captions and arena sound. Use the same roster and seed to compare line changes and coaching decisions. Saved games and careers belong to this browser profile.

## Checks

```sh
yarn format:check
yarn lint
yarn packages:check
yarn test:coverage
yarn build
yarn e2e
```

Use the repository's [browser test environment](docs/ci.md) for the last command. For a performance and distribution check, see [simulation tests](docs/realism.md) and [clock and manpower checks](docs/qa.md).

## Code map

| Workspace                           | Purpose                                                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [sports-core](docs/shared-audit.md) | UI, camera director, people, lighting, studio presentation, replay buffers and audio scheduling       |
| [engine](docs/hockey-rules.md)      | Keyed draws, fixed-step simulation, independent player decisions and [discipline](docs/discipline.md) |
| league                              | Fictional players, clubs, identities, schedules, playoffs, standings and statistics                   |
| [broadcast](docs/audio.md)          | Play calls, context, recorded announcers, captions, fallback speech and sound effects                 |
| [scene3d](docs/arena.md)            | Rink, equipment, skaters, goalies, officials and crowds                                               |
| src                                 | React shell, RxDB storage, Classic, TV controls, editor, management and league views                  |

Read the [identity guide](docs/identity.md), [Legends comparison](docs/legends-parity.md), [work log](docs/implementation-status.md) and [release history](docs/deployments.md) before changing the game. Code is GPL-3.0-only. Retain original notices, audio provenance and the [Rocketbox asset license](public/people/LICENSE-rocketbox.txt).

## License

[GPL-3.0-only](LICENSE) © [Gumlark](https://gumlark.com/)

The license doesn't cover the names and logos of BlipIt, Bench Boss Hockey and Gumlark. You are welcome to copy, change and share the game under the GPL, but please give your copy a name and a logo of its own.
