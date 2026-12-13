# Assets and licences

| Asset | Path | Source | Licence |
|---|---|---|---|
| Rover model | `references/rover/rover-source.glb` → `public/models/rover/rover.glb` | Supplied by the project owner in chat (`mars rover 3d model (2).glb`) | Owner-supplied; confirm usage rights before public release |
| NPC rover model (Perseverance-style, Tripo-generated) | `references/rover/robotic-rover-source.glb` → `public/models/npc/perseverance.glb` (+ `-shadow.glb`) | Owner's earlier space_xp project (`3d model/robotic rover 3d model.glb`) | Owner-supplied; confirm usage rights before public release |
| Starship: "Hover bike - The Rocket" by TuppsM | `C:\Users\kanan\Downloads\hover_bike_-_the_rocket.glb` (kept local) → `public/models/starship/hover-bike.glb` | Supplied by the project owner in chat; originally sketchfab.com/3d-models/hover-bike-the-rocket-8b2e5bfca78e41c791b4e5b5e8c04512 | CC BY 4.0, credit required in the shipped site ("Hover bike - The Rocket" by TuppsM, CC BY 4.0) |
| The giant rider's skull: "Crime Scene Skull" by Mirko Westermeier | `C:\Users\kanan\Downloads\crime_scene_skull.glb` (kept local) → `public/models/skull/skull.glb` | Supplied by the project owner in chat; originally sketchfab.com/3d-models/crime-scene-skull-5d96416529144c68998dd126bf0fa250 (author sketchfab.com/memowe) | CC BY 4.0, credit required in the shipped site ("Crime Scene Skull" by Mirko Westermeier, CC BY 4.0) |
| Void creature: "Void Creature" by Derrick Storm Bilodeau | `C:\Users\kanan\Downloads\void_creature.glb` (kept local) → `public/models/creature/void-creature.glb` | Supplied by the project owner in chat; originally sketchfab.com/3d-models/void-creature-a3a8d9ba14dd4a958075d87d575c8ab6 (author sketchfab.com/derrick.storm) | Sketchfab Standard licence (sketchfab.com/licenses): no credit required, but given; the raw file may not be redistributed. Confirm the owner holds the licence before public release |
| Relay satellite: "Space Satellite" by assetfactory | `C:\Users\kanan\Downloads\space_satellite.glb` (kept local) → `public/models/satellite/satellite.glb` | Supplied by the project owner in chat; originally sketchfab.com/3d-models/space-satellite-4e6485de34914ba4a493211f33616182 (author sketchfab.com/assetfactory) | Sketchfab Standard licence (sketchfab.com/licenses): as above. Confirm the owner holds the licence before public release |
| Worker rovers: "ByteBuddy - The Rover Bot" by Grimatrix | `C:\Users\kanan\Downloads\bytebuddy_-_the_rover_bot.glb` (kept local) → `public/models/worker/worker.glb` (8.3k triangles) and `worker-far.glb` (2.7k), scripts/model-build.mjs, its textures left out (the finish is made in code: experience/workers/workerLook.ts) | Supplied by the project owner in chat; originally sketchfab.com/3d-models/bytebuddy-the-rover-bot-7591396eb6f344ceab0ae10aa0098f50 (author sketchfab.com/thakur.akash1915) | Sketchfab Standard licence (sketchfab.com/licenses): no credit required, but given; the raw file may not be redistributed. Confirm the owner holds the licence before public release |
| The owner's dotted figure (point cloud) | `space_xp/public/models/man.pts` → `public/models/figure/owner-dots.bin` (scripts/figure-build.mjs, 70 000 of its 140 000 points) | The owner's earlier project space_xp ("ORBIT"), its About page; baked there from `3d model/black outfit man 3d model.glb` | Owner's own work |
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
- And the skull's: "Crime Scene Skull" by Mirko Westermeier (sketchfab.com/memowe), CC BY 4.0.
- Add the void creature's and the satellite's credits there too: "Void Creature" by Derrick Storm Bilodeau and
  "Space Satellite" by assetfactory (Sketchfab), and confirm the owner's Sketchfab Standard licences for both.
- Add the worker rovers' credit there too: "ByteBuddy - The Rover Bot" by Grimatrix (Sketchfab), and confirm the
  owner's Sketchfab Standard licence for it. (The owner also supplied "Moon Rover Bot" by mechicolo2005,
  `moon_rover_bot.glb`, 1.09 M triangles; it isn't used: the second message named ByteBuddy as the worker.)
- Confirm the rover models' licences (the player's rover and the NPC rover) with their original sources.
