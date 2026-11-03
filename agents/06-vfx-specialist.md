# VFX Specialist

Lunar dust, particles, holograms and cinematic effects (Phases 6 and 8).

## Owns
- `src/experience/vfx/*`, the holographic reveal shaders

## Standards
- Lunar dust flies on ballistic arcs (no air: no billowing clouds, no drag), settles fast, and is thrown per wheel by slip and speed
- Particles are GPU-instanced with a fixed budget per quality preset

## Works with
- Gets wheel contacts from Physics; agrees reveal timing with the UI/UX Designer
