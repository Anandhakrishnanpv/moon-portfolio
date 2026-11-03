# Architecture

> The world is a small round moon (docs/PLANET.md): every system works in the local frame of where it
> is on the sphere (`world/planet.ts`).

React 19 + TypeScript, rendered with Three.js through React Three Fiber, built with Vite. Rapier
(physics) arrives in Phase 4.

```
src/
  app/App.tsx                 Canvas, renderer settings, debug overlay
  experience/
    Experience.tsx            The scene graph (one place to see what is in the world)
    world/                    World facts (constants.ts: gravity, Sun, Earth) and lighting
    terrain/                  Height field, chunk builder + workers, quadtree LOD, regolith material, rocks
    rover/                    Rover model, part map, finishes, vehicle (physics), chassis
    physics/                  Physics ground patch that follows the rover
    sky/                      Ephemeris (Sun, planets, Moon, Earth), star catalogue, sky rendering
    camera/                   Camera rig (orbit + chase)
    rover/rig/                Dish, camera mast and hands: servos and behaviours
    vfx/                      Wheel dust (GPU ballistic grains), wheel track map
    reveal/                   The opening: timeline, shared shader uniforms, director, sparks
    interactions/ audio/      (Phases 9–11)
  systems/input/controls.ts   Keyboard map (W/A/S/D, Shift, Space, E, Esc)
  shaders/common.ts           Shared GLSL (noise, bump from height derivatives)
  stores/                     zustand stores: settings and presets, world state, driving state, profiling switches
  components/                 HTML overlay: loader, driving HUD
scripts/                      Rover inspect/build, headless QA runner
dev/rover-parts.html          Part-identification tool for the rover model
tests/                        vitest: height field, chunks, rocks, sky geometry, physics ground, handling
docs/                         This documentation
agents/                       Role definitions (see agents/README.md)
benchmarks/shots/             QA screenshots of each milestone
```

## Principles

- **One source of truth for the ground.** `heightAt` is pure and deterministic. The workers that build
  meshes, the rock scatter and the physics all call it.
- **One source of truth for the sky.** The Sun and Earth directions are computed for the epoch in `constants.ts` (from `sky/ephemeris.ts`). The terrain
  bake, the shadow light, the materials and the sky all read them.
- **One ground for physics too.** The physics heightfield is sampled from `heightAt`, and rock colliders
  come from the same rock scatter the renderer draws.
- **Work off the main thread.** Terrain chunks, including their sun-shadow bake, are built in a pool of
  Web Workers and handed back as transferable buffers.
- **Stock materials, extended.** Shader changes go through `onBeforeCompile`, with a versioned
  `customProgramCacheKey`, so three's lighting, shadows and tone mapping keep working.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Live preview with hot reload on http://localhost:5210; the debug overlay shows FPS, CPU/GPU time, draw calls, triangles and memory |
| `npm run typecheck` / `npm run lint` / `npm test` / `npm run build` | The quality gates |
| `node scripts/qa.mjs <url> <steps.js> <prefix>` | Headless Chrome (real GPU) screenshots and checks |
| `?x=nolog,noshadow,…` | Profiling switches (`src/stores/profileFlags.ts`, `docs/PERFORMANCE.md`) |
