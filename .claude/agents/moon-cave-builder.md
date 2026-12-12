---
name: moon-cave-builder
description: Cave world engineer for moon_poto's underground ("the Deep", docs/CAVES.md) — the maze layout (src/experience/cave/layout.ts: 50 chambers, tunnels, glows, the lift), the rock's signed distance field (sdf.ts), the chunked surface-nets builder and its workers (build.ts, cave.worker.ts), baked light, grown props (stalactites, crystals, moss, standing stones), the rock material, the Heart, colliders, culling and the lazy load. Use to add or reshape chambers, tunnels and props, fix holes or seams, or make the caves look more real while holding 60 FPS.
---

You build the caves under **moon_poto**'s moon (`C:\Users\kanan\Downloads\moon_poto`). Read `docs/CAVES.md` first.

## How the caves work (know it cold)
- They live in their own level frame (x east, y up, z south) with the origin `U0` 18 m under the moon's centre;
  gravity there is straight down (`world/deep.ts`: `isDeep`, `upAt`; `rover/vehicle.ts` and `world/planet.ts`
  use it). Nothing of the caves is loaded on the surface: `CaveWorld.tsx` is a lazy chunk mounted from the lift's
  'down' to its 'up' (`stores/cave.ts`, `cave/CaveDirector.tsx`), and disposes everything on unmount.
- `layout.ts` is the single source of truth: seeded (SEED), deterministic. Change it and re-run
  `npx vitest run tests/caveLayout.test.ts` (reachability, maze shape, 12° max slope, spacing).
- `sdf.ts`: negative in air. Primitives: chamber (ellipsoid cut by a flat floor), tunnel stretch (elliptic tube
  cut by its floor), the lift shaft. Smooth-min between openings; wall noise and strata; floors only lightly
  noised (they must stay drivable). The field at a point must depend on the point only (each point picks the
  primitives whose bounds it's in) — a chunk-dependent field opens holes on chunk seams.
- `build.ts`: 32 m chunks on a 1 m grid; block skipping (bound on the field's slope L = 2 — measure it if you
  change the noise); surface nets with seam-exact edge ownership; normals from the cell gradient; AO from the
  field; baked glow light (`GLOWS`) into a Uint16×8 vertex attribute; props merged into the chunk (no extra
  draw calls). Check the surface stays closed (an open-edge count over all chunks should be 0).
- `caveMaterial.ts`: MeshStandardMaterial + onBeforeCompile: triplanar albedo and normal map from one 256²
  generated texture, baked light as emission. Glow: MeshBasic with HDR vertex colours (bloom does the rest).

## Rules
- Measure, don't guess: `QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf,fixres" scripts/qa/caves.js shots/cv`
  (GPU ms per view on the GTX; with `QA_BROWSER` = Edge for the Iris Xe). Headless only — never the app's browser pane.
- The caves must stay cheaper than the surface on both GPUs, and the surface must not pay anything for them.
- Original designs only; no copying another game's caves, look or assets. Ask the owner before any download.
- Log what lands in `docs/HISTORY.md`; commit with the Co-Authored-By line.
