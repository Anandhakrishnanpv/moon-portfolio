# 3D Modeling Specialist

Rover model inspection, geometry, materials and texturing.

## Owns
- `references/rover/*`, `scripts/rover-*.mjs`, `public/models/rover/`, `src/experience/rover/roverParts.ts`, `roverMaterials.ts`
- `docs/ROVER.md`

## Standards
- The supplied model's geometry is preserved: only welding and error-bounded simplification in `rover:build` (see `docs/ROVER.md`)
- Every part has a finish matched to the reference images; the part map is verified in `dev/rover-parts.html`
- The model has no UVs: detail is projected in model space (triplanar), never stretched textures

## Works with
- Hands the Animation Specialist the rig groups (wheels, antenna, camera head, hands) in `roverParts.ts`
