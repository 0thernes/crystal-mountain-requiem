# Rendering

## Pipeline

`RenderPass → UnrealBloom → OutputPass (ACES tone mapping, sRGB) → SMAA or FXAA → lens pass`

The lens pass adds the storm's block glitch, chromatic aberration, sun shafts, colour grade, vignette, grain and
the cinematic letterbox.

## Surfaces

- **Terrain** is a `MeshStandardMaterial` patched in `onBeforeCompile`: rock strata, moss, lichen, snow, gold
  veins, wet shoreline, micro-relief normals, glowing crystal veins and ley lines, valley mist and resonance rings.
- **Water** is a custom shader that reflects the procedural sky and reads terrain depth from a 16-bit height
  texture for colour, caustics and foam.
- **Sky** is a dome with day and night gradients, sun, moon, twinkling stars, a galaxy band and aurora curtains.
  It also produces the environment map (PMREM) for reflections, refreshed as the time of day moves.
- **Life** is instanced, so each kind costs a few draw calls. Grass, trees, mushrooms, flowers and particles are
  animated on the GPU; birds (boids) and jellies are simulated on the CPU.

## Quality tiers

|                 | Ultra | High | Balanced | Mobile |
| --------------- | ----- | ---- | -------- | ------ |
| Pixel ratio cap | 2     | 1.5  | 1.25     | 1      |
| Shadows         | 2048  | 1024 | off      | off    |
| Antialiasing    | SMAA  | SMAA | FXAA     | FXAA   |
| Terrain grid    | 321²  | 289² | 225²     | 161²   |
| Grass blades    | 56k   | 38k  | 20k      | 9k     |

Densities are in `engine/quality.ts`. They apply at build time; **Automatic** quality changes resolution first
and tiers second, using hysteresis so it does not oscillate, and thins grass immediately.

## Rules that keep it smooth

- The number of lights is constant (see Architecture).
- The sun fades below the horizon instead of being hidden.
- Shadow maps stop updating at night.
- Programs are only recompiled when shadows switch on or off.
