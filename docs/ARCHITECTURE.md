# Architecture

## Packages

```text
@cmr/core   pure TypeScript, no DOM or Node APIs beyond web standards
   ▲   ▲
   │   └──── @cmr/server  Fastify, node:sqlite, serves apps/web/dist
   └──────── @cmr/web     Vite, three.js, Tone.js, Bootstrap
```

Anything that can be decided without a screen lives in core, where it is unit tested: the height function,
parameter ranges, presets, share codes, music composition, orbital sampling, discovery rules and progress
merging. The client and server import the same types and validators, so a world accepted by one is accepted by
the other.

## Client modules (`apps/web/src`)

| Folder    | Responsibility                                                                          |
| --------- | --------------------------------------------------------------------------------------- |
| `app/`    | `App` wires systems together and runs the loop; `settings` persists preferences         |
| `engine/` | Renderer, post-processing, quality tiers, shader patching, disposal                     |
| `world/`  | Terrain (worker), water, sky, lighting, rain, shared uniforms                           |
| `life/`   | Grass, trees, flora, particles, flocks, jellies, stags                                  |
| `mystic/` | Spires, entangled shards, orbitals, monoliths and singularity, ruins, gate, beams, wisp |
| `player/` | Movement, collisions, camera, cinematic flight                                          |
| `input/`  | Keyboard, pointer, touch joystick and gamepad, unified into actions and axes            |
| `audio/`  | Mix settings, orchestra, ambience, transport                                            |
| `game/`   | Journal tracking                                                                        |
| `net/`    | Optional server calls                                                                   |
| `ui/`     | HUD, compass, panels, dialogs, notices                                                  |
| `styles/` | Bootstrap theme and layout                                                              |

## Building a world

`App.loadBuild` is the only path that creates a world, whether from a preset, a share code, the gate or a saved
build:

1. Dispose the previous life and mystic systems (every geometry and non-shared material).
2. Generate the heightfield in a Web Worker and build terrain, far ranges and water.
3. Build the mystic landmarks, then life, each from its own seeded random stream, yielding between steps.
4. Repaint the compass map, place the player at a clear spot, refresh the environment map.

The same seed and parameters always give the same mountain.

## The frame

```text
input.read → player (or film) → camera → shared uniforms and lighting
→ life.update → mystic.update (collapse events) → gate check → sound → journal → interface → render
```

Slower work runs on its own timers (sound at 10 Hz, journal at 5 Hz, compass at 20 Hz, telemetry at 4 Hz). Time
spent listening is counted by a one-second clock timer instead, so it also counts while the tab is hidden.

## Invariants worth keeping

- **The light count never changes.** Landmark lights are pooled and dimmed, and creatures glow with sprites.
  Adding or hiding a light recompiles every material.
- **Shared materials are marked** with `userData.shared` so disposal leaves them alone.
- **Shader patches fail loudly.** `replaceChunk` logs an error if a three.js upgrade renames a chunk.
- **Audio starts only after a gesture**, and `AudioEngine.init` builds the graph exactly once.
- **User text is never parsed as HTML.** The `h` helper only creates text nodes.

## Server

`buildApp` creates a Fastify instance for a data directory, so tests drive it with `app.inject`, without a port.
Storage is SQLite (`node:sqlite`) with versioned migrations; photos are PNG files named by UUID next to the
database. Journal writes merge instead of overwriting, so two devices cannot erase each other's progress.
