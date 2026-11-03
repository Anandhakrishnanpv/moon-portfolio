# Lunar surface

> Since 2026-11-03 the world is a small sphere 3 km round: see docs/PLANET.md. The crater model below
> still applies, laid on the six faces of a cube (`heightAtDir`); the curvature notes describe the old
> flat map.

The surface is a pure function of position, `heightAt(x, z, minFeature)` in
`src/experience/terrain/heightfield.ts`. The terrain meshes, the baked sun shadows, the rock scatter and
(from Phase 4) the rover physics all read it, so what you see is what you drive on.

## The site

Open, cratered lunar plain at 42.9° S, 42.0° E, by the crater Fabricius: no mountains. There is only the
long, low undulation of the plains (tens of metres over kilometres) under craters from 0.8 m to 1.4 km.
Albedo and crater numbers use mare values. The sky is computed for a real moment,
2026-11-14 21:41 UT (docs/SKY.md):

| Quantity | Value | Basis |
|---|---|---|
| Sun | 13.0° up, azimuth 79.8° | A lunar morning at the site, from the ephemeris |
| Earth | 28.6° up, azimuth 307.1°, 1.81° across, 404,077 km | Ephemeris, including the libration and the parallax of standing on the surface |
| Earth phase | 74% lit | The Sun and Earth are 118° apart in the sky (checked in `tests/terrain.test.ts`) |
| Gravity | 1.62 m/s² | |
| Radius | 1737.4 km | The ground falls away by d²/2R, so the horizon from a rover is about 2.4 km away |

## Craters

| Feature | Model | Source |
|---|---|---|
| How many | Equilibrium (saturation) population of small craters, cumulative N(≥D) ≈ 10⁻¹·¹ D⁻² ≈ 0.079 D⁻² per m² (D in m). Bands above 150 m are scaled by 0.35 so the valley stays drivable. | Gault, D. E. (1970), *Radio Science* 5(2), 273–291 |
| Fresh shape | Depth ≈ 0.2 D, rim ≈ 0.04 D, parabolic bowl, ejecta thinning as (r/R)⁻³ | Pike, R. J. (1977), *Impact and Explosion Cratering*, 489–509 |
| Ageing | Each crater has a freshness f = (1 − t)⁵ for a uniform life fraction t: craters are equally likely at any point of their life, but diffusive erosion softens them fastest while young, so only ~13% are sharp (f > 0.5). As f falls, depth goes from 0.2 D to 0.05 D (D·(0.05 + 0.15 f²)), the rim from 0.04 D to 0.006 D, and the rim widens. | Soderblom, L. A. (1970), *JGR* 75(14), 2655–2661 |
| Blocky craters | Craters wider than about 4× the regolith thickness dig into bedrock and throw boulders: craters with D > 24 m that are young | Quaide, W. L. & Oberbeck, V. R. (1968), *JGR* 73(16), 5247–5270 |
| Brightness | Mature regolith albedo about 0.07–0.11. Fresh ejecta is brighter (up to about 0.2) and darkens with age. | Heiken, Vaniman & French (eds.) (1991), *Lunar Sourcebook*, CUP |

Seven size bands run from 0.8 m to 1.4 km. Each band places craters on a hashed grid, with a Poisson
count per cell (impacts are independent), so every crater is the same on every visit and in every worker.

## Rocks

`src/experience/terrain/rockScatter.ts` places the rocks.

- **Two size tiers.** Cobbles are 8–70 cm and placed within 35 m (beyond that they would be about a pixel). Boulders are 0.7–3.2 m and placed within 260 m.
- **Sizes.** Drawn from a cumulative N(≥D) ∝ D⁻² law, close to the slopes measured on Surveyor and Apollo
  rock counts (Shoemaker, E. M. & Morris, E. C. (1969), *Surveyor Program Results*, NASA SP-184).
- **Density.** Rises sharply on the ejecta of young blocky craters (`surfaceAt().rocky`). Every rock is
  fixed by a hash of its 8 m ground cell, and each is partly buried.

## Light on regolith

`terrainMaterial.ts` changes three's standard material in two ways.

**Reflectance.** The Lambert term is replaced by Lommel–Seeliger, 2μ₀ / (μ₀ + μ), with an opposition
surge. This is why the ground does not darken toward grazing views, and why it brightens with the Sun
behind the viewer (Hapke, B. (1981), *JGR* 86(B4), 3039–3054).

**Baked shadows.** Sun visibility is baked per vertex in the terrain workers by marching the height field
toward the Sun, out to 9 km, with the Sun's 0.53° disc softening the edge. Two other kinds of shadow are
added:
- Near the rover, a 70 m real-time shadow map adds the rover's and rocks' own shadows.
- Shadowed ground gets a single bounce of light from the sunlit regolith around it (about 10% of direct).
  This keeps crater floors near-black without reading as holes.

**Surface detail.** Bump relief at decimetre to centimetre scales and albedo mottling are procedural, and
they fade with each pixel's footprint so nothing shimmers.

## Level of detail

`quadtree.ts`, `TerrainSystem.ts` and `chunk.ts` handle level of detail.

- **Chunk tree.** A 16 km quadtree of 64×64-cell chunks, from 32 m chunks (0.5 m cells) near the camera
  up to 4 km chunks on the horizon.
- **Building.** Chunks are built in a pool of Web Workers. A chunk is retired only once its area is
  covered by ready chunks, so no holes appear.
- **No seams between levels of detail (CDLOD morphing).**
  - Each vertex also stores the height and normal it would have on the parent chunk: half the
    resolution, and the parent's coarser detail.
  - Over the last quarter of a chunk's distance range, the vertex shader blends toward those, measuring
    distance exactly as the quadtree does.
  - So where a chunk meets a coarser neighbour, the two surfaces are identical (`tests/terrain.test.ts`
    checks the shared edge to 0.1 mm), and switching detail doesn't pop.
  - Before this, coarser chunks left out small craters, so neighbours disagreed by up to a crater's
    depth: cracks and walls. Skirts remain as a safety net.
- **Sun-visibility bake.** Runs on a coarser lattice (every 2–4 vertices) and is interpolated.

Measured build times per chunk (one worker, Node 26, this machine):

| Chunk | Build time |
|---|---|
| 32 m | 163 ms |
| 256 m | 266 ms |
| 2048 m | 106 ms |
