# The Hollow Moon — production notes (as built, 2026-11-24)

## Code map (`src/experience/inner/`)

| File | What it is |
|---|---|
| `plan.ts` | The master plan: radii, chart, districts, chambers, roads, gates. Every position comes from here. |
| `InnerGate.tsx` | Fetches and builds the hollow when the player is within 120 m of the hidden crater. |
| `InnerWorld.tsx` | The Throat, the plaza, the nest and the chambers, a piece at a time. |
| `nest.ts` | Where everything is: nodes, tunnel routes, the rock's distance field, the lights. |
| `nestMesh.ts`, `nest.worker.ts`, `NestView.tsx` | The rock meshed off the main thread, drawn near; what grows in it. |
| `throat.ts` | Corridor, shaft, spiral road, Axis Pillar, and their collider. |
| `ground.ts` | The plaza's floor and the rim of the Heart's pit. |
| `zone.ts` | Where the player is: inside, and under the ceiling. |
| `kit.ts`, `ChamberSet.tsx`, `chambers/` | Shared materials and builder API; the mount; one file per chamber. |
| `city/cityKit.ts` | Frames on the inner ground, convex hulls (the rest of the city was removed). |
| `Gates.tsx`, `progress.ts`, `hooks.ts` | Seals on doors and deep tunnels, triggers, saved progress. |
| `Director.tsx`, `sound.ts` | Horror events, scripted reveals, lighting states, district sound. |
| `StaticColliders.tsx`, `precompile.ts`, `SurfaceOnly.tsx` | Colliders made 3 ms a frame; shaders handed over early; the surface not drawn from inside. |

## Rules learned the hard way
- **No real lights inside.** Showing or hiding one recompiles every material in the game: a 15 s freeze. For the same reason the starship (its doorway has a light) is never hidden.
- **No neon.** Lamps, windows, screens and status lights only.
- Chambers stand on a level plinth, because the ground falls 2 m over a 22 m radius.

## How it's tested
Use a compiled build with the test hooks. The dev server drops requests.

```
NODE_ENV=development npx vite build --mode development --outDir <dir>
npx vite preview --outDir <dir> --port 5215
QA_SIZE=1280,720 node scripts/qa.mjs "http://localhost:5215/?x=skipstart&only=ground,gates,throat,heart,drive" scripts/qa/hollowtest.js shots/ht
```

`chambers.js`, `city.js` and `inner.js` take the screenshots; `hollowboot.js` and `hollowshaders.js` measure load and shader cost.

| Measured (GTX 1650, 1280×720) | Result |
|---|---|
| Ground points solid | 10 / 10 |
| Gates open in order, shut when they should be | 5 / 5, and 3 / 3 negative cases |
| Chambers driven into | 19 by their ramps; the Heart by its own road, 28 m down |
| The Throat, driven whole | 480 of 485 m, never over 1.2 m off the line, 76 FPS, worst frame 52 ms |
| Load time added for a visitor who stays outside | about none (18 s against 17 s) |

## Not done
- The radar still shows the surface map when you're inside.
- Walking (F) is refused inside: the walker follows the surface's ground.
- The freight and maintenance tunnels, and the conveyor, are on the maps and not drivable or built.
- Landmark viewpoints C3–C8 are composition marks, not scripted cameras.
- The "emergency" and "corrupted AI" lighting states are not built; stalled, restarted and failure are.
- Approaching the crater for the first time, the graphics driver compiles the hollow's shaders: hitches of 0.3–1.2 s for about 10 s.
- Not measured on integrated graphics, and not listened to.
