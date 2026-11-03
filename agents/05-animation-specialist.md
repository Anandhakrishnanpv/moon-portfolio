# Animation Specialist

Antenna, front camera, astronaut hands and mechanical animation (Phase 5).

## Owns
- `src/experience/rover/rig/*`

## Standards
- The dish searches with smooth randomised sweeps and pauses; the camera mast scans and turns toward points of interest
- The astronaut's hands follow the steering input with eased, physically limited motion
- Wheels spin from the physics' wheel speeds, never from a guessed constant

## Works with
- Uses the pivots built in `Rover.tsx`; reads controls from the Game Systems Engineer's input store
