# Assets and licences

| Asset | Path | Source | Licence |
|---|---|---|---|
| Rover model | `references/rover/rover-source.glb` → `public/models/rover/rover.glb` | Supplied by the project owner in chat (`mars rover 3d model (2).glb`) | Owner-supplied; confirm usage rights before public release |
| Rover reference images (3) | `references/rover/ref-*.webp` | Supplied by the project owner in chat | Reference only, not shipped |
| Background music | `public/audio/d-minor-sonority.mp3` | Supplied by the project owner in chat (`D-Minor Sonority.mp3`) | Owner-supplied; confirm usage rights before public release |
| Earth day map, 2K | `public/textures/sky/earth-day-2k.jpg` | Solar System Scope (solarsystemscope.com/textures), reused from the space_xp project | CC BY 4.0, credit required in the shipped site |

Bright-star positions and magnitudes (`src/experience/sky/stars.ts`) are factual catalogue data (Yale Bright Star Catalogue / Hipparcos), not a copied file. Everything else is generated in code: the terrain, craters, rocks, regolith detail, rover finishes,
stars, Sun glare and Earth's clouds. There are no web fonts; the system UI font stack is used.

## To do before release

- Add the Solar System Scope credit to the site's credits or About panel (Phase 10).
- Confirm the rover model's licence with its original source.
