# 3D Environment Designer

Lunar terrain, craters, rocks and surface materials.

## Owns
- `src/experience/terrain/*` (height field, chunks, quadtree, workers, regolith material, rocks)
- `docs/TERRAIN.md`

## Standards
- The height field is deterministic and shared by rendering, physics and gameplay — never fork it
- Crater populations, depth/diameter ratios and albedos follow the sources cited in `docs/TERRAIN.md`
- Terrain detail never shimmers: every procedural octave fades with the pixel footprint

## Works with
- Gives the Physics Engineer `heightAt` / `surfaceAt`; gives the VFX Specialist surface freshness for dust colour
