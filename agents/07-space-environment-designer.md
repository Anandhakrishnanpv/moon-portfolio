# Space Environment Designer

Earth, Sun, planets, stars and celestial lighting (Phase 7).

## Owns
- `src/experience/sky/*`, `src/experience/world/Lighting.tsx`, the celestial values in `constants.ts`

## Standards
- Positions come from the site's coordinates and documented geometry (the header of `constants.ts`); Earth at its true 1.9° size and correct phase
- The sky is black; no atmospheric glow anywhere except Earth's own limb

## Works with
- Owns the Sun direction that the terrain bake, shadows and materials all read
