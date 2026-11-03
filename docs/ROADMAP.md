# Roadmap

| Phase | Area | Status |
|---|---|---|
| 1 | Architecture and development environment | Done: Vite + R3F, typecheck, lint, tests, headless QA, debug overlay |
| 2 | Lunar surface | First pass done: crater science, LOD terrain, baked shadows, regolith shading, rocks |
| 3 | Rover integration and texturing | First pass done: optimised model, part map, PBR finishes, dust, visor, wheel pivots |
| 4 | Rover physics and driving | First pass done: six-wheel vehicle, lunar-traction handling, physics ground that follows the rover, rock collisions, chase camera, HUD (docs/PHYSICS.md) |
| 5 | Rover animation (dish, camera, hands) | First pass done: servo-driven dish that acquires and tracks Earth, scanning camera mast that studies boulders, hands that follow steering and throttle (docs/ROVER.md) |
| 6 | Lunar dust and VFX | First pass done: ballistic wheel dust driven by wheel slip (accelerating, braking, turning), wheel ruts with tread marks, the rover gathering dust (docs/VFX.md) |
| 7 | Sky, Earth and celestial environment | First pass done: real ephemeris for a real moment (Sun, Earth, planets, Moon's orientation), Earth's true face turning in real time, catalogue bright stars, Milky Way (docs/SKY.md) |
| 8 | Loading and holographic reveal | First pass done: staged loader, holographic reconstruction of the rover and the world, cinematic camera move, skippable, reduced-motion aware (docs/REVEAL.md) |
| 9 | Exploration and interaction framework | First pass done: seven stations (beams, ground rings, colliders), compass, E/Esc interaction, keyboard-friendly panel (docs/INTERACTION.md) |
| 10 | Portfolio integration | Not started. Needs the About Me text from the previous portfolio, used verbatim. |
| 11 | Audio and polish | Not started |
| 12 | Performance | Measured, with first fixes applied (docs/PERFORMANCE.md). Presets via `?quality=`; automatic choice not started. |
| 13 | QA and launch | Not started |

## Milestones

| Milestone | Phases | Status |
|---|---|---|
| M1 Technical foundation | 1 | Approved |
| M2 Lunar world | 2 | First pass approved |
| M3 Rover integration | 3 | First pass approved |
| M4 Driving prototype | 4–5 | Approved |
| M5 Immersive environment | 6–7 | Approved |
| M6 Cinematic experience | 8 | Approved |
| M7 Interactive portfolio | 9–10 | Phase 9 ready for review; Phase 10 needs the About Me text |
| M8 Production polish | 11–12 | |
| M9 Final release | 13 | |
