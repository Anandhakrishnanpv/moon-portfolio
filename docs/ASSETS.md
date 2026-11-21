# Assets and licences

| Asset | Path | Source | Licence |
|---|---|---|---|
| Rover model | `references/rover/rover-source.glb` → `public/models/rover/rover.glb` | Supplied by the project owner in chat (`mars rover 3d model (2).glb`) | Owner-supplied; confirm usage rights before public release |
| NPC rover model (Perseverance-style, Tripo-generated) | `references/rover/robotic-rover-source.glb` → `public/models/npc/perseverance.glb` (+ `-shadow.glb`) | Owner's earlier space_xp project (`3d model/robotic rover 3d model.glb`) | Owner-supplied; confirm usage rights before public release |
| KESTREL starship (procedural, code) | `src/experience/world/kestrel.ts` | The owner's space_xp project (`src/space3d/starship.js`) | Owner's own work |
| Astronaut model (Tripo-generated) | `references/astronaut/astronaut-source.glb` → `public/models/astronaut/astronaut.glb` (+ `-lite.glb`) | Owner's earlier space_xp project (`3d model/astronaut 3d model.glb`) | Owner-supplied; confirm usage rights before public release |
| Rover reference images (3) | `references/rover/ref-*.webp` | Supplied by the project owner in chat | Reference only, not shipped |
| Background music | `public/audio/d-minor-sonority.mp3` | Supplied by the project owner in chat (`D-Minor Sonority.mp3`) | Owner-supplied; confirm usage rights before public release |
| Earth day map, 2K | `public/textures/sky/earth-day-2k.jpg` | Solar System Scope (solarsystemscope.com/textures), reused from the space_xp project | CC BY 4.0, credit required in the shipped site |

Bright-star positions and magnitudes (`src/experience/sky/stars.ts`) are factual catalogue data (Yale Bright Star Catalogue / Hipparcos), not a copied file. Everything else is generated in code: the terrain, craters, rocks, regolith detail, rover finishes,
stars, Sun glare and Earth's clouds. Fonts: Fraunces, Geist and Geist Mono, self-hosted from @fontsource (SIL Open Font Licence).

## To do before release

- Add the Solar System Scope credit to the site's credits or About panel (Phase 10).
- Confirm the rover models' licences (the player's rover and the NPC rover) with their original sources.
