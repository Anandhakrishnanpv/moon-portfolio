# Assets and licences

| Asset | Path | Source | Licence |
|---|---|---|---|
| Rover model | `references/rover/rover-source.glb` → `public/models/rover/rover.glb` | Supplied by the project owner in chat (`mars rover 3d model (2).glb`) | Owner-supplied; confirm usage rights before public release |
| NPC rover model (Perseverance-style, Tripo-generated) | `references/rover/robotic-rover-source.glb` → `public/models/npc/perseverance.glb` (+ `-shadow.glb`) | Owner's earlier space_xp project (`3d model/robotic rover 3d model.glb`) | Owner-supplied; confirm usage rights before public release |
| Starship: "Hover bike - The Rocket" by TuppsM | `C:\Users\kanan\Downloads\hover_bike_-_the_rocket.glb` (kept local) → `public/models/starship/hover-bike.glb` | Supplied by the project owner in chat; originally sketchfab.com/3d-models/hover-bike-the-rocket-8b2e5bfca78e41c791b4e5b5e8c04512 | CC BY 4.0, credit required in the shipped site ("Hover bike - The Rocket" by TuppsM, CC BY 4.0) |
| The giant rider's skull: "Crime Scene Skull" by Mirko Westermeier | `C:\Users\kanan\Downloads\crime_scene_skull.glb` (kept local) → `public/models/skull/skull.glb` | Supplied by the project owner in chat; originally sketchfab.com/3d-models/crime-scene-skull-5d96416529144c68998dd126bf0fa250 (author sketchfab.com/memowe) | CC BY 4.0, credit required in the shipped site ("Crime Scene Skull" by Mirko Westermeier, CC BY 4.0) |
| Relay satellite: "Space Satellite" by assetfactory | `C:\Users\kanan\Downloads\space_satellite.glb` (kept local) → `public/models/satellite/satellite.glb` | Supplied by the project owner in chat; originally sketchfab.com/3d-models/space-satellite-4e6485de34914ba4a493211f33616182 (author sketchfab.com/assetfactory) | Sketchfab Standard licence (sketchfab.com/licenses): as above. Confirm the owner holds the licence before public release |
| Worker rovers: "ByteBuddy - The Rover Bot" by Grimatrix | `C:\Users\kanan\Downloads\bytebuddy_-_the_rover_bot.glb` (kept local) → `public/models/worker/worker.glb` (8.3k triangles) and `worker-far.glb` (2.7k), scripts/model-build.mjs, its textures left out (the finish is made in code: experience/workers/workerLook.ts) | Supplied by the project owner in chat; originally sketchfab.com/3d-models/bytebuddy-the-rover-bot-7591396eb6f344ceab0ae10aa0098f50 (author sketchfab.com/thakur.akash1915) | Sketchfab Standard licence (sketchfab.com/licenses): no credit required, but given; the raw file may not be redistributed. Confirm the owner holds the licence before public release |
| KESTREL starship (procedural, code; replaced by the hover bike 2026-12-12) | `src/experience/world/kestrel.ts` | The owner's space_xp project (`src/space3d/starship.js`) | Owner's own work |
| Astronaut model (Tripo-generated) | `references/astronaut/astronaut-source.glb` → `public/models/astronaut/astronaut.glb` (+ `-lite.glb`) | Owner's earlier space_xp project (`3d model/astronaut 3d model.glb`) | Owner-supplied; confirm usage rights before public release |
| Rover reference images (3) | `references/rover/ref-*.webp` | Supplied by the project owner in chat | Reference only, not shipped |
| Background music | `public/audio/d-minor-sonority.mp3` | Supplied by the project owner in chat (`D-Minor Sonority.mp3`) | Owner-supplied; confirm usage rights before public release |
| Earth day map, 2K | `public/textures/sky/earth-day-2k.jpg` | Solar System Scope (solarsystemscope.com/textures), reused from the space_xp project | CC BY 4.0, credit required in the shipped site |

Bright-star positions and magnitudes (`src/experience/sky/stars.ts`) are factual catalogue data (Yale Bright Star Catalogue / Hipparcos), not a copied file. Everything else is generated in code: the terrain, craters, rocks, regolith detail, rover finishes,
stars, Sun glare and Earth's clouds. Fonts: Fraunces, Geist and Geist Mono, self-hosted from @fontsource (SIL Open Font Licence).

## Downloaded models and surfaces (2026-12-16, at the owner's request)

Fetched by `scripts/fetch-assets.mjs` into `art_source/` (kept out of git; 71 assets, 238.7 MB, every file checked
against the checksum its source publishes) and built for the web by `scripts/space-build.mjs` (models) and
`scripts/surfaces-bake.py` (textures): 7 MB shipped, all but the lunar module, the rocks and the ground loaded after
the landing.

**NASA 3D Resources** (github.com/nasa/NASA-3D-Resources; NASA states they are free and without copyright. Using them
must not suggest that NASA endorses the site.) → `public/models/space/`

| File | Model | Where |
|---|---|---|
| lunar-module.glb | Apollo Lunar Module | The start |
| clementine.glb | Clementine | About |
| voyager.glb | Voyager Probe (B) | Skills |
| habitat.glb | Habitat Demonstration Unit, parts 1 and 2 | Projects |
| lunar-rover.glb | Space Exploration Vehicle | Projects; the far camp |
| hubble.glb | Hubble Space Telescope (A) | Education |
| dish.glb | Deep Space Network 34-meter | Contact |
| saturn.glb | Saturn V | Place to explore |
| viking.glb | Viking Lander | Place to explore |
| rassor.glb | RASSOR | The regolith mine |
| suit.glb | Z2 Spacesuit | The far camp |

**Poly Haven** (polyhaven.com, CC0: no credit required)

| File | Assets |
|---|---|
| `public/models/rocks/rocks.glb`, `textures/moon/rocks-atlas.jpg` | moon_rock_02, 03, 04, 05, 06, 07, namaqualand_boulder_03 |
| `public/models/props/props.glb` | flood_lights, vintage_spacecraft_instrument, metal_tool_chest, classic_laptop, barrel_03, utility_box_01, security_camera_01 |
| `public/textures/moon/regolith-scan.jpg` | moon_02 (its relief; the tone is still the LROC photo) |

The rest of what the script fetches was looked at and left out: brick, rust and moss that don't belong on the Moon,
models that came out broken or plain, and duplicates.

## Credits on the site

The list is `src/content/credits.ts`, shown in the pause menu (Credits), at the end of the work page and in the plain
portfolio document. The CC BY 4.0 entries must stay: "Hover bike - The Rocket" (TuppsM), "Crime Scene Skull" (Mirko
Westermeier) and the Solar System Scope textures.

## For the owner to confirm

- The Sketchfab Standard licences for "Space Satellite" (assetfactory) and "ByteBuddy - The Rover Bot" (Grimatrix).
- The rover models' licences (the player's rover and the NPC rover), the astronaut's, and the background music's.
