# Crystal Mountain Requiem

A sombre, explorable 3D mountain of living crystal, scored by ten original pieces for a procedural orchestra.
Fly or walk through aurora and valley mist, meet crystal stags, collapse hydrogen wavefunctions by looking at them, measure
entangled shards, and fill a journal of sixteen discoveries.

Everything is generated in code: terrain, forests, creatures, sky, music and sound effects. There are no image,
model or audio assets.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer (24 recommended).

```powershell
npm install
```

```powershell
npm run build
```

```powershell
npm start
```

Then open <http://127.0.0.1:8787>. For development with live reload, run `npm run dev` and open
<http://127.0.0.1:5173>.

With Docker: `docker compose up --build`, then open <http://127.0.0.1:8787>.

## What is in the game

| Area    | Highlights                                                                                                                                                                       |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| World   | Six builds (presets) from seeds, day and night, aurora, rain, mist, water level, ley lines, floating ruins, a portal gate that moves you to the next build                       |
| Life    | Grass, branching crystal trees, glowing mushrooms and flowers, spores, fireflies, boid flocks, jelly lanterns, stags that flee if you rush them and let you approach if you walk |
| Quantum | Hydrogen 2p and 3d orbitals sampled from the exact wavefunctions, gaze-based collapse, anti-correlated shard pairs, flickering spires that settle when observed                  |
| Music   | Ten original pieces composed note by note, played by a synthesized orchestra with strings, piano, winds, brass, harp, bells, choir, organ, percussion and bass                   |
| Mixer   | Channel faders with meters, mute and solo, EQ, reverb, delay, compression, width, tempo, transpose, humanize, melody and chord voices, recording                                 |
| Play    | Fly or walk, first or third person, cinematic flight, supersampled photographs, journal with waypoints and a compass map                                                         |
| Sharing | Self-contained share codes and links; optional server library for worlds, a photo gallery and journal sync                                                                       |
| Comfort | Automatic quality, reduced-motion and reduced-flashing options, keyboard, mouse, touch and gamepad                                                                               |

All controls are listed in [docs/CONTROLS.md](docs/CONTROLS.md) and in the game (press `?`).

## Repository map

```text
apps/
  web/        Vite + TypeScript client: engine, world, life, mystic, audio, input, player, game, UI, styles
  server/     Fastify + SQLite API; also serves the built client
packages/
  core/       Platform-neutral logic with tests: terrain, noise, music, orbitals, journal, share codes
e2e/          Playwright tests that play the game in a real browser
docs/         Architecture, rendering, audio, physics, API, wireframes, deployment, bug audit, roadmap
legacy/       The original single-file version, kept for reference
```

## What the repository includes

1. Monorepo with npm workspaces: core library, client and server
2. TypeScript in strict mode everywhere, shared types between client and server
3. Procedural terrain generated in a Web Worker
4. Three.js rendering with custom GLSL, bloom, antialiasing and a lens pass
5. Four quality tiers and adaptive resolution
6. A Tone.js orchestra with a deterministic, tested score generator
7. Procedural ambience: wind, water, rain, thunder, birds, aurora shimmer, chimes
8. Physics-checked orbital sampling
9. Walk and fly movement with collisions against trees and crystals
10. A journal of sixteen discoveries with a heading-up compass map
11. Bootstrap 5 interface themed with its Sass variables
12. Responsive layout with a touch joystick for phones and tablets
13. Accessibility: labelled controls, keyboard operation, live notices, comfort settings
14. REST API with validation, rate limiting, security headers and delete tokens
15. SQLite storage with versioned migrations
16. 80 unit and API tests (Vitest)
17. 19 end-to-end tests (Playwright, real WebGL)
18. A single quality gate: `npm run verify`
19. ESLint, Stylelint and Prettier
20. GitHub Actions: verify on Node 22 and 24, browser tests, container smoke test, dependency audit
21. Dependabot updates
22. Dockerfile and Compose file
23. Issue and pull-request templates, code owners
24. Editor settings and recommended extensions
25. [Architecture](docs/ARCHITECTURE.md) and [decision record](docs/adr/0001-monorepo-without-a-server-build.md)
26. [Rendering](docs/RENDERING.md), [audio](docs/AUDIO.md) and [physics](docs/PHYSICS.md) notes
27. [API reference](docs/API.md) and [deployment guide](docs/DEPLOYMENT.md)
28. [Wireframes](docs/WIREFRAMES.md) for every screen
29. [Audit of the original](docs/BUGFIXES.md): each defect and how it was fixed
30. [Changelog](CHANGELOG.md), [contributing guide](CONTRIBUTING.md), [security policy](SECURITY.md) and
    [third-party notices](THIRD_PARTY_NOTICES.md)

## Scripts

| Command          | What it does                                                         |
| ---------------- | -------------------------------------------------------------------- |
| `npm run dev`    | API on port 8787 and the client with live reload on port 5173        |
| `npm run build`  | Production build of the client                                       |
| `npm start`      | Serve the built client and the API on port 8787                      |
| `npm test`       | Unit and API tests                                                   |
| `npm run e2e`    | Browser tests (build first; once: `npx playwright install chromium`) |
| `npm run verify` | Lint, format check, type check, tests and build                      |

## What has and has not been verified

Verified: the unit, API and browser tests above, in Chromium on Windows with a real GPU, plus screenshot review of
desktop and emulated phone layouts. CI runs the browser tests with software
rendering on Linux, in a smaller window and at the lightest quality tier.

Not verified: Safari, Firefox, real phones and tablets, real gamepads, and how the music sounds to human ears
(the tests check that it plays without errors, not that it is pleasing).

## Licence

Proprietary. Copyright © 2026 0thernes. All rights reserved. See [LICENSE](LICENSE).
