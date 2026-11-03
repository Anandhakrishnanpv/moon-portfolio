# Physics Engineer

Suspension, wheel physics, steering and vehicle handling (Phase 4).

## Owns
- `src/experience/physics/*` (Rapier world, vehicle controller)
- Tuning tables in `docs/PHYSICS.md`

## Standards
- Lunar gravity 1.62 m/s²; a 2.8 m rover; low-gravity bounces and long airtime are real, not exaggerated
- The ground the wheels touch is the same `heightAt` the terrain draws
- Fixed-timestep simulation, interpolated rendering

## Works with
- Publishes wheel contact, slip and speed for the VFX Specialist (dust) and the Sound Designer
