# Assets and licences

| Asset | Path | Source | Licence |
|---|---|---|---|
| Rover model | `references/rover/rover-source.glb` → `public/models/rover/rover.glb` | Supplied by the project owner in chat (`mars rover 3d model (2).glb`) | Owner-supplied; confirm usage rights before public release |
| NPC rover model (Perseverance-style, Tripo-generated) | `references/rover/robotic-rover-source.glb` → `public/models/npc/perseverance.glb` (+ `-shadow.glb`) | Owner's earlier space_xp project (`3d model/robotic rover 3d model.glb`) | Owner-supplied; confirm usage rights before public release |
| Starship: "Hover bike - The Rocket" by TuppsM | `C:\Users\kanan\Downloads\hover_bike_-_the_rocket.glb` (kept local) → `public/models/starship/hover-bike.glb` | Supplied by the project owner in chat; originally sketchfab.com/3d-models/hover-bike-the-rocket-8b2e5bfca78e41c791b4e5b5e8c04512 | CC BY 4.0, credit required in the shipped site ("Hover bike - The Rocket" by TuppsM, CC BY 4.0) |
| KESTREL starship (procedural, code; replaced by the hover bike 2026-12-12) | `src/experience/world/kestrel.ts` | The owner's space_xp project (`src/space3d/starship.js`) | Owner's own work |
| Astronaut model (Tripo-generated) | `references/astronaut/astronaut-source.glb` → `public/models/astronaut/astronaut.glb` (+ `-lite.glb`) | Owner's earlier space_xp project (`3d model/astronaut 3d model.glb`) | Owner-supplied; confirm usage rights before public release |
| Rover reference images (3) | `references/rover/ref-*.webp` | Supplied by the project owner in chat | Reference only, not shipped |
| Background music | `public/audio/d-minor-sonority.mp3` | Supplied by the project owner in chat (`D-Minor Sonority.mp3`) | Owner-supplied; confirm usage rights before public release |
| Earth day map, 2K | `public/textures/sky/earth-day-2k.jpg` | Solar System Scope (solarsystemscope.com/textures), reused from the space_xp project | CC BY 4.0, credit required in the shipped site |

Bright-star positions and magnitudes (`src/experience/sky/stars.ts`) are factual catalogue data (Yale Bright Star Catalogue / Hipparcos), not a copied file. Everything else is generated in code: the terrain, craters, rocks, regolith detail, rover finishes,
stars, Sun glare and Earth's clouds. Fonts: Fraunces, Geist and Geist Mono, self-hosted from @fontsource (SIL Open Font Licence).

## To do before release

- Add the Solar System Scope credit to the site's credits or About panel (Phase 10).
- Add the hover bike's credit there too: "Hover bike - The Rocket" by TuppsM (sketchfab.com/TuppsM), CC BY 4.0.
- Confirm the rover models' licences (the player's rover and the NPC rover) with their original sources.
