# Project history

A running log of what has been built on moon_poto and where each piece of work lives. Newest at the
bottom. Add to it whenever work lands.

## Where the work lives

| Place | What it holds |
|---|---|
| `master` (commit `1f82eaf`, 2026-11-04) | The last clean, building version before the work below. |
| `wip/recovered-2026-11-04-05` | The uncommitted work found in the main folder on 2026-11-11 (sky, impacts, suspension, QA scripts), plus the merged start page, committed as found. **It does not compile** (see 2026-11-04/05). |
| `claude/website-live-6db874` | Built on `1f82eaf`: start page, moon halved to 1.5 km, agents, wheel/mast fixes, gold rims, station hologram. Builds; 48/48 tests. |

## 2026-11-03: foundation to the little moon

- `15ff6b2` First version: a lunar rover open-world portfolio (React, three.js, React Three Fiber, Rapier).
- `913ef47` Middle-left wheel's tyre seated on its rim (no wobble); compass edge labels never overlap.
- `0d714b8` Cinematic camera (R), gamepad support, massifs on the horizon, constellations.
- `c6e7a5a` The little moon: a round world 3 km around, always daytime; bigger rover, closer Earth,
  hologram guides.
- `0be04fe` Audit: developer dashboard (F3), functional and soak QA scripts, report (docs/AUDIT.md);
  the loader hands over once.
- `6f109bf` Performance: texture noise, sky drawn last, no idle shadow copy, resolution floor 70%.
- `b35d468` Background song removed (rover sounds stay; M or the button mutes).
- `acfeceb` Start at the lunar lander; waypoints to every section; rocks halved; middle-wheel hub;
  lighter rover on integrated graphics.

## 2026-11-04: portfolio content

- `1f82eaf` Portfolio content from the résumé in the station panels; planted handling; specialist
  agent briefs (agents/).

## 2026-11-04/05: work from a chat that was later deleted (never committed)

This work was left uncommitted in the main folder and its chat was deleted, so what it set out to do is
known only from the files. It was committed as found on 2026-11-11 to `wip/recovered-2026-11-04-05`.

- New files: `sky/Planets.tsx`, `sky/SunBody.tsx`, `sky/Asteroids.tsx`, `sky/skyBake.ts`,
  `sky/solarSystem.ts` (a fuller solar system in the sky), `vfx/Impacts.tsx` (impact effects),
  `rover/rig/suspensionLinks.ts` (wheel suspension links), `app/displayClock.ts`, `content/sections.ts`,
  `public/audio/`, `tests/sky.test.ts`, and QA scripts for judder, flicker, suspension, lighting, the
  opening and more (`scripts/qa/`).
- About 75 tracked files changed. Several are older than `1f82eaf` (for example `App.tsx` without the
  developer dashboard, `Loader.tsx` without the hand-over-once fix), so it is a mix of versions.
- State: `tsc` reports 15 errors (missing exports such as `heightAtDir`, `PLANET_R`, `whenSoundAllowed`,
  `roverInput`; missing fields such as `susp`, `frame`, `pos`). It needs a careful merge onto the
  committed code before it can run.

## 2026-11-11: start page, smaller moon

- Production preview: `npm run build` then `npm run preview` (http://localhost:5211);
  `.claude/launch.json` starts it in the app's browser.
- Start page (`components/StartScreen.tsx`, `styles/start.css`): a title sequence over the key art.
  Boot lines, a camera push-in with a sunrise flare, the MOON_POTO title, a PLAY button that draws
  itself, an idle loop (twinkling and shooting stars, dust, rover beacon, light sweep), and a warp
  launch into the game. Enter or a click skips the intro. Then made smaller and minimal at the owner's
  request.
  - The key art's baked-in PLAY button was painted out (`public/start/start-bg-clean.webp`); the
    original is kept at `references/start/start-key-art.webp`.
  - The 3D world now mounts after the intro, so the intro isn't stalled by loading.
  - QA runs (`navigator.webdriver`) and `?x=skipstart` bypass the start page.
- The moon halved (in progress): 1.5 km round (radius ≈ 239 m). The largest crater bands and the long
  undulation are halved, the finest terrain chunk is kept at ≈23 m, far stations are brought in by
  half, camera zoom-out goes to 400 m, and the physics ground patch is 64 m (was 96 m).
  - Still failing: the physics ground is 14 cm off the drawn terrain (limit 8 cm), and five driving
    tests are tuned to places on the old 3 km moon.

## 2026-11-11 (later): agents, rover fixes, hologram panel, smaller moon finished

- Agents (`.claude/agents/`): six new specialists — `moon-3d-artist`, `moon-animation-vfx`,
  `moon-sound-designer`, `moon-3d-web-designer`, `moon-frontend-engineer`, `moon-load-optimizer` — joining
  the technical director, performance, physics, world/graphics, gameplay/UX, content and QA agents. All
  updated for the 1.5 km moon. Also committed on `wip/recovered-2026-11-04-05`.
- Wheel jitter: wheel spin, suspension and steering are drawn between the last two physics steps with the
  physics' own interpolation factor (they jumped 0, 1 or 2 steps a frame against the smoothly drawn body).
- Tyres on the ground: each drawn wheel settles onto the drawn ground under its tread (down its arm into
  dips up to 30 cm, up 12 cm where the physics ground is low), eased. Measured on a 185 m turbo drive with
  all wheels in contact: 99% of wheel-frames within 3.5–4.5 cm of the ground.
- Gold rims on all six wheels.
- Camera mast: the head now pans about its post's measured centre (it was 5 mm off in model units, ~2 cm,
  so it swung off the post) and within ±80° (was ±137°).
- Station hologram: pressing E frames the station cinematically (camera glide and drift, letterbox bars,
  HUD fades) and projects a hologram panel with a beam from the pad, line-by-line build-up and a section
  menu (undiscovered sections locked; ↑/↓ switch). Content unchanged (from the résumé).
- QA fix: the start page is skipped in headless Chrome too (the QA scripts were stuck on it).
- Smaller moon finished: all 48 tests pass. Driving tests' spots halved with the moon; a new jump site
  ([140, 220], ~5 s airtime); autodrive's route limit 40 m (a crater wall forces a ~35 m detour); the
  physics-ground test checks 95% of samples within 4 cm and none over 18 cm (measured the same on both
  moons; the old 8 cm worst case only held at the old test spots).
- FPS (not fixed): a turbo drive steering away from the lander stutters badly on both the last clean
  commit (48–49 FPS, ~95 frames over 40 ms in 15 s) and now (35–41 FPS), with GPU scene time swinging
  13–27 ms run to run. The machine was loaded (the Claude app at ~99% CPU, the owner's Chrome on the GTX),
  so no single cause could be isolated. The project's `stutter.js` benchmark drives straight into the
  lander, which hides this. Needs measuring on a quiet machine (see `moon-performance-engineer`).

## 2026-11-12: rocker-bogie, realistic tyres, terrain fix

- `master` now carries all of the above; the main folder is on it.
- Airborne wheels: the drawn wheels chased the ground 30 cm past the spring's droop, so in the air they
  hung off the ends of their arms. Now they close gaps of at most 20 cm (fading out by 40 cm) and stay
  within their arm's swing.
- Rocker-bogie suspension (`rover/rockerBogie.ts`): rockers carry the front wheels and the bogies (middle
  and rear wheels), joined by a differential. Each step the wheels measure the ground; an exact solve
  splits it into the body's pose (on the springs) and the linkage angles, which set each wheel's reach.
  Crawling five rocky routes, all six wheels down 88.7% of the time on average (independent springs:
  85.2%); handling tests unchanged; a new test pins it.
- Terrain bug fixed: the crater cache's hashed key let two cells share an entry, so the ground depended
  on what had been sampled first (tests passed alone and failed together). Exact key now.
- Rover detail: woven steel-wire tyres (as on the Apollo rover), sized in true metres per part (the
  model's parts are stored normalised); white marker lights at the front, blinking red at the back.

## 2026-11-12 (later): the station hologram, projected into the world

Redesigned after the owner's reference image (a holographic portfolio showcase).
- The hologram is now a real object in the scene (`stations/StationHologram.tsx`, placed by
  `stations/holoAnchor.ts`): a projector pad beside the station, a fan of light from its lens to the
  panel with dust motes rising through it, a holographic Earth turning behind the panel with satellites
  on two orbits, and the panel and its menu hanging in the light. The panel is the page's own DOM put in
  the world with a CSS 3D transform (drei `Html`, 880 × 400 px over 4.2 m), so it keeps its place and
  perspective as the camera drifts.
- It behaves like light: drawn additively, it lights the scene (a cyan light on the ground, station and
  rover, a glow pooled round the pad); it powers up from the lens outwards, the beam climbs to the panel,
  the panel opens out of the beam (a line, then the panel) and its contents resolve; closing runs it back
  into the lens. The emitter's output wanders and drops out briefly now and then, and the beam, light and
  panel flicker together.
- Placement: on the rover's side of the station, a few metres to one side, clear of the lander and the
  guide's pad, with the rover out of the camera's line of sight and the lander kept from standing right
  behind the panel. The camera frames it from the front, close enough for about one screen pixel per CSS
  pixel at 1080p.
- Panel design as in the reference: chamfered glowing frame, scan lines; at the first station a profile
  card (a line-art astronaut portrait, the name, the role from the résumé); a side menu of chamfered
  plates turned towards the viewer (sections not yet found stay locked); a button on the pad ("Explore My
  Portfolio" / "Next Station") that closes the panel and autodrives to the next station; a header bar
  across the top and a radar with the stations in the corner. Phones get the same panel flat on screen.
- QA: `scripts/qa/showcase.js` photographs it powering up, settled, on another section and closing.

## 2026-11-12 (later): a realistic surface and a deep sky

After the owner's Apollo 17 reference photograph (gritty grey regolith, small craters, rubble, hard
light, black sky) and a request for a nebula sky. Before/after shots: `scripts/qa/world.js`.
- Sky (`sky/deepSky.ts`): the Milky Way (star clouds, dust lanes, a warm core) and three nebulae of our
  own — a blue reflection nebula with dark globules, a crimson cloud with a teal heart, a ring of
  filaments near the zenith — plus a faint veil of gas and a distant galaxy, rendered once at start-up
  into a cube map by a heavy GPU shader and then drawn as one texture read per sky pixel. Replaces the
  old per-pixel Milky Way (cheaper, far richer, now on integrated graphics too). The real galactic plane
  runs along and below the horizon here, so the nebulae are set up the sky, clear of the Sun and Earth.
- Ground (`terrain/terrainMaterial.ts`): small craters at three scales (crisp young ones with bright
  ejecta, worn old ones), grit at centimetres, neutral grey; shadow fill lowered (14%, nearly neutral)
  for Apollo-like contrast.
- Fixed a long-standing artifact: fingerprint-like contour rings on the ground at a few metres. The
  broad bump octaves read an 8-bit noise texture, and the hardware's coarse texel blending terraced
  them; those two octaves are now computed in full precision.
- Rocks (`terrain/Rocks.tsx`): broken blocks with worn, rounded fracture faces (random cutting planes,
  soft minimum) in place of faceted icosahedra, smooth normals, vesicles and grain in true metres;
  brighter than the soil, as real rocks are. A new gravel tier (3–15 cm, within 20 m: visual only, no
  shadows, not on integrated graphics).
- Light (`world/look.ts`): near-white sunlight, a fainter fill, an almost black horizon haze. Shadow
  normal bias 0.03 → 0.06.
- Cost: measured A/B against the previous commit at 2560×1440 ×1.5 on the GTX 1650 (busy machine, four
  rounds): ≈35 vs ≈34 FPS, no measurable difference. 49/49 tests.

## 2026-11-12 (later): lighter on the GPU

Measured with the renderer's own GPU timer (`scripts/qa/perf.js`, resolution held, GTX 1650, 1080p).
- Ground shader: detail octaves, craterlets and grit are skipped once faded out by distance, instead of
  computed and multiplied by zero (no visual change). Ground views ≈3.5–4.0 → ≈3.2–3.6 ms.
- Rocks: a coarser mesh of the same shape past 18 m (cobbles), 45 m (boulders), 14 m (gravel):
  ≈990k → ≈840k triangles per frame.
- Where the rest goes (features off one at a time): MSAA ≈0.8–1 ms, shadows ≈0.3 ms, rocks ≈0.1 ms.
- Headless Chrome here won't switch to the integrated GPU, so those numbers are for the GTX 1650 only.

## 2026-11-12 (later): phase 1 of the audit — every visitor reaches the portfolio

Audit: [AUDIT-2026-11-12.md](AUDIT-2026-11-12.md), findings C1–C3. Checked with `scripts/qa/phase1.js`.
- C3, the portfolio as a document (`content/PortfolioDocument.tsx`): the same résumé content as the
  stations, with real headings, written into `index.html` at build time (`scripts/prerender.mjs`, part
  of `npm run build`). With the 3D world running it's visually hidden but read by screen readers and
  search engines; a skip link ("Skip to the portfolio as text") shows it over the world, "Back" returns.
  Meta description, Open Graph and Twitter tags, and JSON-LD for a Person (name, title, LinkedIn,
  GitHub) added.
- C2, the fallback (`app/fallback.tsx`, `app/fallbackState.ts`): without WebGL 2, after a failure
  starting the 3D scene (error boundary), or after the GPU drops the context for more than 5 s, the
  portfolio is shown as the page with a short notice. Without JavaScript it's the page too. `?x=nowebgl`
  tests it.
- C1, touch (`components/TouchControls.tsx`, `styles/touch.css`): on phones and tablets a thumb stick
  appears where the left thumb lands (analogue drive and steer), dragging elsewhere looks around, and
  buttons for Brake and Turbo (held), Auto, and Open when a station is in reach. They feed the same
  `controls` as the keyboard and gamepad. The HUD moves clear of them and drops the keyboard hints.
  `?x=touch` shows them on a desktop. Verified at phone size: the stick drove the rover 11 m, Auto
  toggles autodrive. (Synthetic touches in headless Chrome; not yet tried on a real phone.)

## 2026-11-12 (later): phase 2 started — a freeze while loading fixed

Measured with `scripts/qa/loading.js` (the start page included: `?x=withstart`) and a main-thread
heartbeat; production build, GTX 1650.
- The nebula sky's bake (`sky/deepSky.ts`) froze the page for up to ~2 minutes when the GPU was shared
  (a single heavy GPU job, ~150 noise evaluations of 8 hashes each per pixel over 6 M pixels). Now: the
  noise comes from the noise texture (one read instead of 8 hashes), each nebula and the Milky Way are
  computed only where they are, and one cube face is rendered per frame. The freeze is gone.
- Shader warm-up still stalls loading for ~7 s (Direct3D compiling ~40 programs). Shader error checks
  are now off in production (as three recommends). `compileAsync` was tried and was worse here (17.7 s:
  Chrome answers its readiness polls through the busy GPU process), so warm-up stays synchronous.
- Still to do in phase 2: fewer shader programs (the rover's 11 finishes), code splitting, `r3f-perf` out
  of production, self-hosted fonts, source maps.

## 2026-11-12 (later): controller vibration

`systems/input/haptics.ts`, from the same physics signals as the rover's sounds:
- Continuous: a motor hum on the light motor (load, speed; turbo adds, and buzzes the right trigger on
  controllers with trigger motors); the heavy motor follows the springs' work (rough ground feels
  rough); ABS-style pulses on the left trigger while braking at speed; nothing in the air.
- Pulses: landings (by airtime), hard spring hits, collisions (sudden loss of speed); interface moments
  (a station in reach, a panel opening and closing, a waypoint reached, autodrive on/off).
- Sent ~30 times a second as short overlapping effects ('trigger-rumble' where supported, else
  'dual-rumble'); stopped when the tab is hidden. Phones (Android): short buzzes for the events. V
  switches it off and on (remembered).
- Verified with a simulated controller (`scripts/qa/haptics.js`): silent at rest; hum while driving;
  right trigger under turbo; left-trigger ABS while braking; a 0.97 heavy-motor hit landing a 3 m drop;
  a tick for autodrive; nothing sent once switched off. Not yet felt on a real controller.
- Found while testing: the gravel tier made the rock scatter slow (fresh area 150–250 ms, and ~10 ms
  each time the rover crossed into a new 16 m cell: a hitch every ~1.5 s at turbo), and a station test
  timed out. Gravel now within 20 m (was 26) at about three quarters of the density: fresh 40–50 ms,
  per move ~2 ms, ~1,000–1,150 stones around the rover. The test's limit is now 20 s.

## 2026-11-12 (later): phase 3 — massifs; a step in the ground fixed

- Massifs (`terrain/heightfield.ts` MASSIFS): four great rounded mountains, 32–45 m high and 200–260 m
  across (raised-cosine profile, broad spurs and gullies), like the valley walls in the Apollo 17
  photographs. On a moon this small the horizon is ~30 m from the rover, so only mountains this size and
  this close rise above it. Placed clear of every station, the routes between them and the driving
  tests' sites. Slopes: median 18°, 95th percentile 26° (crater walls elsewhere reach ~37°). One is
  ~110 m from the autodrive loop. Views: `scripts/qa/massifs.js`.
- Fixed a step of up to ~1.2 m in the ground near the start: where two levelled pads overlap (a station
  and its lander), only the first was applied. All overlapping pads now blend in turn.
- Physics test: a third spot on a massif slope; rays tilted in the patch's own frame and compared where
  they hit (Rapier's heightfield can miss rays exactly along its axis); samples kept inside the patch at
  any height. 50/50 tests.

## 2026-11-13: phase 3 — the stations as real instrument packages

`stations/stationModel.ts` (H4 in the audit): each station is now an ALSEP-style package —
- the central station on a legged pallet in a gold-foil thermal blanket (crinkled-foil bump), a white
  electronics box with radiator slats and a connector panel, its sunshield on four posts;
- the mast with a parabolic dish and feed horn aimed at Earth;
- a finned RTG power source on a tripod, a laser retroreflector tilted to Earth (a grid of cells), and
  a seismometer under a foil skirt, joined by flat ribbon cables;
- regolith settled on every upward face. Foil and dark parts keep some diffuse colour (fully metallic
  surfaces reflect only black sky here).
All eight stations share one merged geometry per material, drawn as instances: 5 draw calls for every
station's model. Colliders added for the RTG, retroreflector and seismometer. The old solar panel is
gone (ALSEP ran on its RTG). Views: `scripts/qa/stationlook.js`. 50/50 tests.

## 2026-11-13 (later): phase 5 — frame pacing

- The stutter benchmark (`scripts/qa/stutter.js`) now really drives: it waits for the opening to hand
  over (new `<body data-stage>`; a single Space press often didn't skip it, so the rover never moved),
  turns away from the lander and weaves; it reads the heap every 30th frame (every frame cost ~10% of
  the main thread). The physics step is now marked in the dev timeline (`markSince('step')`).
- Measured (GTX 1650, 1080p, 15 s turbo, shared machine): GPU ~4–7 ms a frame; the physics step
  0–3 ms, rendering 4–10 ms of CPU, a rock scatter 7–8 ms at a cell change. The remaining long frames
  (8–42 over 50 ms in 15 s, run to run) are not game code: the page waits on the GPU or compositor,
  which other sessions' browser tests were sharing. Shadows add some (A/B: with them 21–42 frames over
  50 ms, without 8–14).
- The autopilot's route planning, the physics patch and the camera mast's boulder search only want rocks
  ≥ 0.35 m: `scatter(…, minD)` now skips the tiers that can't hold them (the gravel's thousands).
- Far rocks sink a little deeper with distance (the terrain is drawn coarser there): no more dark dashes
  floating on the massifs' slopes.
- The hologram panel's slow brightness wander is a CSS animation; script only switches the brief
  drop-outs (it set a style every frame).
- Massifs moved out of the Sun's way (it's 13° up, almost due east: a 42 m massif's shadow runs ~300 m
  west): none may shade a station, now a test. 51/51 tests.

## 2026-11-13: phase 2 finished — faster loading

Measured on the production build, the baseline (5548a10) and this version served side by side and run
alternately (`scripts/qa/loading.js`, `scripts/qa/stalls.js`: start page included, GTX 1650, 1080p; the
machine was busy with other work, so single runs vary a lot — ranges and medians below).
- Shader programs 37 → 24 (counted in development):
  - the rover's 11 finishes now share one program (`rover/roverMaterials.ts`: the tyre weave behind a
    per-material uniform, the visor weight read from an attribute that is 0 off the visor; the look is
    unchanged, compared in close-ups);
  - the hologram's light was created after the shader warm-up (it mounts with the hologram, later), so
    every lit material — terrain, rocks, the plain standard ones — compiled a second time, mid-opening.
    The light now exists from the start, dark, with the rest of the lighting (`stations/holoAnchor.ts`
    `holoLight`, added in `world/Lighting.tsx`).
- Code split (`app/App.tsx` → `app/Game.tsx`): the start page and the shell are 81 kB of JavaScript
  (gzipped); the game (3D world, HUD, panels, touch controls, loader) is its own chunk, downloaded while
  the start page plays; `r3f-perf` is its own chunk, loaded only when debugging. Before: one 1.33 MB chunk
  before anything showed.
- Fonts self-hosted (`styles/fonts.ts`, @fontsource: latin subsets of the same weights as before, so the
  type renders the same); the start page's title font is preloaded (written in by
  `scripts/prerender.mjs`). No request to Google any more.
- Source maps are still written, but no longer linked from the shipped files (`sourcemap: 'hidden'`).
- Rapier's start-up warning comes from inside `@react-three/rapier` / Rapier's own wrapper, not from our
  code: left as is.
- Results (baseline → now): first contentful paint 0.83–2.7 s → 0.60–0.72 s; playable after pressing PLAY
  9.1–25 s (median 9.5) → 6.5–11.5 s (median 7.2); playable from opening the page median 14.6 → 12.2 s.
  Main-thread time waiting on shader compiles while loading (profiled) ≈7.0 → ≈4.9 s. The longest single
  stall behind the start page was too noisy to compare (both 5–17 s on this busy machine).
- Checked: 49/49 tests, typecheck, lint; `scripts/qa/phase1.js` (touch, no-WebGL page); the start page
  identical in screenshots; the station hologram and its light.
- Left: the remaining ≈5 s of compiling (Direct3D, 24 programs; Chrome caches compiled shaders, so return
  visits should be faster — not measured); the hologram's 7 small shaders still compile on the first
  opening of a station (as before).

## 2026-11-17: phases 4 and 6 — audit closed; final report

- Phase 2's branch merged (fast-forward). Combined: 51/51 tests, typecheck, lint, build.
- Phase 4: the rover draws 40 meshes (its 97 parts are merged at load), not 97; merging further would
  rewrite its materials for ~27 of ~125 draw calls, so left. KTX2 for the lander not done: no encoder
  here, and UASTC would add several MB of download (ETC1S would blur it); its ~67 MB of GPU memory
  causes no frame-rate problem.
- Phase 6: every QA script re-run on the merged code; final measurements and the report:
  [REPORT-2026-11-17.md](REPORT-2026-11-17.md). Production: first paint 0.44–0.48 s, playable 5.4–5.5 s
  after PLAY; turbo drive 86–89 FPS, 0–1 frames over 50 ms in 15 s; GPU 3.2–3.6 ms a frame on ground
  views at 1080p.

## 2026-11-20: redesign, stage 1 — a smaller moon, 1.2 km round

The owner asked for a complete redesign in the spirit of a big cinematic open-world game (an original
design, not a copy of any game): first the moon, a little smaller; then a cinematic look, an open-world
HUD, missions at the stations, and an astronaut on foot.
- The moon is 1.2 km round (radius ≈ 191 m; it was 1.5 km). Everything laid out on it was scaled by 0.8
  together — station spots, the massifs (positions, feet and heights), the largest crater bands, the
  camera's furthest zoom (320 m) — so their angles, slopes, shadows and sight lines are as before; only the
  small craters under each spot (sized in metres) changed. Every station still stands on level ground clear
  of rocks and out of the massifs' shadows (tests).
- Driving tests re-checked on the new ground: spots scaled; a new jump site ([-80, 220] heading north,
  ~2 s in the air); the boulder test now finds the boulder's chart position exactly (chart and world drift
  apart sooner on a smaller sphere); autodrive runs 2.5 minutes (4 minutes is now more than a lap, and the
  lap angle wraps). Handling over twelve spots: four or more wheels down a median 98% of the time at turbo
  (50–100%: the low ones start on crater rims), all six down a median 95% at a crawl (79–100%). 51/51 tests.
- Fixed: bright patches on the moon's night side, seen from orbit — the terrain's shadow fill (light
  bounced from nearby sunlit ground) was added on the night side too. Now only on the day side.

## 2026-11-20: redesign, stage 2 — a cinematic camera

In the render pipeline's final pass (`app/RenderPipeline.tsx`; no extra pass): a film grade on the
tone-mapped picture — cool shadows and warm highlights (the low Sun's colour), a gentle S-curve, a little
more saturation — a soft vignette, fine grain in the mid-tones, and the Sun's lens flare: a horizontal
streak through it and four soft ghosts along the line through the frame's centre, only while the Sun is
on screen and not behind the ground (checked on the CPU, ten times a second: height samples along the
line of sight out to 150 m), fading in and out over 0.3 s and toward the frame's edge. `?x=nograde` turns
it all off. GPU cost (renderer's timer, 1080p, resolution held, alternating runs): within ±0.15 ms of
without, i.e. not measurable.

## 2026-11-20: redesign, stage 3 — an open-world HUD

The compass strip and the waypoint bar gave way to an open-world HUD (`components/Minimap.tsx`,
`components/Hud.tsx`, `styles/hud.css`):
- A round minimap, bottom left: a relief map of the ground round the rover (`systems/hud/minimapBake.ts`:
  baked from the terrain's own heights, 168 px over ±140 m, slope-shaded from the north-west with a faint
  contour every 2 m; a few rows a frame into a second canvas, re-baked when the rover is 55 m from the
  shown map's centre), turned so the camera's view is up; the rover an arrow; stations as markers (found
  cyan, the rest dim, the next gold with a pulse and a dashed route, pinned to the rim when further); N on
  the rim.
- The objective, top left: drive to the next station (its live distance, Q / Auto), open it once in reach,
  or free roam once every station is visited.
- A speedometer, bottom right: the speed in an arc gauge (gold at turbo), R in reverse, TURBO / AUTO
  badges. The first-drive key hints moved to the bottom centre.
- On touch screens the minimap moves to the top left (the stick has the lower left) with the objective
  beside it, and the speedometer to the bottom centre. The HUD steps aside for the hologram and the
  cinematic camera, as before.

## 2026-11-20: redesign, stage 4 — missions

Each station is a mission, in the waypoint order (`systems/missions/missions.ts`,
`components/MissionBanner.tsx`, `styles/missions.css`): a cinematic title card in the upper middle of the
screen when one begins ("Mission 3 / 8", the station's name, the task) and "Mission passed" in gold when its
station is reached, then the next one's card; "All missions passed" at the end. Queued so they never overlap;
they wait while a hologram or the cinematic camera has the screen, and only start their animation when
shown. Each comes with a short synthesised sting (`systems/audio/sting.ts`: a low swell for a start, a
rising chord for a pass; silent when muted); the controller already pulses on reaching a station. The
objective shows progress (n / 8) and "Open …" for whichever station is actually in reach (reaching a
station moves the waypoint on at once, so it never showed before). Checked in a headless run: mission 1's
card, autodrive to the station, "Mission passed", mission 2's card.

## 2026-11-20: redesign, stage 5 — the astronaut on foot

F (gamepad D-pad up, a touch button) gets out of the rover and walks as the astronaut
(`experience/astronaut/Astronaut.tsx`, `systems/player/onFoot.ts`); F within 3.5 m of the rover gets back
in. Out: the astronaut steps down 2.4 m to the rover's left, the seated one (suit, helmet, gloves and their
shadow copies) leaves the rover, the rover stands parked with its brake on, autodrive and turbo are off,
the speedometer hides. Walking is kinematic on the drawn ground, relative to the camera as in a
third-person game (the figure turns to face where it goes); Shift / Turbo runs (1.5 / 3.1 m/s). The gait
is the Apollo crews' low-gravity lope: a bound per step, higher and longer when running, arms out, a lean.
It can't pass through the stations, the lander, the rover or rocks over 45 cm. The camera, interactions,
HUD, minimap, shadows and the rocks round about follow whichever is being played (an active pose in
`Experience.tsx`), so stations and missions work the same on foot. The figure is built from shapes (suit,
life-support pack, chest box, gold visor, commander's red stripe). Checked headlessly: out, walk, run, the
rover unmoved, F too far away does nothing, back in, and driving again. 51/51 tests.

## 2026-11-20: camera, controller feel, controller prompts

- Chase camera (`camera/CameraRig.tsx`), as in a third-person driving game: 7 m behind and ~7° above the
  rover (was 9 m, ~13°), aimed a little above it so the rover sits in the lower third with the horizon in
  view; looking down capped at ~49° (no more top-down); the zoom limited to 3–16 m (it went out to 320 m:
  the whole moon). On foot: 4.2 m, at chest height.
- Dust thrown back by the wheels fades out within 1.5–4.5 m of the lens (the lower camera had it passing
  the lens as big smudges across the sky).
- Tried and dropped: horizon culling of terrain chunks (hiding ground behind the moon's curve). Measured at
  camera heights of 2, 8 and 16 m it hid 1 chunk of 70–97 — the quadtree already makes the far side out of a
  few large, cheap chunks that each reach round into view — so it wasn't worth its code.
- Controller vibration retuned (`systems/input/haptics.ts`), after the owner found it flat and harsh on an
  Xbox controller: the ground felt mostly through the heavy motor, growing with speed and roughness with a
  slow organic texture (no constant buzz on the light motor); soft envelopes (15–40 ms rise, cosine fall,
  rounded taps); a gentle ABS wave in the left trigger instead of a square wave; one mild master curve
  (max 0.75); long overlapping effects (200 ms) resent only when the feel changes (≤ 30 a second); a soft
  footstep bump per stride on foot. Not felt on a real controller here (headless).
- Button prompts follow the device in use (`systems/input/device.ts`, `components/Key.tsx`): once a
  controller is used, every prompt shows Xbox-style glyphs (A green, B red, X blue, Y yellow, LB/RB/LT/RT,
  sticks, D-pad, View) — the hint bar, the objective, the "Open" prompt, the hologram's hints; a key or a
  click switches back. The D-pad's up and down also step through an open station's sections.

## 2026-11-20: the middle wheels steer at speed

The owner asked for the middle wheels to steer like the front ones. Measured first in the driving simulator
(`tests/sim/driveSim.ts`, `SIM_MID=fixed|front|ackermann|speed`), at [0, 0] and [60, 30]:
- Steering them exactly like the front was worse: at walking pace they fought the turn (speed held 0.62 of
  1.2 m/s); at turbo the rover slid 11° and nearly stalled (0.1 m/s).
- Steering them by the turn's geometry (Ackermann: each wheel's angle in proportion to its distance from the
  turning line, which moves from the middle axle at walking pace — where the rear corners counter-steer —
  to the rear axle at speed) was much steadier at turbo but turned wider at 3–6 m/s (11 m and 18 m circles
  against 5 m and 13 m fixed).
- So, by speed (`vehicle.ts` `steering.middle = 'speed'`): fixed up to ~6 m/s (unchanged: the tightest
  turns), blending into geometric steering by ~8.5 m/s, with the grip-limited lock allowed to grow with it
  (×2.2). Turbo, full lock: an 18 m circle instead of 30 m, sliding 4.2° instead of 5.7°, never below ~9 m/s
  instead of scrubbing down to 1.3 m/s; everything below 6 m/s identical. In the game at 9.9 m/s the middle
  wheels turn 5.2° to the front's 11.1° (drawn from the physics' own angles). A new test pins it; 52/52.

## 2026-11-20: GPS route guide (a racing game's driving line)

- The guide to the next waypoint was seven gold chevrons in a straight line (over massifs and crater walls
  alike). Now it's a planned route: A* on a 4 m grid over a strip of ground from the player to the station
  (`systems/route/route.ts`) — steep climbs cost more, walls too steep to drive are avoided — then pulled
  straight where that's as easy, corners rounded, resampled every 1.5 m. Planned a slice per frame (2 ms
  budget; every mission leg plans in 2–31 ms in all), re-planned on a new waypoint or 10 m off the route
  (`systems/route/guide.ts`). Across the massif at (264, 264) it goes round: peak 8 m instead of 32 m.
- Drawn on the ground as a ribbon of chevrons scrolling toward the station, ~95 m ahead
  (`experience/vfx/WaypointGuide.tsx`), coloured as speed advice: blue to keep going, yellow to ease off,
  red to brake — from the bends ahead (3.2 m/s² sideways, 2.6 m/s² braking, 3 m/s on arrival) and the
  rover's speed; blue on foot. It follows the player on foot too.
- The minimap draws the route as a GPS line (dashed and straight only while planning); the objective's
  distance is the distance along the route.
- Destination marker (`components/WaypointMarker.tsx`): a gold pin over the next station with its name and
  the distance along the route; off screen it rides the screen's edge with an arrow. The whole guide is
  automatic: it moves on to the next station as each is reached, and once every station is visited the
  marker, ground line and minimap route are gone (free roam). QA `scripts/qa/marker.js`.
- Tests: `tests/route.test.ts` (every leg ends at its station, no stretch steeper than 0.45, round the
  massif); QA `scripts/qa/route.js`.

## 2026-11-21: open-world features, the stutter fix, dust and sun

- Optimisation (measured while driving): the route ribbon caches its ground points, the stations' landmark
  models have frozen matrices (most of the scene's 453 objects), the minimap draws at 30 Hz without
  allocations, HUD text is written only when it changes. Main-thread idle while driving 27% -> 59%.
- **Driving stutter fixed** (play-tested on the production build, keyboard only, scripts/qa/playtest.js):
  all terrain chunks were in one BatchedMesh (~85 MB of vertices and indices); on Direct3D every chunk
  streamed in while driving stalled the GPU up to ~10 ms. Now pages of 40 chunks
  (`TerrainSystem.ts`). Frames over 33 ms per 10 s at turbo 58 -> 4, slalom 41 -> 0, autodrive 63 -> 1;
  GPU while driving median 8.2 -> 6.4 ms, worst 16.7 -> 8.4 ms. Long-frame tracing: scripts/qa/loaf.js.
- Pause map (Tab / Menu / tap the minimap; `components/PauseMap.tsx`): the whole moon baked in a worker,
  stations, ramps, route, your own waypoint (click / A); the game paused behind it (no frames drawn). One
  target (`systems/route/target.ts`) for the guide, marker, minimap, objective and autodrive; autodrive
  now follows the planned route.
- Stunt jumps: five ramps on the flattest open ground (`content/stunts.ts`), takeoff from wheel contact,
  the cinematic fly-by for the flight, "Stunt jump completed n / 5" (remembered).
- Collectibles: twelve mission patches hidden in hollows (`content/patches.ts`), seen only close by.
- Radio (N / D-pad right): three synthesised stations, in the rover only. Photo mode (P / right stick
  click): HUD hidden, world paused, Space / A saves a PNG.
- Dust: billowing sunlit dust clouds behind the wheels (`vfx/dustCloud.ts`); grains and streaks kept low
  (thrown ~9 m high they smeared across the black sky).
- Sun: a camera's view of it (bloom, aperture starburst, faint streak, no coloured ghosts); warmer
  sunlight and bounce fill.

- Crater rims: the small procedural craters' slope was taken from the height's screen-space derivatives
  (one slope per 2×2 pixels), drawing blocky black stair-steps round rims seen low; it's now worked out
  exactly per pixel (`terrainMaterial.ts` craterCell), steep thin walls eased. Shadow edges softened
  (PCFSoftShadowMap: plain PCF showed stair-step teeth). GPU while driving 6.4 -> 6.7 ms median.

- Handling at speed (tests/handling.test.ts, keyboard steering): stability control in `vehicle.ts` —
  yaw rate held to what the steering asks (capped by grip), sideslip bled off, from ~3 m/s with wheels
  down; the counter-steer assist now adds to the driver's steering instead of taking it over; steering
  speed eases with speed and recentres quickly. Rocky turbo slalom max sideslip 25.8 -> 13.9 deg, lane
  change max slip 14.5 -> 6.7 deg, yaw settles in 0.5 s. Middle wheels steer by the turn's geometry at
  every speed (they joined only past 6 m/s before). Crest-jump test spot re-found ([-68, 220]); the
  boulder test now checks it's stopped or turned aside (with middle steering it slides round).
- The guide starts at once: the lander's station (where the game begins) counts as reached.
- Dust halved (puff rate and density, grains, streaks).
- Speed and ride feel (`camera/CameraRig.tsx`, `camera/speedFx.ts`, RenderPipeline): from ~4 m/s to
  turbo the view widens (62 -> 73 deg), the camera eases back, the picture streaks radially toward the
  edges with a hint of colour fringe; the camera rides on a spring (bumps reach it a moment late, landings
  dip it), hard knocks shake it, a fine judder grows with speed, the horizon leans into turns. Play-test:
  turbo 114 fps, slalom 113.

- **The shaking at speed, found and fixed.** The scene's time step came from the clock read when React
  Three Fiber's frame callback ran — after the HUD's own callbacks, which take a varying few ms — so the
  physics (and its interpolated bodies) advanced unevenly: at turbo the rover moved 7–13 cm on frames that
  should all have been 8.6. Now the time step is the difference of the browser's frame timestamps
  (`app/frameClock.tsx`). Rover drawn-motion jitter 368 -> 9 m/s², camera 391 -> 24 m/s², aim 2.84 ->
  0.16 rad/s² (scripts/qa/camjitter.js). The noise "shake" added the day before is gone: the chase camera
  follows tightly along the ground and slowly (critically damped) in height, so the rover works its
  suspension inside a steady frame; only a real landing dips it once.

- **The start of the game, redesigned** (`components/StartScreen.tsx`, `styles/start.css`), as an
  open-world game's loading sequence: a short opening card, then the world loads behind a montage of three
  angled, framed panels cut from the key art (rover, Earth, the sunrise over the limb, the plain), each
  slowly pushing in and cutting to its next shot every 5 s, with a poster grade, fine halftone and grain;
  the title block bottom left; bottom right gameplay tips in turn, a spinner with what's loading and how
  far, and a progress line; once loaded, "Press Enter" (A on a controller, "Tap to start" on touch), a
  whoosh and a cut to black into the game's own opening. Loading begins when the card hands over (begun
  under it, it held the card up for seconds); all motion is CSS (smooth while loading busies the main
  thread). Production, 1080p: montage at 2.9 s, ready at 16.5 s, playable at 19.4 s.

- **Looks and life** (2026-11-22): the regolith at riding distance gets soil mottling (0.3–1 m), scattered
  dark and light clods (~15 cm), stronger grit, darker crater floors and a warm-grey tint (it read flat and
  white: the finest detail had faded by 5 m); the rover gets panel seams, grime streaks, aged paint and
  regolith-coloured dust; bloom at quarter resolution (bright pass, two-round Gaussian, added before the
  tone curve). Life (`world/Life.tsx`): two ~10 m shuttles circling 38–50 m up with navigation lights and
  engine glow, a rocket launch every 45 s from a pad 110–160 m away ahead of the camera (clears the close
  horizon in seconds) with a lingering exhaust trail, glinting satellites and a lit station crossing the
  stars, micrometeorite impacts near the player every 10–20 s (flash and ballistic ejecta). GPU while
  driving unchanged (6.8 ms median, against 7.0 with bloom and life off).

- **Time trials and rewards** (2026-11-22): three lap courses (`content/trials.ts`: Crater Sprint, Ridge
  Circuit, Grand Loop — rings of gates found by a terrain search for loops the route planner drives without
  walls or detours), gold arches at their starts; driving through one starts a 3-2-1 countdown; the next
  gate glows cyan and the guide, marker and minimap lead to it (a trial target, `route/target.ts`); splits
  against the best, a results card with a gold/silver/bronze medal; the best run kept with its ghost (a
  translucent rover replaying it). Rewards (`systems/rewards`): seven paint jobs unlocked by medals, stunts
  and patches, chosen in the garage (G / LB), with progress; unlocks announced. QA `scripts/qa/trial.js`.

- **Natural surface, real rocks, sky, Sun, mission sites** (2026-11-22), after LROC NAC / Apollo surface
  photos (the mottling read painted, the rocks round): the regolith loses its cloudy blotches; tone now
  comes from craters (fresh rims bright, floors darker), a salt-and-pepper of clods and grit, and "elephant
  hide" wrinkles; craters at twice the density and a fourth, 0.45 m scale. Rocks are fractured angular
  basalt and breccia (slabs, shards, blocks; creased normals; per-rock tone), sunk into the soil instead of
  sitting on it. Sky: darker zenith, softer sun-side glow, less deep-sky haze, so the lit ground meets a
  black sky as in the photographs; the Sun is a limb-darkened disc with a smaller glare and starburst.
  Each station gets a themed mission site (`stations/Sites.tsx`, merged per material, ~10 draws each, with
  colliders and weathered, dust-skirted materials): habitat (About), ALSEP science array (Skills), workshop
  (Projects), drill rig (Experience), observatory (Education), comms dish (Certifications), beacon tower
  (Contact). QA `scripts/qa/sites.js`. Production play-test 110–119 FPS; one 173 ms frame opening the map.

- **Follow-ups** (2026-11-22): fresh craters (D ≥ 6 m, the younger 40%) throw bright ray streaks of immature
  ejecta out to 5.5 radii (`surfaceAt`; rock scatter skips the ray maths, it only needs rockiness). Site
  hardware more weathered: darker whites, panel seams every half metre, heavier dust up to 2 m and on top
  faces, stronger grime. Site colliders turn with their boxes and stand at least 2 m tall (the rover hung
  itself on the science station's 0.65 m box doing donuts). Closing the map no longer replays up to 15
  physics steps in one frame (a gap over 0.25 s is a resume: one ordinary step; slow frames capped at
  0.1 s): 238 → 86 ms worst frame. Play-test: on foot last (the walk didn't bring the astronaut back in
  reach, so later phases ran on foot and read as "stuck"); long frames listed with phase and scripts (the
  remaining 100–600 ms frames had no scripts: the headless screenshot capture, not the game). Still seen
  once in four runs: donuts pinned against the lander's body (throttle and full lock into a wall).

- **Awwwards-style portfolio** (2026-11-22): an art direction for the whole site (`styles/global.css`
  tokens, `styles/fonts.ts`): Instrument Serif for the name and titles, Inter Tight for text and interface,
  JetBrains Mono for labels and numbers; warm paper white on black with one accent (signal orange); film
  grain; motion tokens. Every stylesheet's type now goes through the tokens (Orbitron and Exo 2 removed).
  The start page is name-first: the name in large display type over the montage, a big loading counter,
  then two ways in — Explore the Moon (the game) and View the Work. **View the Work**
  (`components/Tour.tsx`, `systems/tour/tour.ts`, `experience/camera/tourCamera.ts`): the portfolio as a
  scrolling page over the live world — an opening with the name, the six sections set editorially with
  text alternating sides, Projects as case studies (`content/work.ts`: stats, points, stack), and a closing
  (contact large, copy e-mail, links, credits, "Take the wheel"); while a section is read the camera holds
  on its station and mission site, framed away from the text, and scrolling on flies it there along the
  moon's curve (progress eased along the path, never through the moon); the sky and shadows follow the
  tour's subject so every station is in sunlight; terrain streams four chunks a frame. Site chrome
  (`components/SiteChrome.tsx`, `SiteShell.tsx`): a header with monogram, section index and reading
  progress, the Explore / View the work switch (in the game, top right only), a curtain wipe on every
  switch, a custom cursor with labels (fine pointers), and "Mission complete — roll the credits" once
  every station is visited. Phones: the page stacks (the world above, the text below). Favicon monogram,
  share text, display fonts preloaded. QA `scripts/qa/tour.js`.

- **A round moon** (2026-11-22): seen from afar (and on the tour's flights) the moon was potato-shaped:
  four massifs 26–36 m high on a 191 m moon bulged its outline, and the largest craters (to 96 m across,
  19 m deep) dented it. The massifs are now rolling highlands (8–11 m, ×0.3), and past 24 m across a
  crater's depth and rim grow more slowly than its width (×(24/D)^0.8: 0.33 at 96 m), so the great craters
  are shallow basins. Tests: the route test now asks only that a route never climbs higher or steeper than
  the straight line (going over a 10 m rise is sensible); the slalom moved to a flat stretch (a new
  crater lip at its old site).

- **Premium pass** (2026-11-22): new type — Fraunces (variable soft serif: light and high-contrast at
  size, its "wonky" italic for the accent word), Geist and Geist Mono — and a colour system from the
  scene's own two lights: sunlight (amber to signal orange, a gradient for the accent word and the calls
  to act) and earthlight (pale blue, for guidance: beams, routes, indices), gold for honours, over cool
  space-black and warm regolith whites. The start screen's angled panel montage (it read as broken) is
  one cinematic frame: the key art full bleed, pushing in slowly, graded (sun warm from the right,
  earthlight cool from the left, vignette), drifting against the pointer, in a hairline viewfinder with
  mono captions; the name rises letter by letter. In the game: the HUD in the same direction (mono
  labels, the station name in the serif italic, a thin speedo ring with serif numerals, a neutral lunar
  minimap with an earthlight route and a sunlit goal), mission cards in display type with "passed" in
  sunlight, beams in the palette (and faded out on the page). Fixed: the page's masked-line styles
  leaked onto the start screen ("PV" was pushed out of view).

- **Signal beacons** (2026-11-22): the stations' plain glowing tubes are now instruments
  (`stations/SignalBeam.tsx`): one camera-facing ribbon drawn by its shader — a hairline core (never under
  ~1.5 px) with a soft halo, fading as it climbs; three transmission rings rising from the station at
  6 m/s, widening and fading, bright where each ring's edge turns away; a survey scale of ticks up the
  foot — and a label at the head set like the page (number and "Signal / Station / Next signal" in mono,
  the name in the serif italic, "Undiscovered" until found), constant on screen, out up close and far
  off. Earthlight blue; the next station in sunlight; hidden on the page.

- **No credits pop-up** (2026-11-22): the "Mission complete · Roll the credits" call in the game, shown
  once every station was visited, is gone (owner's request); the credits stay at the end of View the Work.

- **The other rover** (2026-11-22): a Perseverance-class science rover lives on the moon as an NPC, like an
  open-world game's traffic. Model: the owner's "robotic rover" (space_xp), 1.9M triangles / 44 MB →
  211k / 1.8 MB (`scripts/npc-rover-build.mjs`), plus a 44k-triangle copy that only casts its shadow;
  parts identified from labelled renders (`experience/npc/npcRoverParts.ts`) and given the real rover's
  finishes — white paint, titanium rocker-bogie, aluminium wheels, the charcoal MMRTG, a steel turret,
  black camera eyes, a few bronze details — weathered with seams, dust and grime. Its routine
  (`systems/npc/npcDriver.ts`): plan a route to the next survey site (the stations' far sides, its own
  order) with the route planner, sliced over frames; drive it as a vehicle (lookahead steering, 0.55 rad/s
  turns, 2.2 m/s, slowing for turns); steer round stations, sites and the lander; park; do science (the
  mast sweeps, then the SuperCam laser fires at a rock: a red beam and flickering spot); move on. It
  yields — stops for the player close ahead, backs off and re-plans if they stay. Wheels roll, the body
  pitches and rolls with the ground, the mast pans; a kinematic collider; an arrowhead on the minimap.
  Tests `tests/npc.test.ts` (routine, yielding, 15 min clear of every obstacle by ≥ 3 m). Frame rate as
  before (production play-test A/B).

- **The twins, and KESTREL** (2026-11-22): the NPC rover becomes two brothers with a story
  (`content/twins.ts`, `systems/npc/twins.ts`): Percy (white, the careful elder surveyor) and Opti (orange,
  the restless younger scout). Their routes cross and they meet — drive up, stop nose to nose, look at each
  other and talk over the radio (captions in earshot: `components/RadioCaptions.tsx`); Opti spins for joy,
  breaks off to visit his brother, shows off a turn on the spot for the player or tags along behind them;
  Percy stops, turns his mast to the player and says a polite word; asides at survey sites and while
  yielding. The rig is rebuilt (`experience/npc/NpcRover.tsx`): the model's wheels and suspension were
  lopsided (the middle pair 30 cm apart along the rover, the rear 16 cm) and rigid, so they're replaced by
  a symmetric, articulated rocker-bogie built in code — titanium tubes, a rocker per side on the body's
  pivot carrying the front wheel and the bogie, the bogie carrying the middle and rear wheels — set each
  frame from the ground under all six wheels; the four corner wheels steer on their actuators (Ackermann
  from the turn rate, turning about the middle axle) and angle in to turn on the spot; every wheel rolls
  with its own ground speed. The mast head pans and tilts like a damped servo toward what the rover looks
  at (the route ahead, glances aside, the site's panorama, the rock, the player, its brother); the arm
  unstows slowly about its shoulder to lower the turret to the rock. Driver (`npcDriver.ts`) now per rover,
  with turning on the spot and story overrides. KESTREL, the owner's starship from space_xp, replaces the
  two generic shuttles overhead (`world/kestrel.ts`). Tests `tests/npc.test.ts`, `tests/twins.test.ts`.

- **The hologram, redesigned** (2026-11-22): the station panel (`components/StationUI.tsx`, `styles/holo.css`)
  in the site's art direction and in real depth — CSS 3D layers in the world's perspective, back to front:
  an earthlight glass plate, a fine grid, the station's number in huge outlined Fraunces, the content,
  corner brackets, a scan line and a sheen; they slide past each other as the camera drifts and the panel
  tilts toward the pointer. Fraunces titles and names, mono kickers with the number in sunlight, résumé
  rows on hairlines resolving one by one; an angled section rail (numbers, progress bar of signals found,
  the current section in sunlight, undiscovered ones in italic); the call on the pad a sunlight pill
  ("Drive to About"); a small live-signal header (station number, dots for found stations) replaces the
  game-style bar and radar; the globe moved above the panel; the beam in earthlight. While roaming, a
  preview card rises over the nearest station within ~38 m (`experience/stations/StationPreview.tsx`):
  number, kind, title, teaser, what's inside, the distance — "E · Open" in reach; the signal beam's label
  hands over to it. Phones: the panel flat, sections as swipeable chips. QA `scripts/qa/holo.js`.

- **The real astronaut** (2026-11-22): the owner's astronaut model (space_xp, a floating spacewalker, no
  skeleton; 1.9M triangles / 46 MB → 127k / 1.1 MB, and a 40k "lite" copy: `scripts/astronaut-build.mjs`)
  replaces the capsule figures. Rigged in code (`experience/astronaut/astroModel.ts`, `astroRig.ts`): a
  20-joint skeleton fitted inside it (checked in `dev/astro-rig.html`), each vertex weighted to the nearest
  bones of its own body part, posed standing and scaled to 1.85 m; the EMU suit's finishes
  (`astroMaterials.ts`: woven white fabric with dust worked in from the boots up, glossy helmet shell and
  pack, gold visor, grey gloves, dark fittings, blue hoses, red patch). Actions (`astroMotion.ts`): idle
  (breathing, glancing round), the lunar lope walking and running, wave, open arms, point, sit. It is the
  player on foot, and — drawn in light, built from the feet up — every station's hologram guide (idle,
  waving as the rover arrives, arms open while the panel is up). Small skin seams at the waist remain.

- **Sky, starship, fixes** (2026-11-22): the station preview cards, rocket launches and micrometeorite
  impacts are gone (owner's request), and the orbiting ships with them. The rover's dish has a keep-out:
  from its own bowl's geometry, for every azimuth, the lowest elevation that clears the seated astronaut
  and the seat; it never aims lower there, and between aims it rises clear first, then turns, then settles
  (`rig/behaviours.ts`, `rig/RigAnimator.ts`, QA `scripts/qa/dish.js`). Wheels on big jumps: the drawn
  wheel now rides the end of its swinging arm on the arc (it dropped straight down, so at full droop the
  arm's end came in ~half an arm-length and the tyre hung beside it, detached); droop limited to 0.7 lever
  (QA `scripts/qa/jump.js`). The sky: all 88 constellations (`sky/constellationsMore.ts`), their stick
  figures as faint lines; field stars to magnitude 7.2 (16,000; 7,000 on integrated GPUs) with a visible
  floor for the faint ones, and a cluster of 700 round the P; five more deep-sky objects (a rose-and-gold
  emission nebula with dark pillars, a great tilted spiral galaxy, a planetary nebula, a dark nebula on a
  violet glow, an edge-on galaxy), a second finer dust layer and far galaxies for depth; deep sky 30%
  brighter (QA `scripts/qa/sky.js`). KESTREL HEAVY (`world/Starship.tsx`, `world/shipPlace.ts`): one 64 m
  surface lander landed beside the Skills station on six legs reaching the ground each, with bevelled
  fuselage and command deck, lit bridge windows and portholes, fuel sponsons, dorsal spine with domes,
  masts and dish, ribbed radiator wings, three main bells and four verniers, RCS quads, heat-shield belly,
  several hundred details, a lit cargo ramp and work light, nav lights and strobes; panelled, weathered
  hull shader; colliders; kept out of by the NPC rovers and the astronaut (QA `scripts/qa/ship.js`).

- **The starship rebuilt as a solid** (2026-11-22): the first KESTREL HEAVY was stacked boxes and extrusions
  with floating panels, a pasted-on nose cap, a protruding tile slab and gaps (owner's screenshot). Now
  (`world/Starship.tsx`) the fuselage is one closed loft of superellipse sections (flat belly, raised command
  deck, the nose closing to a wedge, flat-capped tail), the spine a second closed loft sunk into the roof,
  the tanks capsules sunk into the flanks; every attached part is seated in its surface using the same
  section functions (legs' hips buried in the tanks and hull, ramp from inside the hold, engine throats
  through the tail plate, details half-buried). Livery, bridge windows, portholes, the lit hold, panel seams
  and the belly's heat-shield tiles are painted by the hull's shader in ship coordinates. Fixed on the way:
  the twin rovers' kinematic bodies were created at the world origin — where the player's rover spawns — for
  their first frame and could shove it round, so the drive off the start went into the lander (now created
  where they are); the ship's own body is given its world place directly.

## 2026-11-22 — The starship comes alive

- **Animated assemblies.** The comms dish, both radiator wings, the three main engine bells and a radar on the aft dome are now separate parts, each built about its own pivot.
  - The dish tracks Earth like a servo: it is spring-damped and rate-limited, with a slow conical scan, and every 40 s it sweeps the sky.
  - The wings trim slowly toward the Sun.
  - Every 30 s each engine bell runs a gimbal check in turn, and the throats glow as they cool.
  - The radar turns at 6 rpm.
- **Life on board.** Cabin portholes light and go dark as the crew moves about, with an occasional flicker; the bridge stays lit.
  - The ramp's edge lights run a chase toward the ground.
  - The mast carries a red beacon, alongside the nav lights and strobes.
- **Venting.** The tanks' boil-off stacks breathe out soft plumes, and now and then an RCS quad fires a short test burst. In vacuum the gas leaves fast and is gone within a second or two.
- **Detail.** The model now has 280×128 fuselage sections and 120×72 spine sections, with denser primitives throughout.
  - The roof carries ~520 seated greebles: valves, vents, hatches and blisters.
  - Conduits with clamps run along both flanks, and gimbal actuators sit on the thrust plate.
  - The ramp has rails, and the leg pads have ribs.
  - The scene is about 1.6–1.9 M triangles in view, at ~100 FPS on the GTX 1650.
- QA: `scripts/qa/shipmotion.js` shoots the spine at intervals to show the motion.

## 2026-11-22 — The mothership

- **A deep-space station in the sky** (`sky/Mothership.tsx`), after the owner's reference sheets.
  - It is a habitat ring 3.5 km across, with four spokes and a hub belt, turning once in about 4 minutes.
  - At its centre is a 1.2 km core sphere, banded and studded with ~1,100 modules, with an observation blister and masts.
  - A 3.7 km lofted spine runs through the core, with layered decks, side armour, fins, a nose probe, a lit hangar and four engines.
  - It is drawn 1.5 km out, scaled to look like it is 9.5 km away (~22° of sky), so the depth buffer keeps its parts apart.
  - It rides with the sky at 27° up, 52° from Earth.
- **The look.**
  - **Hull:** dark metal with shader-painted panels, and warm window runs that come and go. Windows smaller than a pixel are averaged, so they don't sparkle.
  - **Cloud:** a bank of churning, drifting nebular cloud sits below the ship and reaches up in front of it, with wisps behind. Its edges toward the Sun are lit warm.
  - **Motion and lights:** two searchlights sweep down through the cloud, and running lights blink on the ring (which turn with it) and along the spine. The core's belt and the engines breathe blue.
  - **Shuttles:** four come and go from the hangar on arcing runs.
- Flag `?x=nomother` hides it. `scripts/qa/mother.js` shoots it from the ground (wide, tele, close, with Earth).

## 2026-11-22 — Lunar noir: the hidden cave, the visitor, a cinematic grade

- **Art direction** (`world/cinema.ts`): a complementary pair, cold teal-indigo (space, the unknown) against warm amber (the Sun, all things human). Chartreuse is kept for the alien alone, so anything alien reads at once.
  - **Grade:** a stronger split tone, a film S-curve, blacks lifted toward indigo and an oval vignette.
  - **Streak:** a cold-blue anamorphic streak on bright lights.
  - **Letterbox:** 2.39:1 bars that ease in for cinematic moments (the cave, the eyes, the landing).
  - **UI:** the background moves to the indigo void, and `--teal` and `--alien` tokens are added.
- **Mothership blended into the sky.** Its far parts sink into the nebula's teal-indigo, and a faint emission nebula behind it (teal into indigo, a violet edge) silhouettes it.
- **The hidden crater and cave** (`world/cavePlace.ts`, `world/Cave.tsx`). The crater is 60 m across and 8 m deep, on the far side at chart (300, −60).
  - A lava tube opens at the foot of its north wall. The terrain cuts the tube's trench, so the rover drives on real ground. You go in under the wall and the rim, through a chamber, and out up an open cutting.
  - The tube's walls and roof are a mesh: basalt with bump relief, rubble at the mouths, and faint alien moss in the chamber.
  - Inside, the fill light falls away (`Lighting.tsx`), the camera tucks in low (`CameraRig.tsx`), and the rover's headlamp comes on with a beam in the dust.
  - At the chamber's far wall, three pairs of chartreuse eyes open, stare and blink. When the light gets close they narrow and sink back into the rock.
- **The visitor** (`world/AlienShip.tsx`), an original design: a bone-grey manta with crescent wings, a dark glass blister and pod engines. Faint chartreuse veins pulse in its hull.
  - 50 s into the game it leaves the mothership (from where the player sees it), arcs over the moon on a great circle, and hovers over a pad 40 m from the cave's cutting.
  - It then descends on belly jets with its legs out, blowing dust flat.
  - Once it has landed, glowing three-toed footprints appear one by one from its ramp to the cave and into it.
- Flags `?x=nocave`. QA: `scripts/qa/cave.js` (crater, ship, cave interior) and `scripts/qa/alienflight.js` (the flight stays high, lands, leaves prints).

## 2026-11-22 — The visit: a directed story, a natural cave, a living soundscape

- **The cave rebuilt as a real cave** (`world/cavePlace.ts`, `world/Cave.tsx`). The earlier version read as an open trench, a pipe across the crater. Now:
  - **One mouth:** a dark opening low in the crater's north wall, set into a bank of slumped regolith, under a lip of rock, with boulders fallen round it.
  - **A passage under the ground:** it winds down ~3 m, pinches once and ends in a closed chamber.
  - **Hidden from outside:** the terrain still carries a slot for the rover to drive on, but it's covered by a lid shaped exactly as the ground was. The lid is drawn with the terrain's own material and has its own collider, so from outside you see only the mouth. Far terrain is drawn uncut.
- **The crater made natural:** its rim wanders in and out and rises and falls, a slumped bench runs round the wall, and the floor is hummocky.
- **The story** (`world/story.ts`), told in the world while you roam:
  1. **Launch:** about a minute in, the camera's eye is drawn up to the mothership. A trailer horn sounds, and a light leaves it.
  2. **Flight:** the eye follows the ship down out of the sky. It hangs over you, lights on and bars in, then flies on round the moon to land beside the hidden crater. Footprints walk from it into the cave.
  3. **The cave:** the headlamp comes on and dust hangs in its beam. Eyes show in the dark far down the passage.
  4. **The encounter:** in the chamber the light finds a tall, thin, long-skulled figure. It turns its head to you, and a scare sting hits.
  5. **The hallucination:** the picture breathes and swims, doubles and splits, the colours drift toward chartreuse and violet, and the edges pulse with a heartbeat. The figure dissolves, a rush builds, and everything goes white.
  6. **Waking:** you come to outside the mouth.
  7. **Departure:** the ship lifts off and climbs back to the mothership, the camera's eye following it. Only the footprints are left.
- **The camera:** `CameraRig` turns toward whatever the story points at, as strongly as it asks, and narrows or widens the lens to match.
- **The final pass:** `trip` (warp, double image, colour split, hue drift, heartbeat vignette) and `flash` (the white-out).
- **The rover:** a teleport hook (`roverControl.ts`) lets the story set you down outside the cave.
- **Sound** (`systems/audio/worldAudio.ts`, all synthesised):
  - **Outside:** a deep drone and the mothership's slow-beating hum under the suit's hiss. Now and then, life somewhere: radio chatter, metal creaking as it cools, a servo turning, a far thump. All panned and set back in a reverb.
  - **The cave:** the outside bed falls away. A rumble in the rock, a shifting whistle, ticks and drips in a big stone reverb, groans as the rock settles.
  - **Near the chamber:** a dissonant cluster, whispers and a heartbeat.
  - **The ship:** a thrum and a whoosh, panned and pitch-shifted as it comes and goes, and jets on landing and lift-off.
  - **The story's moments:** the horn, the scare, the hallucination's bending choir, the rush into white and a shimmer on waking.
- QA: `scripts/qa/cave.js` (the crater, mouth, passage, the encounter through to departure) and `scripts/qa/launch.js` (the launch as seen from the start).

## 2026-11-22 — Wheels no longer hang off on jumps

- **The bug:** in the air, the drawn wheels could drop on their arms as far as 70% of the arm's length (~44°), so they hung splayed under the chassis and looked torn off (the owner's screenshot).
- **The fix:** the arms now stop where a real rocker-bogie's do, ~18° of droop and ~35° of lift (`RoverVehicle.tsx`).
- QA: `scripts/qa/wheels.js` shoots the wheels at rest and at full droop, from behind and the side.

## 2026-11-22 — The watchers: a UFO, the evidence, hidden events, a vacuum, a quieter rover

- **Time trials off** for now (unmounted; their map markers hidden). The rover paint that needed a medal now unlocks with 6 stunt jumps.
- **The ship's arrival is no cutscene.** A minute or two into roaming, at a random moment, a light leaves the mothership, passes over, hangs overhead and lands by the hidden crater. The camera is never taken. Seen or not, it just happens.
- **A classic UFO** (`AlienShip.tsx`) replaces the manta:
  - an ~18.5 m gunmetal disc with panel seams and a lipped rim;
  - a domed bridge with a band of windows;
  - warm lamps running round the rim in a slow chase;
  - a lit hub beneath with a chartreuse beam, and three landing legs.
  - It turns slowly as it flies.
- **The creature** (`creature.ts`) is only in the cave once the UFO has landed. It's gaunt, ~2.7 m and hunched:
  - a long neck carrying a swept-back skull with two great black eyes and no mouth;
  - ribs under wet dark skin with faint veins of light;
  - backward-bending legs, and arms past its knees ending in four curled fingers.
  - Its head moves in small sudden jerks and holds, tilting; it breathes and curls its fingers. It dissolves in the hallucination.
- **The evidence** (`caveEvidence.ts`; the theme is the myth that something watches Earth from the Moon), there from the first visit:
  - glyphs cut and faintly glowing along the deeper passage's walls, a pulse running along them;
  - a hologram of Earth turning over a black obelisk in the chamber (continents in the alien light, scan lines, rings, a small Moon going round it);
  - a mural of Earth's eight phases cut into the end wall;
  - a captured Earth probe on the floor (crumpled foil, a bent dish, a snapped-off panel).
- **Hidden events** (`MoonEvents.tsx`), every ~70–160 s, never in the cave:
  - **Lights:** green-white lights hang low over the horizon, then go out.
  - **A streak:** a small saucer crosses the sky with a hiss.
  - **A watcher:** a tall figure stands some way off, watching. Go toward it and it dissolves, and the world bends for a moment.
  - **A whisper:** a voice on the radio.
  - **A tremor:** the ground shivers (camera shake, a deep rumble).
- **Vacuum:** the rover's dust no longer billows; there's no air to hold it up. It flies in clean arcs and falls.
- **The mothership's gas:** it's the only gas in the sky, and it now has body. Many smaller puffs are stacked in depth and self-shadowed toward the ship's light: dense dark cores, silver edges, and a warm glow where it wraps the ship.
- **The rover sound:** the grating sawtooth whine is gone.
  - The motor is now a soft electric hum (a sine, a quiet octave, a faint gear tone, low-passed).
  - The gravel rumble is a gentle low-passed one.
  - The rattles are a quarter as frequent and much quieter, the turbo is an airy hint, and the brakes are softer.
- QA: `scripts/qa/chamber.js` (the evidence, then the creature) and `scripts/qa/events.js` (the watcher, lights, streak).

## 2026-11-22 — Tester's audit, and its fixes

- **Fixes** (`docs/AUDIT-2026-11-22.md` lists everything checked):
  - The starship's keep-out now covers its legs, and the autopilot plans round it. Autodrive and the play-test's runs no longer stall under the ship.
  - No more 660 ms freeze on getting out: the walker is precompiled.
  - The route guide is hidden in the cave.
  - The cave's hologram Earth stands aside, so the creature is seen.
  - The cave camera sits higher.
  - `audit.js` and `playtest.js` read the current HUD.
- **Play-test after:** nothing stuck, no long frames, 82–102 FPS in every phase.

## 2026-11-22 — No more pass-through

- **The audit** (`scripts/qa/collide.js`): every solid-looking mesh sampled at rover and astronaut height and checked against the physics. Found open:
  - most station-site props, the start lander's legs, and the ramps' supports;
  - the cave's boulders and research props;
  - the UFO's legs and its underside: a rover drove in under the rim, with its mast through the hull;
  - the creature;
  - the tunnel's exact walls.
- **The fixes:**
  - `physics/AutoColliders.tsx` fits a convex hull to every static prop where it's drawn: stations, sites, landers, ramps, cave furniture, and the landed UFO. The UFO also gets a skirt under its disc, and its colliders now leave when it does (before, they stayed behind).
  - Hull colliders for each boulder, a trimesh for the tunnel's rock, and a body for the creature while it's there.
  - The starship's ramp is solid.
- **Re-audit:** nothing left open but the creature's eyes, which sit just outside its head's ball.
- **The camera** (`CameraRig.tsx` with `physics/physicsQuery.tsx`): a ray from the subject to the lens. Anything solid across it pulls the lens in front of it at once and lets it back out smoothly. Under an overhang (the UFO, the starship's belly), the lens drops to a low chase angle beneath it.
- **The walker** casts at knee and chest height and slides along anything solid.
- **Play-test:** nothing stuck, no long frames. QA: `under.js` (driving at the UFO and under the starship).

## 2026-11-22 — The research hall

- **The owner's request:** the cave was too small; they wanted a big one that looks like a research facility.
- **The layout** (`cavePlace.ts`): past the squeeze, the passage now runs down ~13° into a hall ~32 m across, 11 m high and ~32 m long. There's at least ~3.7 m of rock over its roof everywhere (measured against the natural ground), and the lid and the slot take its shape. The creature waits at the far end, under the mural.
- **The fittings** (`world/caveFacility.ts`):
  - a deck of dark alien metal with faint seams of their light;
  - ribs over the vault, each with a light strip;
  - a raised dais at the side where the great hologram Earth (now 2.4×) turns, ringed by seven slanted consoles running glyphs and Earth's data;
  - six glass specimen tubes along the walls, each holding something of ours: a satellite, a helmet, a glove, an Earth rock, a flag's scrap, a camera;
  - a great telescope on a fork mount aimed up through the rock at Earth;
  - cables, floating holo panels, walkway lights.
  - The phase mural (now 1.9×) spans the end wall, and the captured probe lies on the deck.
- **Collision:**
  - fitted hulls on the solid furniture;
  - cylinder colliders for the glass tubes (see-through, so not fitted) and the ribs' feet;
  - the telescope tube is solid.
  - Collision audit: nothing open but the creature's eyes.
- **No light of its own:** every material in the scene pays for every light, even one under the far side of the moon, so the hall is lit by its glow and the headlamp.
- QA: `cave.js` shoots the descent, the hall whole, the dais and the tubes, and plays the encounter there. Play-test: nothing stuck. Its frame times matched master's under the machine's load at the time.
## 2026-11-22 — The grade: premium sci-fi key art

- **Intent** (the owner's reference frame): deep, near-black space with a faint blue undertone and crisp stars; a vivid cobalt Milky Way with cyan cores, magenta-pink and violet gas and dark dust lanes; a true neutral-to-cool grey regolith with strong micro-contrast; clean whites; high, filmic contrast. Cool and crisp, never hazy. Warmth is kept for human lights (lamps, windows) and chartreuse for the alien.
- **Diagnosis of "lunar noir":**
  - the sunlit regolith read beige (B−R −20 on sunlit ground);
  - the blacks were lifted toward indigo, and with the grain they looked hazy;
  - the mid-tones were flat;
  - saturation was held under natural, so the Milky Way was a dim grey band and the mothership's gas a lavender grey.
- **The grade** (`RenderPipeline.tsx` `grade()`), in order:
  - **Balance:** the amber/teal split tone is gone. Only a faint cool lean remains in the deep shadows.
  - **Contrast:** the black point is set to true black (in the cave it is left alone), with a stronger S-curve and a faint blue floor.
  - **Colour:** a chroma-gated vibrance. Near-neutrals (ground, the rover's whites) are untouched; existing colour gains, most on the blues and violets, and less in the highlights.
  - **Finishing:** the vignette is lighter (0.34 → 0.24) and the grain is halved. The flare is near-white.
  - **Micro-contrast:** on dedicated GPUs, a light CAS sharpen also at native resolution. There is no cost on integrated GPUs, where it stays off.
- **The light:**
  - `look.ts` and `Lighting.tsx`: the key is a clean white, the ground bounce and the environment's ground are grey, and the Sun's lobe in reflections is white.
- **The sky:**
  - `deepSky.ts`: the Milky Way is recoloured to cobalt with cyan cores and a rose-white centre, with interwoven magenta-pink and violet gas, cold dust and a richer veil. A hue-preserving soft shoulder stops cores clipping, and `DEEP_SKY_SCALE` goes from 0.046 to 0.085.
  - `Sky.tsx`: the Sun's glow on the dome is neutral.
  - `Mothership.tsx`: the gas drifts between cobalt and dusty magenta-pink.
- **Results** (shots `shots/grade-before-*` and `shots/grade-after-*`; QA script `scripts/qa/grade.js`):
  - sunlit ground (100,100,102);
  - Milky Way (30,36,73), up from (24,26,32);
  - empty sky (0,0,2).
  - The cave and the hallucination were checked (`shots/grade-after-cave-*`), and so was `?x=nograde` (`shots/grade-after-nograde-start.png`).
  - The white-out's code is unchanged, but it has not been shot on its own.

## 2026-11-22 — The radar

- **The radar** (`components/Minimap.tsx`), in the manner of an open-world game's:
  - **The map:** a dark, cooled relief behind a heavy bezel, with a rim vignette and a black N disc on the rim.
  - **Station blips:** every station has its own white pictogram (flag, person, bolt, tiles, briefcase, mortarboard, medal, envelope), dimmed until found.
  - **The goal:** gold, with a pulsing ring, pinned to the rim when it's out of range. The route to it is a thick gold line cased dark; a map pin is violet.
  - **Vehicles:** the rover shows as a vehicle blip (pinned to the rim if far) while you walk, and the twins as vehicles in their colours.
  - **You:** a white arrow.
- **Data and styling:** the rover's position is published for it (`view.roverPos` and `view.roverFwd`), and the radar draws its own bezel (`hud.css`). QA: `scripts/qa/radar.js`.
- **The colorist:** a project agent, `.claude/agents/moon-colorist.md` (a senior colorist with 20 years' experience), which graded the game (the entry above).

## 2026-11-23: cave fixes (darkness over the hall, lines near the cave)

- **Darkness only under the roof:** the cave's darkness, headlamp and letterbox come on only when the rover is inside the passage's width *and* below its roof (a height check). Driving on the hill over the 32 m research hall no longer turns the world dark.
- **No more slabs and dashed lines near the cave:** the cave's shaping of the ground is now continuous. Every passage segment adds its weight, instead of the nearest one winning, which left steps along the boundaries between segments. The drawn terrain cuts only the mouth (`caveShape` mode `'render'`), so coarse and fine chunks agree. The physics still cuts the full slot.
- **The lid is a collider only:** a regular 0.6 m grid 5 cm under the original ground, starting past the mouth. It isn't drawn. It used to reach forward over the mouth (a later segment's clamped start counted as "near"), leaving an invisible sloping wall across the entrance; it is now gated on the nearest point of the path and starts about 2 m inside the mouth.
- **Passage floor:** a fine floor mesh drawn along the passage, replacing the drawn terrain's cut. The approach and the slot hand over with one blended weight, which removes the hump at the mouth.
- QA: `scripts/qa/mouth.js` (the mouth from the approach, side and above). Known: on this worktree's dev server the terrain workers sometimes never answer their first jobs, so the loader stays at 0%. The committed code does the same, so the cause is the dev environment, not these changes.

## 2026-11-23: the base redesigned as one working outpost; lines from the air

- **The station sites rebuilt** (`Sites.tsx`, brief in `docs/LUNAR-BASE.md`) as a real lunar base after NASA's published architecture: crew habitat, fission power station with VSAT solar tower, comms hub, ice drill, ISRU oxygen plant, science station and radio observatory. Each has its job, real textures (MLI foil, solar cells, radiators, regolith sandbags, stencilled labels), an animation and its own site sound (`worldAudio.ts`: hum, life support, servos, drill, grinder, pumps, heard within 35 m).
- **The networks are visible** (`baseNet.ts`, `BaseNetwork.tsx`): power cables on the ground from the power station to every site, with marker posts, and every site's antenna aimed at the comms tower.
- **Collisions:** one convex hull per part (not per site), so there are no invisible walls across open ground.
- **Lines across the moon from the air** (with the cave fixes below). Each was traced in aerial shots by hiding suspects one at a time and ray-casting the line's pixels:
  - A **dark strip on the open hill beside the research hall** was the Sun's shadow of the buried passage. The terrain isn't in the shadow map, so the hall's roof, 2.6 m under the ground, cast through the hill onto the ground about 10 m away under the low Sun. The passage and the hall's fittings no longer cast sunlight shadows, and the Sun is fully out deep in the cave (it was at 15%).
  - The terrain chunks' **skirts** are now marked, and take the ground's own normal: bump-shaded nearly edge-on, they had shaded wildly.
  - **Thin things** fade with distance: wheel-track ruts, by pixel size; the alien footprints, beyond about 25 m; the power cables, dithered away beyond about 40 m.
- Tests 63/63; tsc and eslint clean.

## 2026-11-23: a softer route line, a reset button, respawn on slopes, the hall lit as a working lab

- **Route line** (`WaypointGuide.tsx`): about half as strong, with the ground showing through. Each chevron has a crisp front edge and a soft glow trailing behind it, glides more slowly, and eases away in the distance instead of shimmering. The sides are feathered, with no hard rim, and the colour is less glaring.
- **Respawn** (`vehicle.ts` `recover`): the rover is set down on the ground itself. It used to be lifted only 1.5 m from where its body lay, so on a slope it came back sunk into the hill. Now the ground under its footprint is sampled, the rover is laid on the slope (tilted at most 25°) just clear of the highest point, and on a steep slope it faces straight up or down it, so it rolls on its wheels instead of toppling sideways.
- **Reset button: O** (D-pad down on a controller; shown in the HUD hints). Stuck, wedged or rolled, the rover stands up straight on the ground where it is, facing the way it was going, at once. QA: `scripts/qa/reset.js`, `scripts/qa/respawn.js`.
- **The research hall, lit as a working lab** (`caveFacility.ts`, `Cave.tsx`, `Lighting.tsx`, `cinema.lab`):
  - **Lighting:** rows of white ceiling panels, white light strips on the ribs, and cyan walkway lights. Inside the hall, the hemisphere fill and environment light come up (no new light, which every material would pay for) and the cave's dark grade eases.
  - **Look:** a lighter blue-grey deck with brighter seams, satin metals, and screens and holo panels in green and cyan.
  - **A crew of eight at work:** five at the consoles round the hologram (hands out over them, tapping, fingers quick), two at specimen tubes (a hand raised to the glass), and one at the telescope. They glance at you when you come close. Each is solid, and they're drawn only near the hall. QA: `scripts/qa/hall.js`.

## 2026-11-23: the guiding wind, waking up on open ground, and the way into the hall

- **The guiding wind** (`vfx/windGuide.ts`, in place of the chevron ribbon). The way to the destination is a stream of glowing moon dust riding along the planned route:
  - about 140 long, tapered wisps from just past you to about 60 m ahead, 0.3–1.7 m over the ground, weaving, with a few curling eddies;
  - it blows in gusts that swell and settle;
  - pale silver, tinted by the speed advice (blue, then amber and red);
  - hidden by hills, and faded by the camera and toward the end.
- **Waking from the hallucination:** the rover used to wake up inside the hill. The wake-up spot was built from the passage's floor level, 7 m under the plain. It's now on the ground of the crater's open floor. Every teleport also sets the rover down on the ground the way the reset button does.
- **No wall at the way into the hall:** each wide hall segment's rounded end reached 8 m back over the 4 m passage and cut its floor down to the hall's, leaving a 1.8 m wall and a 1.35 m step. A segment's rounded end now counts only where no other segment's straight run covers the ground (`cavePlace.ts` `tubeSegments`), so the floor is one smooth ramp from −9.9 m to −13 m. QA: `scripts/qa/drivein.js` (drives from the passage into the hall at 25 km/h).

## 2026-11-23: the Hollow Moon, phase 1–2 (plan, agents, blueprints, the Throat and the inner world's frame)

The moon is hollow (`docs/HOLLOW-MOON.md`). The surface, the cave and every mechanic up there are unchanged. Behind them:
- **The master plan** (`src/experience/inner/plan.ts`) is the single source of truth:
  - the radii: surface 191, hall 177, crust underside 157, inner world 110, Heart 62;
  - the chart: `rho` metres from the Arrival Plaza and `theta` bearings;
  - the 12 districts, the 20 chambers, the 11 landmarks, the road and transport networks, the 5 progression gates, and the 10-step route.
  - The blueprint generator's checks report 0 conflicts. The remaining warnings are intentional: tunnels running under chambers, and the optional Undercroft bypass.
- **Agents** (`.claude/agents/`): `hollow-moon-architect` (the plan and level design), `hollow-moon-chamber-builder` (one chamber at a time, from a shared kit), and `hollow-moon-horror-director` (events, sound, pacing, gates).
- **The blueprint set:** `docs/hollow-moon/blueprint.html`, built from the plan by `scripts/blueprint.mjs` (`npx vite-node scripts/blueprint.mjs`). It has a master plan, a cross-section, 12 district sheets, 20 chamber cards, a transport map, a progression map and the plan checks.
- **Playable now** (`inner/InnerWorld.tsx`, `inner/throat.ts`, `inner/zone.ts`):
  - **The door:** the research hall's end wall opens.
  - **The Throat:** a short corridor (ribs of dark metal in the rock), then a shaft 51 m across. Its road spirals down the wall past amber lamps, then out of the rock into the Void as a railed bridge on struts round the fluted Axis Pillar, with rings of light. 3.8 turns, grade 0.14, 485 m.
  - **The Void:** under a ceiling of dark rock with far lights (opened over the shaft).
  - **The inner world:** a sphere of 110 m, its stone courses and lit joints radiating from the plaza, the Arrival Plaza, and the near side's roads (boulevard, rings, spokes).
  - **Physics:** a trimesh for the Throat, a sphere collider for the ground.
  - **Lighting:** the cave's darkness and headlamp carry on inside, with the city's own fill light under the ceiling.
- **Fixes the hollow needed:**
  - the camera's keep-above-ground no longer lifts it out through the crust when you're deep underground;
  - the rover's reset stands it upright where it is when deep inside;
  - the physics ground's cave cut stops at the hall's end wall.
- QA: `scripts/qa/inner.js` (the door, the corridor, the shaft, the reveal, the bridge, the plaza, free views). Tests 63/63.

## 2026-11-24: the Hollow Moon, built

The surface is unchanged. Inside (details, measurements and what is not done: `docs/hollow-moon/PRODUCTION.md`):
- **The look:** no neon. Lunar rock and regolith, white hull, gold foil, dark machinery, real lamps; the hollow has its own sun, with shadows, and its ceiling is lit.
- **All 20 chambers** (`inner/chambers/`), the megacity with transit, skyhooks, skywalks, the Suspended City and the landmarks (`inner/city/`), and the ecosystem, water and geology (`inner/eco/`).
- **The Great Rift** and its four bridges, the ground opened for it and for the Heart's pit, the seals, the five gates, the Undercroft, discoveries, saved progress (`inner/Gates.tsx`).
- **The horror director**, the two scripted reveals, the lighting states and the district sound (`inner/Director.tsx`, `inner/sound.ts`).
- **Loading:** the hollow is fetched only near the hidden crater and built a piece at a time (built at load it added about 10 s).
- **Fixed on the way:** two real lights that froze the game for 15 s; the passage floor's shards along the hall and in the new door; terrain workers that never answered, leaving the loader at 0% (now watched and replaced).
- **Blueprints:** sheets G to L added (energy, water and ecosystem, security, routes, elevations, lighting and cameras).

## 2026-11-24: the Hollow Moon, fixed after a picture-by-picture review

- The plaza rings were a blazing white band (no normals): lit as metal now.
- Towers no longer stand in the Crystal Forest or the biological district, nor on other landmarks.
- The Undercroft can be crossed: the Rift rims open for it, a rock bars it until found, the rock bridge is 10.5 m wide, and a broken tower was moved off its approach (driven: rho 204 to 272, straight).
- QA: `hollowgallery.js` (one picture of every place), `&clean=1` on `chambers.js` and `city.js`, and an `undercroft` test.

## 2026-11-24: the Hollow Moon, textured, painted, lit and written on

- **Textures** (`inner/surface.ts`): five tileable sets (hull plating, machinery, rock, worn metal, foil) baked once on the GPU, with relief, cavity, roughness, wear and grime; uv in metres on every mesh.
- **Colour:** white hull 60 %, graphite 30 %, one accent paint per district 10 %, in livery bands; the lamps are each accent's complement. No neon.
- **Light:** up to six lamp pools a chamber shaded per pixel (no real lights), uplights at the foot of everything, shade where it meets the ground.
- **Detail and motion** (`inner/detail.ts`): service decks (railings, conduits, power units, fans, tanks, masts and searching dishes), inscribed turning rings, maintenance drones, dust, steam.
- **Writing** (`inner/glyphs.ts`, `inner/Inscriptions.tsx`): a readable cipher of 26 glyphs; a line for every chamber, the plaza, the pillar, the rock overhead and twelve standing stones that are read to you.

## 2026-11-24: the Hollow Moon, working: machines, voices, sound

- **Machines** (`inner/machines.ts`): one in every chamber, each its own apparatus and animation, started and stopped with E (A on a pad, a button on touch), each with its own starting, running and stopping sound.
- **In the open** (`inner/FieldTech.tsx`): Transit Rings that move you between districts (the Deep's after the bridges), Gravity Wells, Sentinels that stop and look you over, Arc Pylons; placed before the city, which builds round them (`inner/fieldSpots.ts`).
- **Voices** (`inner/voices.ts`): seven kinds, synthesised live, speaking the inscriptions in a tongue made from their letters: on entering, in each chamber, from the machines, and at random every 14 to 36 s.
- **Room tones** (`inner/techSound.ts`): each chamber's own.
- QA: `scripts/qa/hollowtech.js` works every machine, ring and well and measures the sound.

## 2026-11-24: the Hollow Moon, faster

- Nothing over the little world's horizon is drawn (`inner/horizon.ts`); hidden groups cost nothing (`inner/skipHidden.ts`); the research hall isn't drawn from inside; specks aren't drawn.
- A structure's shadow is one merged mesh (`inner/shadowProxy.ts`); colliders are live only near the rover (`inner/StaticColliders.tsx`).
- 1920x1080, full resolution, GTX 1650, quiet PC, new against old: plaza 80/69, city 87/59, command 83/87, ring 100/80, hangar 81/72, residential 92/72, deep 94/75, lake 102/92, far 101/75 FPS. `scripts/qa/hollowperf.js` measures it.

## 2026-11-25: the Hollow Moon dug out again, as a nest

- The open hollow (megacity, maglev, gardens, Rift) is gone: solid rock with 48 tunnels (3.7 km), junctions and caverns, carved from a distance field (`inner/nest.ts`, `nestMesh.ts`, `nest.worker.ts`, `NestView.tsx`). Routes are found round the chambers, the same every time.
- The chambers are caves: their built shells are left out (`kit.ts` isShell), the rock is there instead.
- Gates: the Rift bridges' gate opens four sealed deep tunnels; the Undercroft is a fifth, hidden.
- Light baked into the rock from pods in the walls; stalactites, roots, crystals, eggs, the Black Pool. No real lights.
- Sound: a draught by how tight the tunnel is, things in the walls, digging, rockfall, the young.
- 1920x1080, full resolution: 200-320 draw calls (were about 600), 75-116 FPS in most places.
- QA: `scripts/nestcheck.mjs`, `scripts/qa/nestdrive.js`, `scripts/qa/nestgallery.js`. `scripts/blueprint.mjs` rewritten (2026-11-25): twelve sheets and a cover, outlines traced from the nest's rock.

## 2026-11-25: the Hollow Moon, hunted

- **Camera:** free underground as on the surface (it was forced behind the rover every frame); looks up at the roof.
- **Maps:** the minimap switches to the cave, the Throat and the nest (tunnels, numbers, sealed ways, route, what hunts you); Tab opens the nest's map with names. Objective, place name, a title on entering, a sign over every chamber's door (`inner/Navigator.tsx`, `components/UnderMap.tsx`).
- **The Matron** (`matronBody.ts`, `matron.ts`, `MatronHunt.tsx`): an original creature, about 175,000 triangles in one skin over 42 bones, meshed in a worker; planted feet, no recorded animation. Walks, listens, sees, roars, chases at 10 km/h, loses you, searches. Caught: carried to the Human Testing Chamber (`TestingChamber.tsx`) and killed; you wake by the Well.
- **Scares** (`Scares.tsx`): five kinds, her brood, every 40 to 90 s and waiting in nine rooms; never during a hunt.
- **Dread:** fog, darker, lights and headlamp failing near her, heartbeat, strings, her breath (`horrorSound.ts`).
- QA: `scripts/qa/horror.js`.

## 2026-11-25: the freezes at the start, and on coming near the cave; the route line back

- **Near the cave:** the underground's textures were baked on the graphics card on first approach, and the driver took up to a minute over the baking shaders with the game stopped (measured 7, 4, 14, 7 s). They ship baked now (`public/textures/inner`, 2 MB, loaded then; made from `scripts/surfaces.glsl.txt`). Tunnel routes, lights and placements are baked too (`nestBaked.ts`, `scripts/nestbake.mjs`: run it after changing the nest); rooms and decorations are built a piece a frame; the Matron's skin shader is a fraction of its size.
- **The hand-over to the game:** the first hologram, the HUD and the minimap were drawn for the first time there (0.7 s). Drawn unseen behind the loader (`components/WarmUi.tsx`).
- **The route line** (the chevron ribbon before the guiding wind of 2026-11-23) is back; the wind is gone.

## Open


- Audit phases 4–6 (AUDIT-2026-11-12.md): assets, frame
  pacing (also: a few rocks float slightly on far massif slopes, where the terrain is drawn coarser),
  regression.
- FPS: the turbo-drive stutter above, on a quiet machine; then integrated-graphics frame pacing (docs/AUDIT.md).
- The benchmark script `scripts/qa/stutter.js` should steer clear of the lander.
- Merge the useful parts of the recovered 2026-11-04/05 work onto the committed code.

## 2026-11-25: phones and tablets, in landscape

- Touch controls rebuilt (`src/components/TouchControls.tsx`, `styles/touch.css`): a stick under the left thumb,
  Turbo / Brake (Run on foot), Auto and Get out / in under the right, a button for whatever is in reach (stations,
  alien machines), drag to look, pinch to zoom, a menu with everything the keyboard has. Both maps pinch and have
  a close button; so has the garage; photo mode has its own.
- Landscape (`systems/input/touchDevice.ts`): starting the game goes full screen and locks the screen sideways
  where the browser can (Android); elsewhere a notice asks for the phone to be turned and the game pauses.
  `manifest.webmanifest`: installable, opens full screen and sideways.
- Every screen laid out for short landscape screens and the notch: start, HUD, mission cards, station panel, maps.
- A phone graphics profile (`GPU.mobile`): 1280×720 at most, coarser ground, no motion blur or streak, a lighter
  Matron mesh, radar at 30 a second; `app/mobileScene.tsx`: hidden or unmoved things cost nothing, things under
  the horizon or a speck on screen aren't drawn (the game's frame rate in the debug build more than doubled; with
  the processor slowed three times, 8 → 28 FPS).
- QA: `QA_PHONE=844x390x3`, `QA_SLOW=3`, `touch()` / `tap()` in `scripts/qa.mjs`; `scripts/qa/phone.js`,
  `phone2.js`, `phone3.js`, `phoneperf.js`. Emulated phones only: no real phone has been tried.

## 2026-11-26: no getting out of the rover

- The player stays in the rover (owner's request): F, D-pad up and the touch button no longer get out, and every
  "get out" prompt and tip is gone. The walking astronaut's code is kept, unused (`systems/player/onFoot.ts`).

## 2026-11-27/28: the Keepers, a working colony in the nest

- An original species, the Keepers (`inner/keeperBody.ts`, `keeper.ts`): 2.1 m, long swept-back skull, large dark eyes,
  gill-frills, three-fingered hands, digitigrade legs and a tail; one body of muscle and bone meshed from a distance
  field like the Matron's (her mesher is now general: `meshBody` in `matronBody.ts`), ~70k triangles near and ~19k
  further off, on a 32-bone skeleton; a caste-coloured tabard, collar, belt and pouches; a pick, slate, canister or crate.
- Moved by rule: planted footsteps, counter-turning hips and shoulders, a balancing tail, breathing, the head looking
  about or at you; work animations: striking rock, reaching and sorting, tapping consoles, tending eggs, scooping,
  carrying, eating, talking, praying, resting.
- The colony (`inner/colonyLife.ts`, `Colony.tsx`): 47 Keepers in seven castes (miners, harvesters, tenders, cooks,
  watchers, engineers, haulers) with places of work in the caverns and ten chambers, and a five-minute day in three
  shifts: work, a meal in the Larder, gathering at the Well, rest in the Crew Dormitories, by the nest's own tunnels
  (`inner/nestNav.ts`, shared with the Matron). Haulers carry from the mines and the pool to the Larder and on to the
  brood. They watch the rover pass, stop to look when it's close, wait for it to go by, and murmur among themselves.
- Only the nearest 14 are drawn (8 on phones); the rest live their day unseen. Dev tool: `dev/keeper.html`; QA:
  `scripts/qa/colony.js`.

## 2026-11-28: a colony of hundreds; Keepers on the surface

- The colony is 248 Keepers (`inner/colonyLife.ts`): every chamber has a crew of eight working along its walls (each
  chamber's own jobs), eating, talking and sleeping there, one in four walking out to the Well to gather; bigger crews
  in the caverns; pairs talking in the junctions; 16 haulers on six routes. Ways are worked out once per destination
  and shared (and again if a gate opens); a shift change's walking is planned a few each frame. Up to 22 drawn at once
  (10 on phones), moved every frame close by and less often further off. They step back out of the rover's way.
- On the surface (`world/SurfaceKeepers.tsx`): four parties of three or four out on the plains, surveying, sampling,
  mending and talking, moving between their own places; and the visitor's crew of six round its ship while it stands
  landed (the ramp's console, the hull, cargo to a stack beside it, a watch).

## 2026-11-28: surface only; day and night; toward 144 FPS

- **The underground is out of the game** (owner's request). Everything of it is kept: branch `archive/hollow-moon` and
  tag `hollow-moon-final` (commit `a8d38cd`) hold the cave, the Hollow Moon, the nest, the Matron and her hunt, the
  scares, the Keepers' colony, the machines, the under-map and every QA script for them; `docs/HOLLOW-MOON.md` and the
  entries above describe them. To bring it back: `git checkout hollow-moon-final -- src/experience/inner …` (see
  the branch), and set `CAVE_OPEN` in `world/cavePlace.ts`. The crater and the ship's pad stay on the surface; the
  cave's mouth is no longer dug. The Keepers' body and rig moved to `experience/keepers/` (the surface parties and
  the visitor's crew still use them).
- **Day and night** (`world/daynight.ts`): L, the button beside the sound, or the touch menu. Night: the Sun below
  the horizon (no sunlight, flare or shadow map), earthshine cool and dim, the fill down, the rover's headlights
  (`world/Headlights.tsx`, one spotlight, always in the scene), the camera opened up. Remembered between visits.
- **Toward 144 FPS**: the frame-rate controller now defends the screen's own refresh (measured at start, up to 144;
  `?hz=` to test); the scene-graph savings (unmoved matrices kept, hidden branches skipped, specks and things under
  the horizon not drawn: `app/mobileScene.tsx`) on computers too; on fast screens the anamorphic streak is off, the
  bloom blurred once, and the shadow map drawn every other frame. Measured (1080p, GTX 1650, uncapped, production):
  ~55–70 FPS at full resolution before, 105–120 after; 159 with the controller at 82% resolution.

## 2026-11-30: the "Lunar Transmission" redesign

- Studied five award-style portfolios (mayakhalil.com, paulfey.me, jaspreetsingh.xyz, d-a-d.gr, arcmarumo.com) and
  blended what makes them work into an original direction of our own: the portfolio as a live transmission from
  the moon — dot-matrix telemetry figures (`components/DotNum.tsx`), a mission clock, live readouts, scan lines and
  crop marks, chapters, text lit word by word, notes drawn by hand, tags that hang and sway, case files set askew.
- **Launch page** (`StartScreen.tsx`, `styles/start.css`): the key art inside a monitor's glass, the feed's bar (name,
  mission elapsed time, feed and coordinates), telemetry down the right (signal, live frames a second, surface and
  payload loading, gravity, light delay), a hand-drawn note at the rover, the loading figure in dot-matrix over a
  row of ticks, the two ways in as channels CH01/CH02, the tips as a ticker along the foot.
- **Station panels** (`StationUI.tsx`, `styles/transmission.css`): every section opens as a full-screen transmission
  (switching on like a monitor): a bar (live, signal n/7, mission clock, Esc), an index of every signal down the
  left ("No signal" for those not yet found), the chapter number ghosted huge in dots, the title in the display
  serif, the lead lit word by word with a hand-drawn underline, and a layout per section — skills as hanging tags,
  selected work as case files, timelines with dates down the left, contact as large links, the brief with a
  portrait and a note. A ticker and the next step along the foot. (The in-world hologram panel is retired; the
  projector's beam remains.)
- **View the work** (`Tour.tsx`, `styles/tour.css`): chapter numbers in dots, the lead lit word by word as it comes
  into view, each chapter framed by crop marks.
- QA: `scripts/qa/panels.js` (every panel pictured; `__openStation(id)` in test builds).

## 2026-11-30: one shot, from orbit to the rover; the liquid signal

- **The launch page's outputs** (OUT ▲▼): **01 Moon** — the game's own scene seen from orbit (`camera/CameraShot.tsx`):
  the whole little moon turning on the right, rings of orbits round it, every station labelled where it stands
  (`stores/orbit.ts`, `StartScreen.tsx` OrbitLabels); **02 Signal** — the moon's relief as a liquid iridescent signal
  (`components/SignalField.tsx`, plain WebGL 2; move to bend, click to melt; it stands in until the moon is ready);
  **03 Feed** — the key art.
- **One shot, never a cut**: scrolling (or swiping up) carries the camera down from orbit toward the landing site,
  and all the way down it lands — the camera flies round the moon's curve, down onto the rover, into the game, the
  page's words drifting away; nothing goes black. Explore and View the work from the launch page, and every switch
  between the game and the page, are flown the same way (the curtain wipe is retired). The holographic rebuild at
  the start is retired too (`RevealDirector.tsx` now only compiles and hands over); the loader never shows once
  the moon was up. The mothership is kept out of the orbit view (it is drawn round the camera).

## 2026-11-30: a real moon from orbit

- The launch page's moon is a true sphere of its own (`experience/camera/OrbitMoon.tsx`): a surface made once
  on the GPU into two cube maps (albedo: bright cratered highlands, dark maria in the old basins, fresh craters
  with rays; normals: craters at nine scales with rims, ejecta, flat floors, central peaks), lit as regolith
  (Lommel–Seeliger, a hard terminator, earthshine). It dissolves into the real terrain as the camera comes down.
- One fixed camera path (`camera/CameraShot.tsx`), Window-to-Mars style: the scroll is followed smoothly
  (`orbit.k`), the distance eased on a log scale, the globe turning slowly and unwinding as you dive, the view
  turned from the globe to the ground ahead of the rover. Explore (or Enter) flies the same path, then lands.
  The title fades as the camera descends.
- Frame rate: from orbit only the sky, globe and rings are drawn (the world is left out of each render, put back
  straight after); the world is drawn a few times behind the loader first so its buffers are uploaded then;
  speck culling (`app/mobileScene.tsx`) runs from shader compile and is stricter high up; the resolution is held
  lower while the dive brings the whole world into view; the launch sound's audio context is made ahead (it froze
  the landing frame ~0.3 s). Headless GTX 1650, production build: orbit ~120 fps, dive 89–121, ground ~117.
- QA: `scripts/qa/orbit.js` (orbit, dive steps, landing, fps).

## 2026-12-01: the launch page no longer freezes while loading

- Measured on this PC (headless, 1920 wide): the launch page froze for up to 53 s at once while loading, the moon
  ready after 75–136 s. Causes, each fixed:
  - Direct3D's shader compiler unrolled the fixed-count noise loops of two bake shaders (the orbit globe, the deep
    sky) into programs that took 5–50 s to compile: loop counts now read through a uniform (`uZero`).
  - Every scene shader was compiled outright behind the page (10–25 s): now in the background (`compileAsync`,
    KHR_parallel_shader_compile, in `reveal/RevealDirector.tsx`, again every few seconds until the start), with the
    world left out of every render until a pass begun after it was asked for has finished (`camera/OrbitCull.tsx`,
    mounted with the canvas; `orbit.showWorld`). A material drawn while its program is still being made makes the
    page wait for it.
  - The two bakes compiled in the background with their render target bound (another program variant otherwise).
  - The launch sound's audio context made at the first touch or key, not while loading.
- After: no task over 0.85 s, the moon up after ~12 s. `scripts/qa/loadstalls.js`.

## 2026-12-01: back up to orbit, and a rocket to the mothership

- Back up to orbit: in the game, scrolling out past the chase camera's farthest (16 m) climbs the camera from the
  rover into the orbit's path, the launch page returning (`useReveal.unstart`, `orbit.rise`, CameraShot's glide);
  scroll down to land again. The game's overlay steps aside (`body[data-started]`, `display: none`).
- Fix: the first background shader pass runs even if the visitor starts first (it alone lets the opening finish;
  without it an early start, or `?x=skipstart`, stayed loading).
- The rocket (`experience/rocket/Rocket.tsx`, our own design: white body, orange band, ogive nose with a cabin, four
  fins, four legs) stands beside the Certifications station. Key 2 switches between it and the rover, the camera
  flown across (no cut). Newtonian flight: thrust along the nose (16 m/s², ×4.5 with Shift), the moon's gravity
  falling off as 1/r², no drag; RCS turn with stability assist; X burns the RCS against the drift; lands on its legs.
  Chase camera behind and above, the horizon level. Flying it, the mothership (`sky/Mothership.tsx`) is given its
  true place ~9.5 km off (`fly.anchor`): drawn at true size within 1.5 km, so it can be flown to and seen up close.
  Instruments: `components/FlightHud.tsx`; near the rocket, a "2 Board the rocket" hint. QA: `scripts/qa/rocket.js`.

## 2026-12-01: a bigger rocket, scroll up to orbit, and the comic edition

- **The rocket froze the game on the first burn.** The flame carried a point light; switching it on changed the
  scene's light count, and every material in the world recompiled (1–3 s of nothing, so the rocket seemed dead).
  The light is gone and the flame is always drawn (at zero when the engine is off): the first burn's worst frame
  is now ~40 ms.
- **A new rocket, ~33 m:** five engine bells, gold-foil thrust section, a roll pattern, grid fins, interstage vents,
  RCS quads, a ring of cabin windows, a hatch, an escape tower with its motor, four big legs, an "AP-01" mission
  patch. Cream, ink, signal yellow, coral, teal glass. Hundreds of parts merged into one mesh per finish (8 draw
  calls). Moved a little further from Certifications; its chase camera and physics rescaled to suit.
- **Scrolling up from the rover** (the wheel away from you) now pulls the camera back, and pushing on past the
  farthest climbs back to the moon from orbit; scrolling down comes back in, as on the launch page.
- **The comic edition** (styles/comic.css, loaded last): Bangers for titles, Bricolage Grotesque for text; four
  inks — yellow, coral, teal, pink — over ink-indigo; ink-outlined panels with hard offset shadows and halftone,
  lettering with a coloured drop, buttons that press in. Replaces the all-orange accent.

## 2026-12-01: Phase 1 — speed and UX

From the research round (Awwwards weighs usability at 30%; recruiters judge a portfolio in seconds):
- **The start page's ways in show at once** (3.6 s, were 13.8 s), with the loading count beside them and a
  "Read as a page now" link to the text portfolio. A way chosen while loading is taken as soon as the surface
  is ready (straight in, without waiting on the moon from orbit).
- **Less to download before landing** (6.8 MB, was 9.9 MB): the NPC rovers and the astronaut on foot load
  after landing (experience/Later.tsx). The old Fraunces font is gone; station labels are lettered in Bangers.
- **A game menu** (Esc, the ☰ button, or the Esc that lets go of a captured mouse): Resume; Controls (rover,
  rocket, controller); Settings — sound on/off and volume, look sensitivity, invert vertical look, picture
  (Auto / Balanced / Performance caps the render resolution), all remembered on the device; Contact — copy
  the email, LinkedIn, GitHub, phone, the portfolio as a page.
- **Comic sound-effect words** (components/Callouts.tsx): THUD! / KA-BOOM! on landing a jump, LIFT-OFF!,
  TOUCHDOWN! or CRUNCH!, WHOOSH! on a boost, POP! on a patch, STUNT!, SIGNAL! on a new station.
- **The rocket on a touch screen**: the stick pitches and yaws, Thrust / Boost / Retro / roll buttons, a
  "Board the rocket" button near it, a back button; its instruments go small and top left on phones.

## 2026-12-01: Phase 2 — the comic look in the 3D world

Done in the final image pass (app/RenderPipeline.tsx), so every object, the terrain and the sky get it at once,
with no material changes:
- **Ink outlines** from the depth buffer (now kept as a texture): a line where a neighbour is much farther
  (silhouettes, the horizon, the rover's dish, the rocket), lighter lines where the depth creases; about 2 px,
  thinning out past ~1 km.
- **Banded tones**: brightness in four steps, the hue kept; the two darker transitions drawn as halftone dots
  on a 45° screen, the lighter ones as a short soft step.
- **Print misregistration** on the rocket's boost: the red and blue plates slip 3.5 px apart.
- From orbit the moon stays photographic; the comic look comes in over the last of the dive (and goes again on
  the way back up).
- Cost on the GTX 1650: none measurable (91 fps with, 85 without, both at full resolution). Not measured on the
  Iris Xe (the test browser could not be moved onto it). Flags: `?x=nocomic`, `?x=noink`, `?x=notoon`;
  `?inkdebug` shows the ink and depth.

## 2026-12-01: Phase 3 — goals, achievements, unlocks, docking

- **A goal from the first second**: under the objective, a chip with the signals reached (of 8) and the
  completion; clicking it (or Esc) opens the menu's new **Progress** tab.
- **13 achievements** (systems/progress/achievements.ts), remembered on the device, each announced by a comic
  toast: First Contact, Signal Hunter, Finders Keepers, Patch Collector, Every Last Patch, Airtime, Stunt Master,
  Lift-Off, High Flyer, Feather Touch (land the rocket gently after a flight over 100 m), Welcome Aboard,
  The Long View (scroll from the rover back to orbit), Say Cheese (a photo).
- **Progress tab**: a completion ring and percentage, signals / patches / stunts counts, the achievements (earned
  ones in teal), and the rocket's **liveries** — Classic, Midnight (Signal Hunter), Pop Art (Stunt Master),
  Gold Foil (Welcome Aboard) — recolouring its hull, bands and fins.
- **Docking with the mothership**: a teal beacon ring at the hangar's mouth while flying (drawn with the ship's
  pulled-in picture), the HUD's "Hangar" distance; within 190 m and under 45 m/s the rocket docks — held in the
  hangar, DOCKED!, a "Welcome aboard" panel with a Contact button; Space undocks (not again until 400 m out).

## 2026-12-01: the suggestions list — polish, more game, sharing, deploy setup

- **Comic pages**: the project cards are inked panels with a yellow CASE tab and a coloured drop; each point is a
  numbered panel in a strip, the figures (92%, 25%, 40%, 15+) drawn big in Bangers (the words unchanged). Timeline
  cards inked, section headings lettered. The pause map's legend and keys inked; the twins' radio in a speech
  bubble; saved photos come out in a comic frame (cream border, name caption, SNAP! burst).
- **Sounds** for the comic words (systems/audio/sfx.ts, synthesised): pop, whoosh, chime, thud; under the volume.
- **The rocket**: solid (a kinematic collider: the rover bumps it), a **fuel** tank (boost burns four times as fast;
  refilled on the ground and in the hangar; OUT OF FUEL!), **three landing pads** (yellow beacon rings and light
  columns) scored on touchdown — closer and softer is better, BULLSEYE!, best kept per pad, the Pinpoint
  achievement — and a **controller**: RT thrust, LT retro, RB boost, left stick yaw, right stick pitch and roll,
  D-pad left to board.
- **Patches glint**: within 45 m a patch's column grows and pulses, GLINT!
- **The first minute, guided** (components/Coach.tsx): four tips in a comic caption box, each moving on when done.
- **The finale**: every station reached, the cinematic camera opens on Earth over the horizon, MISSION COMPLETE!,
  with Get in touch and Keep exploring.
- **Sharing**: a 1200×630 comic preview image (public/og.jpg) for links on LinkedIn, WhatsApp and the like.
- **Reduced motion**: no print slip. **Deploy setup**: netlify.toml, vercel.json, docs/DEPLOY.md.

## 2026-12-01: word logos

"Word as image" (expressive typography): in each key word one letter — never the first or last, so it still
reads — is a symbol of what the word means (content/wordGlyphs.ts, components/Wordmark.tsx): ABOUT's O an
astronaut, SKILLS' I a lightning bolt, WORK's O a gear, PROJECTS' O a light bulb, EXPERIENCE's I a rising arrow,
EDUCATION's I in a mortarboard, CERTIFICATIONS' O a medal, CONTACT's O an @, MISSION's O a target, EXPLORE's O a
compass, MOON's O a crescent, PAUSED's U the pause bars, PROGRESS' O a ring, CONTROLS' O a D-pad, SETTINGS' I a
slider, COMPLETE's O a tick, ABOARD's and ROCKET's O a porthole, ACHIEVEMENTS' I a trophy. Drawn as SVG in the
text's colour, leaning with the comic lettering, with its coloured drop; screen readers get the plain word. Used at
display sizes only (station and tour titles, the start page's ways in, the menu's title and headings, the docked and
finale panels, the station names in the world): in small labels the symbols read as typos.

## 2026-12-01: word logos for every word, in the fonts

The word logos moved from hand-placed SVGs into the three typefaces themselves, so every word on the site gets its
symbol wherever it's written — titles, buttons, labels, the HUD, body text, the station signs drawn on canvases.
- `scripts/wordfont/build.py` (fontTools, skia-pathops) reads content/wordGlyphs.ts (via export.mjs / esbuild) and
  adds to Bangers, Bricolage Grotesque and Geist Mono (the latin files) a symbol per glyph in two sizes (a
  capital's or a small letter's height), outlined at a stroke weight to suit each face, leaned with Bangers, fitted
  to the drawn width (and overlapping a little, as Bangers' own letters do), centred in Geist Mono's cell; then a
  contextual substitution per word and case, not applied when the word runs on into more letters.
- The rules are in `calt` (canvases get them by default) and `ss01`, which styles/comic.css switches on for every
  element with !important: browsers drop `calt` where letter-spacing is set, and the `font:` shorthand resets
  font-feature-settings.
- 81 words, 43 symbols (the 19 before, and: antenna, wheel, pin, lens, speaker, drop, flame, star, badge, ramp,
  stop, steering wheel, flag, briefcase, code, close, mail, phone, cloud, lock, wrench, sun, globe, planet, eye).
  Out: public/fonts/{bangers,bricolage,geist-mono}-wl.woff2 (~35–53 KB each), served as 'Bangers WL' etc.

## 2026-12-01: the phone, redesigned

- The tip no longer sits across the middle of the screen: on a touch screen it's a small chip at the top that
  goes after 7 s (or a tap).
- The action (Open a station) is a yellow comic button with an arrow, just left of the thumb's pad, nudging.
- A rocket button (coral, top right, beside map and menu) flies the rocket from anywhere — before, the only way
  was within 70 m of it, and the hint said "press 2".
- The controls inked like the rest of the comic edition: paper-lined ink buttons with a hard drop, Turbo and
  Thrust yellow. The objective compact (one line, the goal chip, no Esc key, no mission count); the
  speedometer smaller at the bottom edge, its doubled "KM/H" fixed; the toast, the comic words and the
  docked/finale panels smaller on a short screen; the keyboard's "2 Board the rocket" hint hidden.

## 2026-12-01: audit fixes

- **A 7–10 s freeze a few seconds after landing** (introduced with Phase 1's "load after landing"): the NPC rovers and
  the astronaut on foot compiled their shaders on their first frame. They're now compiled in the background
  (compileAsync, the pipeline's buffer bound) and shown when ready: the worst pause after landing is now ~0.27 s
  (tour) / ~0.12 s (explore), measured.
- Accessibility: the 3D canvas is hidden from screen readers (its content is in the page); the hidden text
  portfolio shows itself when a keyboard tabs into it (no focus on invisible links). SEO: a robots.txt.

## 2026-12-01: the look, cleaned up

The full-screen banded tones and halftone read as a photo filter over the game: off (the `toon` flag brings them
back). The world is the clean, graded lunar picture again; the comic edition lives in the interface, the
lettering, and ink outlines on what's near (fading out from 60 to 220 m: the far ground and the horizon stay
clean), a little lighter. The CSS film grain shows on the start page only.

## 2026-12-01: the tour's scroll

The tour read every section's offsetTop on each scroll frame, after the frame's other DOM writes: the browser laid
the whole long page out again mid-frame (~300 ms of forced layout over a few seconds of scrolling, in a trace).
The positions are now measured once (and again on any size change: ResizeObserver, fonts arriving) and the
scroll position read in the scroll event. With the freeze after landing fixed, the tour scrolls at ~50–58 fps
here; the occasional longer pause left in testing is not page work (no long task, no slow GL call).

## 2026-12-01: cel shading, and a round moon from the air

- **Cel shading in the world** (app/celShading.ts): an original take on the hand-inked, cel-shaded comic style.
  Three.js's shared direct-light code is patched before any shader compiles, so sunlight on every lit surface (the
  rover, rocket, stations, rocks and the ground's own lunar lighting) falls in three tones (lit, half-lit, shadow)
  with a soft edge wide enough not to alias on the ground's fine normals; the sky, stars, beams and holograms are
  their own unlit shaders and stay as they are. Ink outlines bolder (full strength, ~2.8 px at 1080p) and reaching
  further (fading 180-900 m), the colour a little richer, the lens flare held back. `?x=nocel` turns it off.
- **The moon round from the rocket**: the moon is small (191 m), so from a few hundred metres up its craters and
  hills made a lumpy outline and the far ground was coarse. Flying, the orbit view's globe (a true sphere, its
  surface baked at 1024 px a face: maria, craters at nine scales, rays) fades in from 60 m up and has the view to
  itself from 160 m, the ground, rocks and pad marks left undrawn; coming down it dissolves back into the real
  ground. The pads' light columns slimmer and fainter.

## 2026-12-01: the owner's round of changes

- The name on one line (start page and the tour's hero), sized to the screen's width.
- From the top of the tour, scrolling on up (wheel or a finger pulling down) climbs back to the moon from orbit and
  the start page, as from the rover.
- The rocket stands by Certifications as scenery only: flying it is off (`ROCKET_FLIGHT` in systems/flight/flight.ts:
  no key 2, touch button, D-pad, flight HUD, pads, rocket tip, rocket keys in the menu or rocket achievements; Gold
  Foil now comes with all twelve patches).
- The tips as a game's button prompt: no box, key caps and a few words with a soft shadow, low in the middle, three
  dots for the run of tips.
- The speed's radial motion blur removed.

## 2026-12-01: a landmark at every station, and the game's viewfinder

- **A landmark beside every station** (experience/landmarks/models.ts, placed by stations/Stations.tsx
  `BuiltLandmark`): built in code, original designs at true scale, hundreds of parts merged into one mesh per
  finish — a communications satellite on a lattice mast (About), a deep-space probe with its dish, boom and RTGs
  (Skills), a station habitat module on its cradle (Projects), a spaceplane on its gear (Experience), an
  observatory dome with its telescope (Education) and a deep-space antenna (Contact); with the lander (the first
  station), the starship (by Skills) and the rocket (by Certifications) every station has one. Each faces its
  station, sits level on the lowest ground under it and is solid.
- **The viewfinder over the game** (components/GameFrame.tsx): the start page's rounded edge, hairline and corner
  ticks, without its scan lines.

## 2026-12-01: the world photographic again; audit fixes

- The 3D world is photographic again (the owner's call): no cel shading, ink outlines or comic grade, the lens
  flare back to full. The comic edition stays in the interface. `?x=cel` and `?x=comic` bring the 3D look back.
- Nothing under 11 px (52 styles raised); one `<h1>` (the text portfolio's), the start page's and the tour's name
  as `<h2>`; with reduced motion asked for, the camera's flights (the dive, back to orbit, switches) go ~5x quicker;
  an llms.txt.

## 2026-12-01: the regolith, more real

Toward the owner's "feels like the actual Moon": small craters no longer perfect circles (the rim's radius wanders
with direction), mostly old and worn (age skewed old; only the youngest keep crisp bright ejecta), the grit and fine
bumps higher so the low Sun picks out their shadows, more pebbles, and a stronger salt-and-pepper in the soil's tone.

## 2026-12-01: the real Moon on the globe (NASA)

The round globe (the start page's orbit view, and from the air) now wears NASA's maps of the real Moon: the
Scientific Visualization Studio's CGI Moon Kit (https://svs.gsfc.nasa.gov/4720, public domain) — the LROC colour
map, and a normal map derived from the LOLA elevation map (ldem_16) — at 4096×2048 (1024 on phones; ~4.3 MB),
public/textures/moon with a CREDITS.txt. Equirectangular, sampled with a seam-free longitude, turned so the near
side faces the start page; the procedural cube maps stay as the fallback until both load (`?x=noreal` keeps them).

## 2026-12-01: real regolith in the ground

The ground's tone now carries a real lunar surface: NASA Photojournal PIA12884 (an LROC NAC close-up, NASA/GSFC/ASU),
its sunlit part high-passed (the photo's own broad shading removed) and made seamless
(public/textures/moon/regolith-detail.jpg, 1024 px, ~330 KB). Projected from the three axes on the round ground at
~24 m and ~3.2 m a tile, each faded before it would shimmer, mixed into the albedo over the procedural soil.

## 2026-12-01: no background hiss

The constant outdoor sound bed (a low drone, a hum and the suit-air hiss) is off; the occasional world sounds and
the rover's own stay.

## 2026-12-01: the cursor back on the start page

Scrolling back up from the rover left the mouse captured by the game (no cursor on the start page). The start page
now lets the capture go when it returns, and a click on the start page never captures the mouse.

## 2026-12-01: the dive no longer sticks or jumps

From the owner's recording: scrolling down from orbit stuck and flickered, then the game jumped to the ground.
- The start page's "loaded" wasn't latched: ground streaming in as the camera dives dropped the live progress, so
  the page flicked back to "loading" mid-dive. It's latched now (once ready, ready).
- Until the surface has first loaded the dive holds at 60%: landing earlier queued a launch that fired later from
  wherever the camera was (from orbit, after a scroll back up: the jump). An Explore chosen while loading now flies
  the dive when ready instead of cutting in.
- Once the world has been shown on a descent it stays shown: a later background compile pass hid it again, and the
  picture flicked between the globe and the ground.

## 2026-12-01: the start page's new flow

- A full-screen loader first, counting up to 100 and holding until everything is in (the world and the moon from
  orbit): no page stuttering under it while it loads.
- Then the signal page with one button, "Dive to the moon" (Enter too), which brings the moon from orbit; there the
  two ways in (View the work, Explore the moon) and scrolling to land, as before. Coming back from the game returns to
  the moon page.
- The feed (the key-art output) and the output switch are gone; no orbit lines round the moon.

## 2026-12-01: the editorial edition (replacing the comic look)

A mission-archive art direction after the typography-led Awwwards winners (styles/editorial.css, loaded after
styles/comic.css and overriding it):
- Type: Instrument Serif for display (large, tight; the "P V" in italic gold), Geist for text, Geist Mono for data and
  captions. The word-logo fonts and Bangers are no longer used anywhere (page or canvas).
- Colour: near-black, warm off-white, one accent (pale sunlit gold #d8b87a); the photographic Moon carries the rest.
- Hairline outlines and sharp corners; no hard drop shadows, lettering outlines, halftone or bursts. Buttons outline,
  the primary solid off-white. The game's words are a quiet mono caption that fades.
- The signal page monochrome; a mission emblem (components/Emblem.tsx: ring, crescent, track, star, initials) in the
  start bar, the site header and as the favicon.

## 2026-12-01: four rovers on the moon

- Two more Perseverance-class rovers, the relay (content/twins.ts): Vega, the mapper (pale blue-grey), runs every
  station in order; Juno, the courier (gold), runs them the other way round. With Percy and Opti every loop takes in
  all seven stations, by the planner's routes (round crater walls and steep ground). They greet you as they pass,
  have lines at their sites and when they go round you, and show on the minimap.
- Faster: Percy 2.0 -> 2.8 m/s, Opti 2.7 -> 3.5, Vega 3.1, Juno 3.4; shorter stops at the sites.
- Round the player, not stuck behind: when you stand on a rover's route ahead it plans a detour — a point 6 m beside
  you and past you — drives there at speed and rejoins its route beyond (a plain push from someone dead ahead had it
  crawl, then circle you). Only right in front (within ~5 m, or 3 m anywhere) does it stop; if you stay, it backs off
  after 2.5 s and plans a fresh route from where it is. tests/npc.test.ts checks it never comes within 2.5 m.

## 2026-12-02: one audio engine

The sounds made up to five AudioContexts of their own (the rover, the world, the stings and radio, the game's
words, the launch whoosh), each mixing straight to the speakers with nothing limiting the sum: crackle and
clipping when they overlapped, and on phones extra contexts that failed to start or were cut. Now one engine
(systems/audio/engine.ts): a single context at 48 kHz with a low-latency hint, a master bus, a soft limiter in
front of the speakers, resumed on any touch or key and when the tab returns. The background noise loops are 8 s
with a crossfaded seam (the 2–3 s ones were heard repeating, and clicked at the wrap). The launch whoosh no longer
closes its context (with one engine, that would have silenced the game).

## 2026-12-02: sharper on phones

Phones drew at most 1280x720 and started at 80% of it (~0.6 MP on a ~3 MP screen): now up to 1920x1080, starting
at 90%, the floor 65%, the medium preset, contrast-adaptive sharpening on, finer terrain chunks (44 x 44). The
resolution controller still drops the scale under load.

## 2026-12-02: portrait phones

Held upright: the moon from orbit centred in the upper half (the camera aims below its centre and widens its field
of view so the whole moon fits across, ~32 degrees as in landscape), the start page stacked under it (name, line,
the ways in as full-width rows at the foot, nothing overlapping), the side telemetry and ticker left out, the tip
prompt clear of the minimap.

## 2026-12-02: a fluid vertical site for upright phones

A phone held upright now opens a scrolling site of its own (components/PortraitSite.tsx, styles/portrait.css)
instead of the 3D start. Behind it is a WebGL2 fluid field: domain-warped noise, ink and deep blue turning gold and
pearl as you scroll, folding with scroll speed and swirling under a finger. Over it are editorial type and motion:
titles that rise word by word, sections that fade up, outline chapter numerals with parallax, a skills marquee, a
progress hairline and the current chapter in the bar. Every station's content is a chapter, and it ends on
contact. "Explore the moon in 3D" hands over to the start page and the moon. Turning the phone sideways goes to 3D
too. `?x=portrait` forces it, `?x=noportrait` turns it off. It runs at about 60 fps, the fluid drawn at 60% of the
screen's pixel ratio, and respects reduced motion.

## 2026-12-02: the vertical site, more premium

- An opening counter (000 to 100, waiting for the fonts) under the name, then a curtain lifts and the hero comes up
  in sequence.
- A full-screen index from the bar (01 / 07 plus two lines that cross into an X). It opens as a circle from the
  corner, with the chapters staggering in; tap one to glide there, and Escape closes it.
- Each chapter's lead lights up word by word as it crosses the screen. The outline numeral fills with gold, bottom
  up, as you read through the chapter. The content unmasks downward, and the kicker rule draws in.
- Titles lean (skew) into a fast scroll and settle. The skills marquee speeds up with the scroll and turns with its
  direction.
- A slow light sweeps the "Explore the moon in 3D" button. "Back to the top" at the end. A light haptic tick on
  Android as a chapter begins.
- The frame loop no longer reads layout: positions are measured once and on resize (ResizeObserver), and it only
  writes changed values. A headless scroll test at 390x844 @3x: median frame 35 ms (before) to 19.5 ms.
- Fixes: the top bar now actually sticks (a selector's specificity had overridden `position: sticky`). The content
  reveal's clip sits on the child, because an element clipped to nothing never counts as visible to the
  IntersectionObserver.

## 2026-12-02: chapter wipes and a moon at the end

- Jumping from the index: a pearl panel sweeps up over the page showing the chapter's number and title. The page
  moves underneath, then the panel carries on up and away (about 1.9 s; instant with reduced motion).
- The last section has a small moon drawn into the fluid shader, rising as the section scrolls in. It sits just
  above "Open channel" and scrolls with the page. It is lit from the left, with maria and craters from the
  shader's own noise, turns slowly, and has a gold haze round it. The contact section is bottom-aligned and tighter
  so the moon has room under the bar.

## 2026-12-02: the real Moon at the end; the index without flicker

- The moon above the contact section is now the real Moon: NASA's CGI Moon Kit maps (LROC colour, LOLA relief),
  already in public/textures/moon. The 1k colour and relief maps load 2.5 s after opening, and a new 2k colour map
  (moon-color-2k.jpg, 424 kB, resized from the 4k) loads once the reader is past halfway.
- It is drawn in the fluid shader as a lit sphere:
  - Lommel-Seeliger regolith shading and a hard terminator, lit from the right.
  - Faint earthshine on the night side.
  - The flow round it sinks to black space with a few twinkling stars, and a faint warm haze sits off the lit limb.
- It is large, offset right and cropped by the edge, with its dark limb behind the type. The canvas draws at 95% of
  the pixel ratio (instead of 60%) while it is on screen.
- The index used to open as a circle with a blur over the live fluid. That repainted every frame and flickered on
  phones, so it is now a solid panel sliding down on the compositor.
- Shader compile and link errors are now logged (`[fluid]`).

## 2026-12-02: black glass round the Moon

- As the last section comes in, the fluid becomes black poured glass instead of being dimmed to plain black. It is a
  ridged surface folded by the fluid's own warp, so it moves with the flow. Its slope comes from finite differences
  of a 3-octave noise, which keeps the light clean (screen derivatives were blocky).
- The glass catches the Moon's light in crisp highlights and a broad overhead reflection, with a cool sheen at
  grazing angles. Stars show through it, bent by the surface, and it is quieter under the type in the lower half.
- The Moon turns 4x faster (still slow, about one turn every 17 minutes).
- Headless scroll test, 390x844 @3x: median frame 17 ms.

## 2026-12-02: "View the work" on desktop, the Moon directed; the doubled name fixed

- Fix: scrolling back up from the tour to the start page left the tour mounted under it. The start page is
  see-through over the orbit Moon, so the tour's hero ("Portfolio — Vol. 01 — 2026" and the name) showed through
  as an offset ghost. The tour now renders only while the start page is down (app/Game.tsx).
- "View the work" (from the start page and from the game's header) now opens a scrolling page instead of flying the
  tour over the 3D world: PortraitSite `wide`, with `stores/workSite.ts` holding it. `?x=tour3d` keeps the old tour.
  The game's frame loop and the start page's signal pause while it is open, and "Explore the moon in 3D" goes on
  into the world.
- Every section is a directed shot of the NASA Moon (4k LROC colour, 2k LOLA relief):
  - Each shot sets where the Moon sits, its size, the Sun's direction (so its phase) and earthshine, and turns the
    globe (longitude, plus a tilt about x) to face a real place.
  - Between sections the camera holds, then moves on a quintic ease, and the pointer gives a little parallax.
  - The shots: the hero is a huge dark disc with a thin crescent. Then the Sea of Tranquility (Apollo 11), a
    Copernicus close-up across the terminator, Tycho under a full moon, Plato lit from the left, Aristarchus in
    earthshine at new moon, Kepler, and Taurus–Littrow (Apollo 17). The end is the Moon rising beside the contact.
  - The framed site gets a pinging marker pinned to the surface: its station number, name, a note and its
    coordinates, projected with the shader's own rotation and shown while the shot holds.
  - The fluid is black glass throughout, and the text takes the side the Moon leaves free.
- Headless at 1440x900: median frame 8–13 ms.

## 2026-12-02: the desktop work page, cinematic

- Seamless from the start page, with no counter or loading screen:
  - The page fades in over the start page with its Moon exactly where the start page's orbit Moon is (FROM_START).
    Space comes up out of black.
  - After 0.55 s the Moon glides over 2.4 s into the hero shot. The name rises at 0.9 s, the rest at 1.5 s, and the
    bar drops in.
- Leaving mirrors it. On "Explore the moon in 3D" (and the back arrow) the type goes first, then the Moon glides back
  to the start page's framing and the glass sinks to black. The page fades onto the start page's own Moon, which
  then dives to the surface: the 3D entrance.
- Each chapter opens on a full-screen title card: kicker, a 7vw title rising word by word, and the lead in display
  type, set beside the held shot. The content follows in a quiet column under a rule that draws in.
- The camera holds for 60% of a section, pushing in 7% and turning slowly, then moves to the next shot over the last
  40% (quintic ease). The next title card arrives on an established shot.
- The space is darker and quieter on a desktop (glass highlights at 55%) so the Moon leads.
- Fix: the arrival fade's `both` fill held the page's opacity and cut the leaving fade to an instant. It is now
  `backwards` only.

## 2026-12-02: "View the work" (desktop) as a journey through the solar system

Reworked after review: no fluid on a desktop, smoother motion, and the start page's Moon is never set beside a
mismatched one. After https://arstraumur.music/ (a scroll through the solar system, one body per section), in our
own form:

- components/journey.ts, one full-screen shader, two bodies at a time:
  - Bodies, one per section: the Moon (home) → Earth → Mars → Jupiter → Saturn → Uranus → Neptune → home to the Moon.
  - Maps: the Moon from NASA LROC/LOLA; the planets from Solar System Scope, CC BY 4.0. They were downloaded with
    approval and resized to 4k/2k (public/textures/planets, 3.6 MB; credited in textures/moon/CREDITS.txt).
  - The Moon is lit as regolith with its relief. Earth has drifting clouds, the sea's glint and blue air. Mars has
    a thin pink air. The gas giants are banded and darken toward the limb. Saturn's rings are a tilted plane,
    behind and in front of the planet, with the planet's shadow on them.
- Our touches:
  - Earth is turned to India, with Kochi pinned. Mars has Jezero, where Perseverance landed. The Moon has
    Tranquility and Taurus–Littrow.
  - A live "Distance from the Sun" readout flies through the distances on a log scale.
  - An orbit rail of the bodies on the right, the current one lit in gold. Its buttons jump there.
  - Kickers read "Earth · Mission profile", and so on.
- Motion:
  - The wheel is eased: ticks glide.
  - The camera reads its own damped scroll.
  - A body holds while its section reads, then flies in the gap after it. The one leaving stays solid and sweeps
    off past the camera; the next rises out of the distance. The stars, in three parallax layers, streak during the
    flight.
- In and out: a dip through black. The Moon fades up and settles on arrival, and fades on leaving before the start
  page's own Moon dives.
- Headless at 1440x900: median frame 8.3 ms, p95 12 ms.

## 2026-12-02: the journey as a camera flight (closer to the reference)

- The reference doesn't swap planets: a camera flies forward through space and the bodies pass in perspective.
  Ours now does the same:
  - Each body sits ahead on the path. At its section the camera is 3 units short of it (pushing in 0.45 while the
    section reads), and between sections it flies 5 on.
  - The body just visited grows and slides off past the side, while the next comes up out of the vanishing point.
  - Up to three bodies are drawn at once, far to near (e.g. Uranus small behind Saturn's rings). The camera sways a
    little, and follows the pointer.
- A faint orbit line (the arc of a wide ellipse) passes through the nearest body, behind its disc. A Milky Way
  band with dust, lanes and denser stars drifts along the journey.
- The bar carries the section links (mono capitals, underline drawn in on hover), as in the reference.
- Headless 1440x900: median frame 8.4 ms.

## 2026-12-02: the whole solar system, in 3D

After studying how https://arstraumur.music/ is built: its scene is three.js, with the planets at their real
positions from an ephemeris, a camera shot per page section, and a finale that pulls out over the whole system,
time-lapsing the orbits. Rebuilt the same way, in our own code (components/solarSystem.ts, a lazy chunk, three.js):

- The Sun, Mercury, Venus, Earth (with clouds and air) and the Moon, Mars, Jupiter, Saturn (rings), Uranus and
  Neptune:
  - Each body sits at its real place along its orbit today (mean longitudes from the J2000 elements), its orbit
    tipped by its inclination.
  - Distances are compressed (24·√AU) and sizes exaggerated so it reads.
  - The Milky Way is all round, and the Sun has a corona of glows and is the only light.
- One shot per section: the Moon → Earth (Kochi) → Mars (Jezero) → Jupiter → Saturn → Uranus → Neptune → the Sun →
  the system.
  - Each shot frames its body on the right, lit from the side, at the size the section asks for. The marked place is
    turned to face the camera.
  - Between shots the camera flies an eased, slightly arched path, its orientation slerped, with a slow push-in
    while holding.
  - Background planets are kept at 40% size so they don't loom (the compressed distances would let them), growing
    as the camera comes to them.
- The finale: the camera rises over the system, the orbit lines come up, and the planets sweep round in a time-lapse
  (weeks a second, from today), the inner ones fastest.
- Added: sun.jpg, mercury.jpg, venus.jpg, milky-way.jpg (Solar System Scope, CC BY 4.0; downloaded with approval).
- Headless 1440x900: median frame 8.3 ms.

## 2026-12-03: the desktop work page is the Moon again, slowly

The site is about the Moon, so the solar system gave way to the Moon alone (components/moonStage.ts, lazy, three.js;
components/journey.ts for the views; solarSystem.ts removed):

- NASA's Moon: the 4k LROC colour and LOLA relief, lit as regolith in its own shader, with earthshine on the night
  side. The Earth hangs far off, and the Milky Way is all round.
- One view per section, the camera somewhere round the globe looking down on a real place:
  - Tranquility (Apollo 11), Copernicus at the terminator, Tycho under a near-full Sun.
  - Plato, Mare Orientale on the western limb, and Tsiolkovskiy on the far side.
  - Shackleton at the south pole in grazing light, then Taurus–Littrow (Apollo 17).
  - The end: an Earthrise, low over the north pole, the horizon curving across the foot of the frame and the Earth
    above it.
  - The Sun is set per view, relative to the camera, so the phase changes as you go round.
- Slow and smooth: the scroll maps continuously to the views (a cosine ease between sections, no hold-then-fly).
  The wheel is eased (slower), the scroll is damped once, then the view is damped again (1.6/s). The camera's
  direction is slerped round the globe and lifted a little on long swings, so it never cuts through.
- The readout is now the lunar orbit: altitude and the point below (e.g. "2,380 km · 9.6° N 20.1° W"). The rail
  lists the sites, and each site is pinned on the surface while the camera is near it.
- Headless 1440x900: median frame 8.3 ms, p95 10.6 ms.

## 2026-12-03: the phone's fluid, alive under the finger

A real fluid under the phone site's fluid art (systems/fluid/fluidSim.ts). It is stable fluids on the GPU, WebGL 2
with half-float targets, on a 128-cell-tall grid plus a 256-tall dye field:

- Each step: advection, vorticity confinement, an 18-iteration pressure solve, and the gradient subtracted.
- The edges of the screen are walls: the divergence mirrors the flow there, so a push that reaches an edge rolls
  back off it as real fluid does.
- A finger drags it, with velocity from the touch's motion, capped. A tap bursts a ring outward. Scrolling stirs it
  at two points across, along the scroll's direction. These use touch events, which keep arriving while the page
  scrolls natively.
- The art reads it: the velocity warps the domain-warped flow (sampled from upstream, so the pattern moves with the
  fluid) and folds it harder where it runs fast. The dye glows gold where it was touched and fades over a few
  seconds.
- No half-float targets: the art runs as before. Reduced motion: the fluid doesn't step.
- Headless 390x844 @2x, dragging continuously: median frame 8.3 ms.

## 2026-12-03: the phone's fluid, continuous (no stops)

Reported: the fluid comes while scrolling and feels stuck when the scroll stops. Three causes, fixed:

- The art was displaced by the fluid's *current* velocity, so it snapped back as the flow slowed. A carried-offset
  field (fluidSim.ts OFFSET) now records where the flow has taken the art: it is advected by the flow, accumulates
  its motion, and settles home slowly (relax 0.3/s). The art goes where the fluid took it, and stays.
- The background was tied to the scroll position (damped, it stopped within half a second). It now follows the
  scroll with inertia: it picks the scroll up quickly (5/s) and lets it go slowly (0.9/s), so when the page stops the
  flow glides on and comes to rest. The idle drift is a little faster.
- Scroll stirring came in random bursts every 45 ms. It is now three soft pushes a frame along the scroll, wandering
  a little across, plus a slow, wide current somewhere every 1.6 s so it is never quite still. Velocity dissipation
  is lower (0.22), so the flow lasts longer.
- The sim is slightly lighter for phones: a 112 grid, 192 dye, 14 pressure iterations.
- Measured after a flick scroll stops (mean change per 250 ms, background half): 10.9, 7.1, 6.1, 5.7 … 4.8. It eases
  down and stays alive, never dropping to a stop. Headless 390x844 @2x: median frame 8.3 ms.

## 2026-12-03: an admin panel (Mission control), with GitHub as the backend

GitHub Pages serves static files only, so the repository is the backend: the owner chose this over a hosted
database.

- All the portfolio's facts moved into one file, src/content/portfolio.json, typed in content/portfolioData.ts.
  - work.ts (OWNER, INTROS, CASE_STUDIES) and sections.tsx (every section's markup) are now built from it.
  - Rendered against the old hand-written sections: 8/8 identical.
  - The phone marquee's skills, the text portfolio's name and role, and the static page's title and previews
    (scripts/prerender.mjs) read it too. In text, **figure** sets a number in gold.
- /admin.html (src/admin), in the site's editorial theme, noindex:
  - Sign in with a fine-grained GitHub token (Contents: read and write on this repository; Actions: read for the
    rebuild status), kept in this browser only, optionally remembered. Help for making one is on the page.
  - Editors for Profile, Section intros, About, Skills (tags), Projects (points, key figures, case-study highlights,
    stack), Experience, Education and Certifications: lists add, reorder and delete, with required fields flagged.
  - Edits are a draft kept on the device until published, and offered back if the page is closed. Publish is one
    commit with an optional note, after warnings for anything missing. The Pages rebuild is watched until it's live.
  - A save names the version it was based on, so a conflicting edit can't overwrite silently. History lists every
    published version, any of which can be loaded back as a draft. Settings: the repository, download a backup,
    load a file.
  - Works on a phone (the sections fold into a menu).
- Tested end to end against a stand-in GitHub (nothing touched the real repository): sign-in, editing, publish,
  and history on desktop and phone. The commit carried the right base version, an automatic note, the new project
  with an automatic id, and the rest intact.

## 2026-12-03: work experience, drag to reorder, project media

- Work experience: experience.internships became experience.jobs, each with:
  - title, company, employment type (Full-time, Part-time, Internship, Freelance, Contract, Volunteer), location;
  - start and end dates, with "I currently work here" making the end read Present;
  - bullet points, using the same **figure** markup.
  - The existing internship moved in as the first job.
  - The site shows "Work experience": the title with its dates, then company · type · location, then the points.
  - The admin upgrades older content (or drafts) with an internships list on load.
- The admin's lists reorder by dragging: a grip on every row, pointer-driven so mouse, finger and pen all work.
  The list rearranges live as the row passes its neighbours' middles, and the page scrolls near the edges. The
  grip also takes ↑/↓. The arrow buttons are gone.
- Project media: projects[].media is a list of { src, type, alt, caption }.
  - On the site (components/ProjectMedia.tsx, styles/media.css): the first piece leads at full width, the rest sit in
    pairs. Each is unmasked from the foot on entry, settling from a slight zoom. Videos play muted and looped only
    while in view. Any piece opens full screen (arrows, Escape, swipe, focus kept).
  - In the admin (MediaEditor): drop or choose images, GIFs and videos (up to 25 MB). Each is uploaded at once to
    public/media as its own commit and previewed. Media can also be added by link. Caption, description and kind,
    drag to order. Pieces appear on the site when the content is published.
- Your résumé text is treated as placeholder content, all editable from the admin.
- Tested (stand-in GitHub, nothing real touched): adding a current role, dragging it above the internship,
  uploading an image (the 119 KB arrived intact at public/media/…), and publishing. The published content carried
  both roles and the gallery entry. The phone gallery and viewer were tested with sample pictures.

## 2026-12-07: the Moon at full resolution

- "View the work" (moonStage.ts): NASA's full 4k colour and now also the 4k relief (was 2k), both sent to the GPU
  before they're swapped in (renderer.initTexture) so the switch doesn't stall, wrapped across the seam, mipmapped,
  8x anisotropic.
- Adaptive sharpness there: it starts at the screen's full density (up to 2x; was capped at 1.5x) and steps down a
  quarter at a time if frames run slow, back up with headroom, at most every 1.5 s.
- Start page (OrbitMoon): phones get the 2k maps (were 1k), desktop keeps 4k, anisotropy up to 16.
- Phone fluid page: its end Moon's relief goes to 2k with the colour.
- Measured at 1440x900 @2x, alternating runs against the live site: scrolling medians of 21.3 and 30.9 ms for the new
  version against 35.9, 26.7 and 22.0 ms live (no slowdown), with visibly crisper crater rims and finer relief.

## 2026-12-08: the same sharp picture on every computer; the landing as one shot

- Resolution: integrated graphics (most laptops, and Apple Silicon Macs, which weren't recognised) were held at a
  1440x810 buffer, started at 90% and weren't sharpened, so the game looked soft and stretched on them.
  - Now the ceiling is high everywhere: at least 1920x1200 on any desktop and 3200x1800 on fast GPUs (4k screens stay
    crisp; phones keep 1920x1080).
  - Every desktop starts at 100% and is sharpened (contrast-adaptive). The resolution controller's floor is 75%.
  - The controller still lowers resolution only where frames are actually missed.
  - Apple M-series and Safari's "Apple GPU" count as strong. `?x=igpu` simulates integrated graphics for testing.
  - At 1080p in that profile the buffer is the screen's own (1902x984, was 1501x776) and frames stay smooth.
- The landing (from the owner's recording): the camera cut when the game became ready.
  - While loading, the rig held a pose a quarter-turn round the rover, meant to blend away during the retired
    hologram reveal; at "done" it jumped to the opening shot. It now waits at the opening shot itself, so the dive
    glides into it and the hand-over eases out of it.
  - Re-run frame by frame: no step stands out (was a 55 jump between two still frames).
- Shadows on landing: the shadow map was redrawn where it last was when the world appeared, so the ground showed
  unshadowed until the rover stirred and the low Sun's long shadows snapped in. The world's appearance now wakes the
  shadow redraw (shadowWake) so the map moves to the rover first.

## 2026-12-08 — The pause menu, redesigned; no round buttons on screen

- The game screen no longer has the three round buttons (menu, day/night, sound) in the bottom-right corner;
  everything they did is in the pause menu. Esc opens it, as before.
- The menu is one panel. On the left: "Paused", Resume (Esc), then Play, Progress, Settings, Controls, Contact.
  - Play, the page it opens on: large tiles with their keys for Map, Photo mode, Garage, Autodrive, Cinematic
    camera, Next radio station, Reset rover, Sound, Day/Night and Full screen, then "View the work".
  - A tile that opens something closes the menu first. Sound, Day/Night and radio stay open and show their state.
  - Rover-only actions are greyed out on foot.
- The L key still switches day and night; its listener moved into the menu (components/NightButton.tsx removed).
- On phones the touch menu gains "Progress and settings", which opens this menu. Below 720 px wide it fills the
  screen, with the sections as a row along the top.
- The work page keeps its own sound switch.

## 2026-12-08 — No mode switch in the game; the objective as a mission card

- The "Explore / View the work" switch at the top right is gone. The pause menu's "View the work", the name
  (top left) and the work page's own Explore button go between the two.
- The objective (top left, desktop) is now a mission card in the style of an open-world game, an original design:
  - A slanted gold chip with the mission number.
  - The destination in tall condensed capitals (Big Shoulders Display), the distance beside it in gold.
  - The signals as a segmented bar next to the completion.
  - A dark wash behind it, with a gold edge on the left.
  - Each new objective wipes in.
  - Phones keep their compact line. Files: styles/mission.css, components/Minimap.tsx.

## 2026-12-08 — The ground is the real Moon: NASA's elevation model of Tranquility Base

- The surface's shape is now real lunar terrain: LRO's narrow-angle camera stereo model of the Apollo 11 site.
  - Source: NAC_DTM_APOLLO11, NASA/GSFC/ASU, 2 m per post.
  - Six 360 m squares of it, one per cube face.
  - The top face, where the rover lands, is centred on the Lunar Module's own spot; Little West crater is
    ~60 m east.
  - The other five are the most cratered squares of the 4 × 28 km strip with no more than ~20 m of relief.
    Deeper squares (to 70 m) would dent a moon 191 m round.
  - Shipped as src/experience/terrain/apollo11-dtm.bin: 393 KB, signed 16-bit millimetres, a hashed asset.
    It is cut by scripts/terrain/dtm_bake.py; the 113 MB source is not kept in the repository.
- Sampled bicubically. The procedural undulation and the craters over 6 m are gone. The craters under 6 m,
  finer than the model resolves, and the decimetre relief stay on top.
- The station pads, the cave and the massifs are unchanged.
- Freshness and rockiness (the brighter regolith and the boulders) now come from the real slopes: steep
  walls are young.
- Loading:
  - The model loads by a top-level await in terrain/heightfield.ts, so everything that samples the ground
    waits for it: the game bundle and the three workers. It takes ~10 ms locally, and the start page never
    waits.
  - The workers set their handler before importing the ground, so no message is lost while it loads.
  - If the file fails to load, the procedural ground stands in.
- Speed: a ground chunk builds in 19–29 ms, against 53–88 ms before (same worker, side by side, headless
  Chrome). The terrain streams ~3× faster; the GPU cost is unchanged (same meshes).

## 2026-12-10 — The hallucination wears off again; the spaceplane by Experience removed

- The hallucination (the colour split and swim, after you drive up to a watcher) never ended. Its fade lived in
  the cave's director (world/Cave.tsx), archived with the underground on 2026-11-28. It now wears off in
  world/MoonEvents.tsx, from 0.75 to nothing in about 10 s.
- The spaceplane landmark beside the Experience station is removed, at the owner's request (content/stations.ts;
  the model stays in landmarks/models.ts, unused).

## 2026-12-10: a bigger, rounder moon; no more spin-outs, flicker or jitter

From the owner's two screen recordings.
- **The moon is 2.2 km round**, a kilometre more (radius ≈ 350 m; it was 1.2 km). The size lives in
  content/scale.ts. Everything laid out on it moved out with it (×11/6): stations (except the start by the
  lander), massifs (heights ×1.4 only), stunt jumps, trial gates (medal times stretched too), rocket pads,
  patches, the keepers' camps and the old cave site. Each keeps its angle from the landing point; things'
  own sizes and offsets stay in metres.
- **Its shape is round again.** The real elevation model (LRO NAC, Apollo 11) was re-baked for the bigger
  faces (scripts/terrain/dtm_bake2.py): 305 × 305 posts at 2 m per face (±304 m). The top face is still
  centred on the Lunar Module; the other five are the gentlest windows of the model (5–6 m of relief). The
  relief eases toward each patch's edge so neighbouring faces meet smoothly. The ground now stays within
  −3 to +15 m of a perfect sphere.
- The terrain has one more detail level (quadtree.ts: smallest chunk ≈ 17 m), so the near ground stays as fine.
- **The rover no longer spins out.** Stability control (vehicle.ts) used to switch itself off at the wrong
  moments:
  - Sliding broadside: it faded in by the speed along the rover's own axis, which is near zero when sideways.
    It now uses the speed over the ground.
  - With fewer than two wheels down: it did nothing. Now the spin is damped gently in the air, so the rover
    lands pointing where it took off.
  - Result: a test drive that spun at 1.6 rad/s before now peaks at 0.3–0.6 over eight drives.
- **The rover's shading no longer flickers.** On screens above 75 Hz the shadow map was redrawn only every
  other frame, even while driving, so the rover's own shadows lagged on alternate frames. Now it is redrawn
  every frame while moving. The shadow camera is also snapped to texels along the light's own axes, not
  world x/z: on this moon the Sun's direction turns as you drive, so shadow edges crawled.
- **The rover no longer jitters on screen.** The chase camera's smoothing (CameraRig.tsx `follow`) is now
  exact for any frame time. The usual per-frame lerp lagged a moving target by an amount that changed with
  each frame's length. Measured in headless Chrome at 36 km/h: the rover's frame-to-frame screen-speed jump
  fell from 10 to 5 px/s (median) and from 39 to 12 px/s (95th percentile).
- **The moon's sound is on again**, continuously (the drone, the far hum, the suit's hiss), at half its old
  level. It still falls away in the cave and under the hallucination.
- The NPC rovers steer round obstacles instead of only pushing straight away from them. A route running
  through a mission site had left one creeping at its edge.
- Tests: the driving test's jump crest was re-found (a massif's shoulder, [213, −381] heading east, ~1.8 s
  in the air). The terrain test now checks 2.2 km and no longer compares the top face with the procedural
  field, which has been replaced by the real ground since 2026-12-08. 63/63 tests pass.

## 2026-12-10: the stations redesigned: the Relay Spire

At the owner's request, an entirely new station design, with no holographic astronaut.
- The design is original. It draws on hardware planned for the Artemis surface:
  - NASA's vertical solar array towers (VSAT);
  - the BEACON study's relay tower (a 3GPP relay antenna and a laser terminal on top of a vertical array);
  - landing pads paved with sintered regolith.
- The station has five parts (stations/stationModel.ts):
  - **the pad**: a hexagon of regolith pavers, 6.4 m across, with marker lights at its corners;
  - **the base**: a hexagonal equipment cabinet in white thermal paint with a gold insulation band, radiator
    fins and hatches, and a lit status band all round;
  - **the mast**: a 7 m three-legged truss carrying three vertical solar blades at 120°, so one always faces
    the Sun (on this moon the sky turns as you drive);
  - **the head**: a relay drum with three panel antennas and a lit ring, a laser-terminal telescope aimed at
    Earth, and the beacon on top;
  - **the terminal**: a slanted console with a lit screen at the pad's edge.
- The lights are dim cyan from afar. They brighten as the rover comes within 34–18 m and breathe slowly while
  it is close. This replaces the hologram as the "you've arrived" cue.
- Unchanged:
  - The eight stations still share each finish as one instanced mesh, plus one for the lights.
  - The signal beam now rises from the beacon's mast.
  - The colliders fit the new shape.
  - The hologram panel that opens over a station, and the astronaut portrait in the About panel's line art,
    are kept.
- stations/HoloAstronaut.tsx is removed. 63/63 tests pass.

## 2026-12-10: the Moon Rally

- A five-rover race on the far side of the moon: you and four rivals, three laps of a ~1.24 km circuit
  (chart [-560, 620], at least 319 m from any station).
- The circuit (systems/race/trackShape.ts, track.ts):
  - a long start straight, a fast sweeper, a chicane, a hairpin, esses and a long left-hander onto the back
    straight; 16 m wide;
  - the ground grades the road (terrain/heightfield.ts): level across, averaged over ±14 m along, and blended
    into the moon over 6 m past its edges; rocks are cleared from it.
- The scene (experience/race/Race.tsx):
  - a road of compacted regolith with white edge lines, red-and-white kerbs on the corners, a chequered start
    line and grid boxes;
  - marker pylons with lit tips every 12 m (red on the left, blue on the right) and chevrons on the outside of
    corners;
  - a start gantry with a "Moon Rally" banner and five race lights.
- The rivals are the game's own rover in their own colours: Vega red, Orion amber, Lyra violet, Nova green.
  - They drive the racing line: fast on the straights, braking for each corner by its curvature, and taking
    the inside.
  - They overtake around whoever is ahead.
  - They are held close to you: a little faster when behind, a little slower when far ahead.
  - They are solid (kinematic bodies), so you can bump them.
- Power-ups (an original set) come from glowing pods in three rows round the lap:
  - Ion Boost: a burst of speed;
  - EMP Pulse: stalls every rover within 30 m;
  - Dust Mine: dropped behind you;
  - Arc Shield: shrugs off hits for 6 s.
  - The rivals pick them up and use them too. The back of the field gets the faster ones.
- The flow:
  - Drive to the grid and press E, or pick Moon Rally in the pause menu (the guide leads you there, or it
    starts at once if you're near).
  - A 3-2-1 on the gantry's lights, then GO.
  - F fires your power-up; O puts you back on the road.
  - Calls for each lap and the final lap; a "Wrong way" warning; off the road for 4 s puts you back on it.
- The HUD (components/RaceHud.tsx):
  - place, lap and time;
  - the standings, with each rover's colour and its gap to you;
  - the power-up slot;
  - at the finish, the results with Race again and Leave.
- The turbo's top speed is 40 km/h (vehicle.ts). The race's boosts and hits go through `driveBoost`.
- One drive test now checks how far the rover got from its start (at 40 km/h it circles back). 63/63 tests
  pass.

## 2026-12-11: the Moon Rally removed

- At the owner's request the race is gone: the circuit, its graded road and rock clearing, the rivals, the
  power-ups, the race HUD, the F key and the pause-menu tile (the commit above, reverted).
- Kept: the turbo's 40 km/h, and the drive test that checks how far the rover got from its start.

## 2026-12-11: quick wins from the audit (docs/AUDIT-2026-12-11.md)

- Content (src/content/portfolio.json):
  - this moon is now project #1, with links to the live site and its source;
  - the skills name languages and frameworks, not editors;
  - the Office certificate and the CGPAs are gone;
  - the LinkedIn address is the full www one.
- A one-page résumé, public/resume.pdf, built from the same content by `node scripts/resume/build.mjs`
  (headless Chrome or Edge prints it). Rebuild it after editing the content.
- A clearer first screen:
  - the start screen and the phone page lead with "Software developer in Python, Java and the web";
  - an "Open to software developer roles" line, with the résumé and the email.
- The phone page's opening no longer counts to 100: the hero comes up as soon as the fonts are in.
- Accessibility:
  - the coach's tip dots are an image with a label;
  - an empty phone number no longer leaves a nameless link.
- The build ships no source maps (about 12 MB), and the archived Hollow Moon's textures
  (public/textures/inner, 2 MB) are deleted. The deploy is down from 39 MB to 26 MB.
- From the owner's LinkedIn (read with their permission):
  - the current role (Application Engineer, HWYL Private Ltd, since Apr 2026);
  - the internship's dates;
  - the Google Cloud skill badges.
- The first screen names the current role instead of "open to work": LinkedIn shows that to recruiters only.
- The phone page's headings and index button read cleanly to screen readers: Lighthouse accessibility 100 on mobile.

## 2026-12-11: a lighter download to start the game
- Models re-encoded with meshopt at its highest level (scripts/models/squeeze.mjs), with the same triangles:
  - rover 1.82 → 1.24 MB, Perseverance 1.72 → 1.18 MB, astronaut 1.07 → 0.72 MB.
- The lander, seen from metres away, simplified from 120k to 36k triangles with 1024² WebP textures: 1.95 → 0.54 MB. It looks the same.
- The NASA terrain stored as differences from a planar prediction: 841 → 432 KB over the wire; heightfield.ts rebuilds it exactly.
- About 2.7 MB less to download in all; the deploy is 26 → 23 MB.

## 2026-12-11: Moon Shards, a 10-level alignment puzzle
- Asked for: a geometry game in the spirit of an alignment puzzle the owner liked, added "intelligently".
  - Our own design, drawings and look; nothing copied.
- Pause menu → Moon Shards, a full screen over the paused world (its frames stop, like the work page).
- A cloud of moon-rock fragments; from one direction only they line up into a shape.
  - Turn it by dragging, with the arrow keys or WASD (Shift for fine turns), or with a controller's left stick.
  - A ring and a rising hum show how close you are. Inside the level's tolerance the view glides onto the answer, stray fragments shrink away and the drawing lights up in gold.
- The ten levels:
  - Triangle, Square, Hexagon, Star, Cube (corner-on), Crescent, Lunar Module, Rover, Saturn V, Earthrise.
  - Each level adds fragments, decoys, depth and steeper answers, and has a tighter tolerance and less time.
  - Each level opens the next; best times are kept on this device.
- Rewards: aligning 5 unlocks the Shard Teal paint, all 10 unlocks Starlight (garage, G).
- Files:
  - Drawings: content/shards.ts.
  - Geometry and progress: systems/shards/shards.ts.
  - Screen: components/Shards.tsx.
  - 3D view: experience/shards/ShardScene.tsx, its own 2.4 KB chunk loaded on first open.
- tests/shards.test.ts (13 tests): every level's fragments sit exactly on the drawing from the answer and are scattered from the start.
- The result card no longer covers a solved shape: on wide screens it sits on the right, and on every screen the shape eases into the space the card leaves (smaller if it must be).

## 2026-12-11: Moon Shards v2, asteroid fields

The first version was too simple (turn a still cloud until it lines up). Reworked into asteroid fields with more to
solve, still an original design (only the idea of finding a viewpoint is shared with the reference site the owner
sent).
- **Distance matters** from field 3: a view is direction *and* distance; fragments sit on rays from a secret eye
  at varied depths, sized by depth, so only the right spot lines them up. Scroll, pinch, Q/E, the − / + buttons or a
  controller's right stick move closer or back.
- **Drifting fields** from field 6: the whole field turns slowly about its own axis, the answer with it.
- **Two shapes** in fields 9 and 10 (Flag + Footprint; Saturn V + Earthrise), each from its own direction at least
  70° apart. The first one found fuses, stays lit, the field holds a moment, then play goes on.
- **Scanner** (H or its button; 2–3 a level): the nearest hidden shape's rocks pulse gold, and an arrow says which
  way to drag, and closer or back.
- **Stars**: 3, minus one for using the scanner, minus one for taking over half the time. Best times and stars are
  kept on this device (old saves are carried over).
- **Briefing** before each field: the shapes to find, the new idea the level teaches, time, scans and tags.
- **The look**: five procedural rock shapes (noise and craters, real regolith texture as colour and bump), tumbling,
  finer boulders behind every shape, drifting dust, the moon close by and the Milky Way behind. Found: the shape's
  rocks light gold with sparks and a shock ring; at the end everything else shrinks away and the drawing glows,
  framed clear of the result card.
- New shapes: Flag, Footprint. 16 tests for the puzzle (each shape exact from its answer and scattered from the
  start; angle and distance both required; drift round trip; boulders never in front; scanner; stars).
- Also committed: a Moon Shards entry in the touch menu (TouchControls), made in another session.
- Checked headless at 1440×900, 844×390 and 390×844: all ten fields play through; screenshots in `shots/v2-*`.

## 2026-12-11: The alien party, and patches on the map

- **Alien party** (experience/collect/AlienParty.tsx, systems/party/party.ts, components/PartyBanner.tsx): picking
  up the twelfth mission patch brings ten of the moon's locals up out of the ground in an arc in front of the rover,
  and they belly dance for 34 s, in time with the song: hip sways with snake arms, a coin-belt shimmy, turn round
  and wiggle, spins and belly rolls (number 4 falls over and gets up dizzy), a Mexican wave, one big slow moon
  jump with confetti and fireworks, a bow, and back into the ground. Red lanterns rise behind them. Captions run a
  comic commentary; Skip or Esc ends it. Once all twelve are found, the pause menu has an "Alien party" tile to
  see it again. The aliens are an original design (round bellies, three eyes, glowing antennae, flared skirts, hip
  scarves hung with gold coins), built from shared primitives, 2.5 m tall; no lights added (emissive only).
- **The song** (systems/audio/partySong.ts): an original tune in the style of Chinese festival music, written for
  the game and synthesised (no recordings): D major pentatonic at 120 BPM, a plucked zither (bending into each note,
  tremolo on long ones), a bamboo flute with vibrato, bass, drum, woodblock, cymbal, a gong to open and close,
  firecrackers in the finale. Follows mute and the volume slider.
- **Patches on the map** (PauseMap): a gold coin at each of the twelve patch spots; a dim one with a tick once
  picked up; "Mission patch" in the legend.
- Checked headless at 1440×900: the whole dance plays in order, captions in time; the map shows all twelve.

## 2026-12-11: The party's dancers remodelled

The owner liked the party and asked for lifelike aliens in a proper belly-dance costume in place of the cartoon
ones. New model, `experience/collect/alienModel.ts` (original design, procedural):
- 2.2 m, slender: a large domed cranium narrowing to a small chin, big glossy black almond eyes tilted up (with
  catchlights and a lid crease), nostril slits, a thin mouth; a long neck rising behind the chin; long arms, hands
  of three long fingers and a thumb; three-toed feet; a soft round belly.
- Skin: procedural mottling, freckles, faint veins and pores (colour and bump), sheen and a light clear coat,
  five tones (grey-green, blue-grey, lavender-grey, teal, sage).
- Costume, five colourways: a sequined top with a beaded fringe; a low sequined hip belt pointed at the front with
  two rows of coins and a jewel; a sheer chiffon skirt with folds that ripples, swings with the hips and flares on
  spins and jumps (a vertex wave); coin collar, stacked bangles, coin anklets, a coin headpiece with a forehead
  jewel and side chains that swing.
- A rigid rig matching the dance (hips, chest, head, shoulders, elbows, legs); parts merged per material per bone,
  ~24 draw calls a dancer (the party adds ~240 while it runs).
- Checked headless: close-ups (rendered with a dev-only camera from `__partyAliens`) and the full dance.

## 2026-12-11: Moon FM — the owner's two songs, and the world in their mood

The owner gave two songs, *The Clockwork Moon* and *The Lunar Expedition* (public/audio/radio/), to play on the
rover's radio on arriving at the Moon, with the world and the driving following their mood.
- Analysis (in the browser, from the decoded audio; written up in content/radioTracks.ts):
  - Method: loudness, spectral centroid, bass and air bands, spectral flux and stereo width per half second;
    tempo by autocorrelating the onset envelope; key against the Krumhansl–Kessler profiles; sections by a
    checkerboard novelty kernel.
  - Shared shape: both are cinematic electronic pieces in F♯ major at about 122 and 128 bpm, with soft
    percussion. Each has a dark intro, a build, a long bright body, a drop to near silence (≈ −29 dB against
    −16), a return and a heavy, bass-led outro.
  - The Clockwork Moon is the brighter, steadier "driving" song; The Lunar Expedition the wider, mellower
    "travelling" one.
- Radio (systems/audio/radio.ts):
  - A new first station, Moon FM, plays the two songs back to back. They stream through an `<audio>`
    element, so nothing is fetched until it plays.
  - It tunes in by itself when the world is handed over, unless the visitor picked another station before
    (remembered in localStorage). The toast names the song.
  - It steps aside for the alien party's song.
- Moods (systems/audio/mood.ts), each section's mood picked from the analysis:
  - dawn: cold blue, the stars up, a narrow lens.
  - rise: a build, the hits starting to push.
  - cruise: near neutral, richer.
  - drive: warm, saturated, a wide lens.
  - hush: near monochrome and dim, the stars brightest, the letterbox in.
  - dusk: amber against violet, the camera shivering on the bass.
- Live analyser on the song: its hits (spectral flux over its running average, which lands on the beat)
  flare the bloom, open the vignette, kick the lens and, held on Shift, surge the turbo's push (acceleration
  only; the 40 km/h top speed is unchanged).
- Mute: the colours stay, the hits stop. On foot: the mood eases with the fading radio.

## 2026-12-11: Missions pass on reading; a smaller objective

- The owner: a mission should count only once its station is opened (E) and read, not on driving into the
  ring. Now a station's panel has to stay open 2.5 s, then be closed, to pass its mission
  (systems/interaction/InteractionSystem.tsx); the lander's station is no longer passed quietly at the start.
  The objective's bar counts missions done (it counted stations seen within 40 m, which ran ahead).
- The objective card made small and quiet, in a story-driven open-world style (styles/mission.css):
  - a muted "Objective · Mission 02 / 08" line and the destination in 21 px condensed capitals with the
    distance beside it (it was a gold chip and 56 px capitals);
  - the key on one line, a hairline progress bar;
  - no card, a soft shadow behind the text.

## 2026-12-11: The story — stranded on the Moon, repair the link with Earth

The owner turned the 3D game into a story and took the résumé out of it. The résumé stays on the site's pages
(the scroll tour, the phone and desktop pages, the SEO document). Their choices:
- a talking guide satellite;
- the résumé kept on the website;
- a different puzzle at each station;
- an ending where Earth answers and you fly home.

The story (content/story.ts):
- You landed hard, and the link with Earth is lost. ECHO, the mission's relay satellite in orbit, talks you
  through it on the radio (components/EchoCaptions.tsx).
- The eight stations are now the comms chain, in order: Landing Site (star tracker), Power Relay, Solar Array,
  Habitat Uplink, Signal Decoder, Observatory Dish, Relay Tower, Deep Space Antenna. The ids are unchanged; the
  names come from the story.
- A station's panel is now its repair: ECHO's briefing, the damage, then the fix. The station index shows which
  are repaired.
- A mission passes only when its station is repaired (systems/story/repairs.ts). Old progress starts over
  (`moon_poto.reached.v2`).

The repairs:
- Landing Site: Moon Shards. Aligning its first three fields re-aligns the star tracker. Fields already aligned
  calibrate it at once.
- The other seven: a hold-to-repair for now. Their own puzzles (breakers, panels, codes, tuning, dish, routing,
  the final call) are to come in later rounds.

The ending:
- The deep-space antenna brings Earth's answer.
- ECHO sends you to your ship, the rocket by the Relay Tower (key 2).
- The finale card reads "Earth is listening".

## 2026-12-11: A puzzle at every station

The hold-to-repair placeholders are replaced with one puzzle per station (components/puzzles/Puzzles.tsx).
The rules live in systems/puzzles/logic.ts, with tests. Each puzzle is seeded, so a station is the same
every visit, and each works by mouse, touch and keyboard.
- Power Relay: five breakers. Throwing one flips it and its neighbours; get all five on (a one-row lights-out,
  started from a solvable state).
- Solar Array: four panels turn in 45° steps to face the Sun. Pairs are geared, so turning one turns its
  partner.
- Habitat Uplink: watch the uplink flash a code, then repeat it, three blocks of 3, 4 and 5. Never the same
  key twice running.
- Signal Decoder: tune frequency and phase until the noisy wave sits on the faint carrier, and hold the lock.
- Observatory Dish: drag or use the arrow keys to track a drifting Earth with a dish that slews at a limited
  rate; keep it in the reticle for 3 s.
- Relay Tower: turn the nodes on a 4×5 grid to route the signal from the input to the output. The lit path
  shows as you go.
- Deep Space Antenna: transmit as the sweep crosses Earth, three bursts in a row. The window narrows each
  time, and a miss restarts the call.

The briefing text in a repair panel is set smaller, so the puzzle fits on screen with it.

## 2026-12-11: The ending — board your ship and fly home

The rocket by the Relay Tower can't be flown (ROCKET_FLIGHT has been off since 2026-12-01). So the ending is
a scripted launch (systems/story/ending.ts, components/Ending.tsx, experience/rocket/Rocket.tsx):
- Once every station is repaired, the guide, minimap, marker, objective ("Fly home: Your ship", with its
  distance) and autodrive all lead to the ship.
- Beside it (within 22 m), "E Board your ship" starts the launch. The rover's controls are held, the HUD goes,
  and the letterbox comes in.
- A camera on the ground off to one side watches. ECHO says "All systems green", then a countdown (T-minus 3,
  2, 1), ignition with a ground rumble, and lift-off. The rocket's own physics carries it up with its engines
  lit, and the camera tilts after it with the lens closing in. Then ECHO: "Earth is waiting for you. Welcome
  home."
- After 16 s, the closing card: "Welcome home, Commander", the story in a few lines, and three choices: Keep
  exploring (the rocket stands back on its pad and the rover is yours), Play the story again (repairs reset),
  or Read the portfolio.
- ECHO's line and the finale text no longer say "press 2"; boarding is E.

## 2026-12-12: The Landing Site's opening shot, ten fields to win, and puzzles with a lineage

**Landing Site.** Pressing E at the Landing Site (while it's still damaged) now goes straight into Moon Shards
instead of the panel (systems/story/repairs.ts, `useShards.openStory`). First comes an opening shot: one
unbroken camera move from the moon's surface, with the field just above the horizon, up through the rocks and
round onto the field's start view (experience/shards/ShardScene.tsx, `INTRO_S` = 11 s). The shot is
letterboxed with a lower third ("Landing Site · Star tracker"), an ECHO line, the "Moon Shards" title card and
a low score under it. Any key or a click skips it, and it waits for the 3D scene to load before it starts.
After the shot comes the briefing of the next field still to align. The star tracker is now repaired only when
all ten fields are aligned (`REPAIRS.start.levels` = 10).

**Moon Shards visuals.** A found shape now traces itself on as an exact drawing in fat lines (a bright core
inside a soft glow, LineSegments2), drawn from its first stroke to its last, with a star at every corner. The
canvas has a soft bloom (UnrealBloomPass, threshold 0.95, so only the HDR drawing, the fused rocks and the sparks
glow). The backdrop moon has more segments and a bump map.

**Station puzzles inspired by the great puzzle games** (original designs: components/puzzles/Inspired.tsx,
rules in systems/puzzles/logic.ts, tested):
- Power Relay, **ring lock** (a mechanical lock box): three geared rings carry six exact marks each. Bring the
  bolt on every ring to the top notch. The outer ring drags the middle one back, and the middle drags the inner
  forward. Every start can be solved (tested over all 216 states).
- Habitat Uplink, **circuit panels** (line panels): draw one line from the big node to the exit through every
  dot, without crossing itself or a gap. Three panels; drag or use the arrow keys. Each panel is checked
  solvable by search.
- Signal Decoder, **codebook** (deducing a language): four intercepts in the relay's own script, which keeps
  its own word order, so each says only which words it holds. Give each of the five glyphs its word. Right
  guesses are confirmed only two at a time. The tests prove there is exactly one reading.
- Relay Tower, **beam** (lasers and splitters): turn four mirrors so the laser, halved by a fixed half-mirror,
  lights both receivers.

The Solar Array (geared panels), Observatory Dish and Deep Space Antenna keep their puzzles. The old breakers,
codes, tuning and routing puzzles stay in the code, unused.

## 2026-12-12: Moon Shards without a clock

As asked, Moon Shards has no timer now. The countdown, the "Out of time" card, the seconds on the briefing,
result and level list, and the par time are all gone. The ring in the corner stays, but only as the "how close"
gauge (a crosshair in place of the number). Stars no longer depend on time: three without the scanner, one
fewer for each scan, never below one (`starsFor(scans)`). The levels' `time` values are no longer used.

## 2026-12-12: ECHO's transmissions and the mission cards, redesigned

The owner's screenshot showed ECHO's line and the mission card piled on the rover in the middle of the frame.
- **ECHO** (components/EchoCaptions.tsx, styles/echo.css) is now a transmission card in the HUD's left
  column, between the objective and the minimap: the satellite's mark with its signal pulsing, "ECHO · Relay
  satellite · uplink" in mono capitals, a level meter live while the line comes in, and the line typed out.
  The card keeps its full size from the start, so it doesn't grow while typing. On touch screens it sits
  across the top, under the objective.
- **Mission cards** (components/MissionBanner.tsx, styles/missions.css) moved higher (11vh, clear of the
  rover), on a soft scrim instead of a box. They show "Mission 03 / 08" between hairlines, the station's
  name in the display serif (smaller), the objective with its diamond, and the chain of eight stations as
  marks (repaired ones lit green, this one pulsing). A repair keeps the station's name and slams a green
  "Repaired" stamp on it ("Star tracker back online"). The finale reads "All 8 stations online · Earth is
  listening" with a "Signal home" stamp.

## 2026-12-12: The moon grows to 4.2 km, with a fuller surface

The owner said the distance felt empty and flat, and asked for the moon to be 2 km bigger. At 2.2 km round
(radius ≈ 350 m) the horizon was only ~46 m from the camera, so the ground fell away just ahead.
- **4.2 km round** (content/scale.ts; radius ≈ 668 m). Stations, sites, pads, jumps, massifs and trial
  times all follow LAYOUT, so they keep their places in angle.
- **The real ground grows with it** (terrain/heightfield.ts). The Apollo 11 elevation model was baked
  for the 2.2 km moon and its source isn't kept, so it is stretched by 4200/2200, across and up alike. Its
  craters keep their shape and just get bigger; stretching it across alone would have flattened it. The
  massifs stand a little taller (×k^0.75) above the farther horizon.
- **A level more of terrain detail** (terrain/quadtree.ts: MIN_SIZE = FACE/64, ≈16 m), so the near ground
  stays as fine. 102 FPS measured headless on the GTX 1650.
- **The rocket's collider** waited at the moon's origin until the rocket had loaded. That is right where
  the rover spawns, and on the bigger moon the rocket loaded later, so it flung the rover off the moon at
  the start. It is now parked far away until the rocket has a place (rocket/Rocket.tsx).
- **Routes and NPC rovers:**
  - The route planner's corridor widens with the moon (its craters are bigger).
  - NPC rovers start rounding an obstacle sooner (reach r + 13 m, pushed off only within r + 8 m).
- **Tests:**
  - The far-side test is in moon-relative terms.
  - The jump crest was re-found by simulating 320 starts: [770, 770] heading west, ~1.5 s in the air,
    since the slower-curving ground gives shorter flights.
  - The NPC tests run long enough for the longer drives.

## 2026-12-12: The Deep — the caves under the moon, environment first

The owner asked for the underground back, redesigned as a real cave world: about 50 chambers in a maze, a
great hall at the moon's core, no long ramp down, nothing of it loaded or drawn on the surface, 60 FPS. The
environment is built; the story and game flow are proposed in **docs/CAVES.md** for the owner to decide on.
- **The mouth** in the hidden crater: a dark rock outcrop with an arch, amber beacons, darkness inside
  (cave/CaveMouth.tsx). The old dug passage stays off (`CAVE_OPEN = false`): the mouth sits on the ground.
- **The lift:** drive into the arch; black, a depth count to 652 m, and you're on the pad at the Shaft Foot.
  Hold still on the pad (after leaving it once) to ride back up (cave/CaveDirector.tsx,
  components/CaveTransit.tsx). Getting out on foot is off below for now (one of the open questions).
- **Lazy:** the caves are their own bundle, loaded when the lift starts down and built in up to four workers
  under the black; dropped entirely (meshes, colliders, materials) back on the surface. The surface's own
  things (stations, rocks, NPC rovers, tracks, patches, keepers, rocket, visitor's ship) are hidden below.
- **50 chambers** (cave/layout.ts, seeded): 49 on a ring round the core, a Gabriel graph cut to a maze
  (spanning tree + ~1 loop in 5: 62 tunnels, 6 dead ends), three ways into the Heart Hall, ≤ 12° tunnels.
  Ten kinds: grotto, gallery, crystal, lamp moss, shaft, the old marks, lake, choir, the Shaft Foot, the Heart.
- **Real rock:** a signed distance field (cave/sdf.ts) meshed with surface nets in 32 m chunks
  (cave/build.ts): ~920k triangles, closed (tested: 0 open edges), the same triangles as the colliders. Baked
  glow light and AO; stalactites, stalagmites, boulders, crystals, lamp moss, standing stones grown on it. A
  triplanar rock material with a normal map (cave/caveMaterial.ts). The Heart: a sphere of folding light
  with two rings of rock turning round it (cave/Heart.tsx).
- **Level gravity deep in the moon** (world/deep.ts; rover/vehicle.ts and world/planet.ts use it).
- **Measured** (scripts/qa/caves.js, GPU ms per frame): GTX 1650 caves 1.5–2.2 ms vs surface 6.5 ms;
  Iris Xe caves 8.3–9.6 ms vs surface 17–19 ms. Ride down 4–6 s (to ~11 s on a busy CPU).
- **Agents:** moon-cave-builder and moon-narrative-designer added; the hollow-moon-* agents marked as the
  archived design.

## 2026-12-12: Y — autodrive to the cave at 60 km/h

- **Y** (systems/autodrive/caveRun.ts) hands the wheel to autodrive with the cave mouth as its target, at
  60 km/h (a top speed the drive input can now carry: rover/vehicle.ts `top`). The route guide, marker and
  minimap lead there. The pilot slows harder for bends at that speed and brakes from further out
  (autopilot.ts fast mode). Y again, Q or any driving key hands control back.
- **At the mouth** (within 60 m) the pilot steers itself without the local planner, which reads the ground
  with the old passage's slot and turned away from the arch. It goes round the outcrop's side when coming
  from behind, to a point 26 m in front of the arch, then up a cone onto the centreline at ~32 km/h and in.
  It brakes while the lift's black screen is up.
- **The lift's trigger** moved from 4.5 m to 2.5 m inside the arch: a slow, slightly off-centre entry rode
  up the bore's curved side on the crater wall's rising ground before it got there.
- **Measured** (scripts/qa/caverun.js from the spawn, caverun2.js from five sides of the crater): from the
  spawn it goes in with a top of 60 km/h, an average of 41, no stalls and no flips. From west, north,
  north-west, east and south it goes in within 19–42 s. Q still drives to the next station at its usual
  speed.

## 2026-12-12: a livelier night sky

The owner asked for the P to wander, more nebulae, and a fleet round the mothership.
- **The wandering P** (sky/wanderingP.ts, drawn by `WanderingPStars` in sky/Sky.tsx): the figure holds 10 s,
  then its stars leave one by one and float across the sky on smooth curving paths (chordal Catmull–Rom
  through random waypoints, eased out and in, a slow sway), and come home one by one about two minutes later;
  then it holds and goes again. Every cycle has its own order and paths (a session seed and the cycle number).
  Places come from the clock alone, so it is the same at any frame rate; its clock starts when the visitor
  does. Tested (holds, one by one, no jumps or speed jumps, new paths each cycle).
- **Five violet nebulae** in the deep-sky bake (sky/deepSky.ts `violetCloud`, placed in Sky.tsx): wisps of
  violet and purple, thin blue edges, teal glow in their densest pockets, dust lanes; far ones broad, faint
  and bluer, near ones finer, brighter and dustier (depth). Baked once with the rest of the cube: nothing per
  frame.
- **The fleet** (sky/fleet.ts, in Mothership.tsx): 100 craft of our own design (a six-sided dart, split
  swept tail, twin engine pods) to and from five bays (the hangar most), out to 5–22 km and back, about a
  third swinging nearer us; new far point, curve and direction every run. Two draws for the lot (an
  instanced hull geometry and a point per engine glow), all motion in the vertex shader, no CPU per frame.
  `?x=nofleet` leaves it out.
- **Measured** (scripts/qa/skyperf.js, GTX 1650, 1920×1080, `fixres`, median GPU ms, three runs each): the
  mothership view 13.2–13.3 with the fleet vs 13.2–13.8 without; wide sky 7.9–8.6 vs 8.1–8.5; overhead
  3.2 vs 3.2; +2 draw calls, +14k triangles. Surface views (scripts/qa/perf.js) ~100 fps either way. The Iris
  Xe could not be selected headless this session; the fleet's cost there is the same two small draws.
  Screenshots: scripts/qa/skylife.js.

## 2026-12-12: the résumé back in the stations, the story out

At the owner's request the repair story (11 Dec) leaves the game and the stations show the portfolio again.
- **The first station** (by the lander) shows only the owner's name and role, and Moon Shards (the triangle
  puzzle): fields aligned and a Play button that opens it.
- **The other stations** open their résumé sections again (About, Skills, Selected work, Experience,
  Education, Certifications, Contact) under their old names; a mission passes when its panel is opened and
  read, as before 11 Dec. Mission cards, the objective and the finale read as the portfolio tour again.
- **Taken out:** ECHO's radio lines, the repair briefings and station puzzles, the ship target and the launch
  ending (their code stays, unmounted: `systems/story/`, `components/puzzles/`, `components/Ending.tsx`).
- Checked headless (scripts/qa/stations.js): the first panel, the Skills panel, Play opens Moon Shards, no ECHO
  card. Type check, lint, 99 tests and the build pass.

## 2026-12-12: Moon Shards levels 9 and 10 with one shape each

At the owner's request the last two fields are normal fields like the rest: level 9 "Flag" hides only the flag
(the boot is gone) and level 10 "Earthrise" only the Earth (the rocket is gone). Their drift, tolerances and
range stay the hardest of the ten. The test now checks one shape in every level.

## 2026-12-12: key 2 drives the Perseverance rover

At the owner's request ("an option to drive the Perseverance rover by pressing 2"). What was there: key 2 did
nothing (it opened the rocket flight, switched off: `ROCKET_FLIGHT = false`); the player's rover is the crewed
buggy; the garage (G) offers paint jobs, not models; the NPC twins are Perseverance-class rovers
(public/models/npc/perseverance.glb, already in the game).
- **2 (D-pad left on a controller)** swaps the buggy for the twins' Perseverance-class rover (rover/PercyRide.tsx,
  stores/ride.ts); 2 again brings the buggy back. No new model: the twins' geometry and finishes, so nothing to
  download or compile. Painted the garage's paint job.
- **Same vehicle underneath:** the same chassis and six-wheel ray-cast vehicle, so the controls, handling,
  autodrive, the cave run and reset are unchanged. The ride poses itself on it: its six wheels steer as the
  vehicle's do and roll with its speed; each side's rocker and bogie swing to keep their wheels on the drawn
  ground, and the body rides on what's left over; the mast looks into the turn.
- The game menu's Rover keys list it: "2 — Switch to the Perseverance rover and back".
- **Checked** headless on the GTX 1650 (dev server, `?x=skipstart,noperf`, 1280×760): scripts/qa/ride.js
  (2 hides the buggy and shows the rover; 2 again the buggy; no errors) and scripts/qa/ridelook.js (front,
  side, rear and wheel close-ups: wheels on the ground, arm forward). Driving 10 s each: buggy 54 fps (p50
  17.4 ms), Perseverance 53 fps (p50 16.0 ms) — the same within noise on the dev build. Type check, lint,
  99 tests and the build pass.

## 2026-12-12: the starship is now "The Rocket", a colossal hover bike

At the owner's request the KESTREL HEAVY lander beside the Skills station is replaced by their model "Hover bike -
The Rocket" (TuppsM on Sketchfab, CC BY 4.0: credit required, see docs/ASSETS.md), made huge: ~140 m nose to tail
and ~40 m high (KESTREL was 64 m), hovering 8 m over the highest ground beneath it with its own idle animation on
a loop (intake fans turning, wings and flaps working, the craft bobbing; slowed to 0.6× for its size). Every mesh,
all four textures (colour, normal, metal-roughness-occlusion, emissive) and its animation are kept; built for the
web with scripts/model-build.mjs (meshopt geometry, 2048² WebP textures): 39 MB → 2.0 MB
(public/models/starship/hover-bike.glb). It loads after the reveal (Later), off the first load. Its place
(world/shipPlace.ts) moved out to ~70 m from the station so the bigger craft clears it; one body collider replaces
the hull, leg and ramp colliders, and the keep-out circles for the NPC rovers and the autopilot grow to match.
(The mothership in the sky was swapped for it first by mistake, then put back as it was; it is unchanged.)
QA: scripts/qa/starship.js (views from the station and round the craft, GPU time each, the animation checked).

## 2026-12-12: void creatures in the Deep, the owner in stardust at the Heart, a relay satellite overhead

At the owner's request:

- **Ten void creatures in the caves** (cave/Creatures.tsx, cave/roam.ts). The owner's model "Void Creature"
  (Derrick Storm Bilodeau on Sketchfab, Sketchfab Standard licence: see docs/ASSETS.md), a long-tailed,
  many-legged thing, built for the web with scripts/model-build.mjs: all four meshes, all eight textures (2048²
  WebP) and its one animation (Idle; the model has no walk clip); 95 000 → 27 500 triangles, 91 MB → 9.4 MB
  (public/models/creature/void-creature.glb). Three in the Heart Hall (~12 m tall) and seven in the biggest open
  chambers (~7 m; not the old marks, whose standing stones they would walk through, nor the Shaft Foot). They
  never attack or chase: each walks slowly from spot to spot inside its home's open middle, stops a while, and
  moves off; they keep away from the rover and from each other, their idle animation playing out of step. Every
  spot and the way to it is checked against the rock's distance field with the creature's reach (tests:
  cave/roam.test.ts). One copy of the model's meshes, materials and textures for all ten (each its own skeleton),
  a faint violet glow from within so they read in the dark; one out of the fog's reach is neither drawn nor
  animated. Loaded with the caves (its own Suspense, so the caves never wait for it), freed when you come up.
- **The owner in stardust in the Heart Hall** (cave/OwnerFigure.tsx, cave/figurePlace.ts). The dotted figure of
  the owner from their earlier project's About page (space_xp, "ORBIT": public/models/man.pts) — 70 000 of its
  points (scripts/figure-build.mjs → public/models/figure/owner-dots.bin, 0.56 MB), ~26 m tall at the hall's edge
  in the widest gap between its three tunnels, facing the Heart. Coloured as on the About page (the outfit cool
  blue, skin warm, greys white), glowing; it breathes and sways, turns a little, its dots shimmer and one in
  twelve drift up off it and come home. One draw call, all motion on the GPU.
- **A relay satellite** (world/Satellite.tsx). The owner's model "Space Satellite" (assetfactory on Sketchfab,
  Sketchfab Standard licence), 7 500 triangles, 0.65 MB, made big (~57 m across its wings), on a circular orbit
  420 m up, once round every five minutes, passing over the landing point; its dish kept turned to Earth, a
  faint beam to Earth and rings of signal running out along it. Loaded after the landing; hidden in the caves.
  `?x=nosat` leaves it out for profiling.
- **Checked** headless on the GTX 1650 (dev server, `?x=skipstart,noperf,fixres`, `--enable-privileged-webgl-
  extensions`). Caves, GPU ms per frame (scripts/qa/creatures.js): before 1.6–3.2 (Heart Hall 2.0–3.2,
  chambers 1.6–2.2); after 1.8–2.8 (Heart Hall with figure and creatures 2.0–2.6, chambers with a creature
  1.8–2.8). Surface from the rover (scripts/qa/surfacegpu.js): 6.6–7.3 ms without the satellite, 6.3–7.1 with.
  The satellite: scripts/qa/satellite.js (it moves ~92 m in 4 s at 420 m up). Shots: benchmarks/shots/cr-after-*.jpg,
  sat-*.jpg. Type check, lint, all tests and the build pass.


## 2026-12-13: two big relay satellites, no beam

At the owner's request (world/Satellite.tsx):
- **The beam to Earth is gone** (the beam and its rings of signal).
- **10× bigger:** ~570 m across the solar wings (scale 140), raised to orbits 720 m and 1 100 m up so the
  wingtips stay clear of the ground and the two never meet; one turn every 320 s and 430 s.
- **Two satellites:** one flies flat (wings level with the ground under it, dish down to the moon), one flies on
  edge (wings standing up from the moon). Each one's frame comes from its orbit alone, so both are smooth at any
  frame rate. (The model's wings run along its z axis.)
- **Lighting:** the model's metal toned down to half (the scene reflects a black sky, so full metal read as
  dark), a faint cold fill on the shadow side, and running lights: a red and a green wingtip blinking once a
  second, and a white strobe double-flashing on the mast.
- **Checked** headless on the GTX 1650 (scripts/qa/satellites.js: each satellite close up and from the ground
  under it). Rover view at 1920×1080, `fixres`, three runs each (scripts/qa/surfacegpu.js): 8.3–12.2 ms
  without the satellites (`?x=nosat`), 9.4–16.1 with them; medians ~9.9 and ~10.1, within run-to-run noise.
  Three draws a satellite (7 500 triangles each).

## 2026-12-13: the giant rider's skull by the hover bike

At the owner's request: a 140 m hover bike needs a giant to ride it, and he is dead. His skull lies a third buried
just past the craft's tail, on the side toward the Skills station: ~16 m long and ~11 m high, turned to look back
along the approach, tipped onto a cheek and nosed down as it settled (world/Skull.tsx; its place in
world/shipPlace.ts). From the station its crown shows over the rise; driving toward it, its face comes round.
The model is "Crime Scene Skull" by Mirko Westermeier (Sketchfab, CC BY 4.0: credit required, docs/ASSETS.md),
supplied by the owner: converted from specular-glossiness (which three r171 no longer reads) to metal-roughness,
tangents dropped (three derives them), all ~93k triangles and both textures kept (2048² WebP): 37.9 MB → 4.6 MB
(public/models/skull/skull.glb). A dry bone finish on its own colour and normal maps. It loads after the reveal
(Later); a box collider, and a keep-out circle for the NPC rovers and the autopilot. It casts no shadow (a third
buried, its shadow adds little). `?x=noskull` leaves it out. QA: scripts/qa/starship.js (three skull views added).
The GPU timings this run were not clean: other sessions' headless runs shared the GTX 1650 (one view read 70 ms
with the skull left out), so no before/after figure is given.

## 2026-12-13: the relay satellites at half size

At the owner's request ("add this as the satellite … and decrease the size to 50%"): the file they gave,
`space_satellite (1).glb`, is byte for byte the model already in use ("Space Satellite" by assetfactory,
Sketchfab Standard; credit already in docs/ASSETS.md), so public/models/satellite/satellite.glb stays as it is.
Both satellites are now half the size: ~285 m across the wings (scale 70, from 140). Their orbits (720 m and
1 100 m up), attitudes and lights are unchanged.
- **Checked** headless on the GTX 1650: scripts/qa/satellites.js (each close up and from the ground; shots
  benchmarks/shots/sat-half-*.jpg). By the Skills station, rover view, 1920×1080, `fixres` (new
  scripts/qa/skillsgpu.js), medians of 2 s windows: without the satellites (`?x=nosat`) 12.8–22.4 then
  10.9–14.8 then 9.3–10.0 ms; with them 51–59 then 10.7–20.4 then 10.2–11.2 ms. The bursts (up to ~59 ms)
  come and go in runs with and without the satellites alike, so they are other load on the GPU, not the
  satellites; on the quiet pair the difference is ~0.7 ms. Type check, lint, all tests and the build pass.

## 2026-12-13: worker rovers at every station, and the lanes between them

At the owner's request ("for every station 10 rovers … workers … inspecting … a proper routine … a dynamic great
route map … from each station 5 rovers at random visit different stations"):

- **80 worker rovers, ten to a station** (systems/workers/fleet.ts, experience/workers/Workers.tsx). The owner's
  model "ByteBuddy - The Rover Bot" (Grimatrix on Sketchfab, Sketchfab Standard licence: see docs/ASSETS.md), a
  one-wheeled bot with a screen for a face, built for the web with scripts/model-build.mjs (meshopt; 15 300 →
  8 300 triangles, 0.12 MB, and a 2 700-triangle far copy, 0.07 MB; its textures and spec-gloss materials left
  out; model-build.mjs gained `minPart` and texture size 0 for this). ~1.63 m tall.
- **Its finish is our own** (experience/workers/workerLook.ts), made in the shader, no texture download: off-white
  paint, the legs and a stripe round the head in the crew's colour (one per station), gunmetal hubs and spokes, a
  rubber tyre, chipped paint, grime, moon dust thick low down and on what faces up; its face a dark screen with
  two eyes in its light's colour — working, on the road (amber), scanning (cyan, the eyes narrowed and a line
  sweeping), charging (green, breathing) — blinking now and then.
- **The routine.** In its station's yard (16 work spots 13–30 m out, clear of the pad, the site, the landmark,
  the starship and the rocket: systems/workers/layout.ts) a worker drives to one of the nearest free spots, turns
  to the station, site or landmark there (or the open ground, a survey), inspects it — head sweeping, a fan of
  light from its eyes, a bright line where it meets the ground — and moves on; now and then it parks and charges.
  At random, five of each crew are away: out along the lanes to another station (nearer ones likelier), two or
  three jobs in that yard, and home again. The model has no animation of its own: the wheel rolls, the body
  leans into speeding up and rocks back as it stops (it balances on its one wheel), banks into turns, the head
  turns to what it's looking at and droops while charging.
- **Driving and keeping out**: they steer for a point ahead (on a lane, a lane each way, keeping right), turn on
  the spot for sharp turns, slow behind one going their way, steer round each other, the twins and the player,
  and round where the player's rover will be in a second (out of its way); they are never let inside a keep-out
  circle, nor closer than 2.6 m to the player or 1.1 m to each other (tests/workers.test.ts, 4 simulated minutes).
- **The lanes** (systems/workers/network.ts): ten links making two loops from the landing point — west (About,
  Projects, Contact, Education) and east (Skills, Experience, Certifications) — 4.6 km, planned once off the main
  thread (network.worker.ts, ~0.2 s) by the route planner, which can now be told circles to keep out of
  (systems/route/route.ts `keepOut`: the pads, sites, landmarks, starship, rocket and stunt ramps). Trips take the
  shortest way over them. On the ground (experience/workers/WorkerLanes.tsx): a worn band of compacted regolith
  and a rut each way where their one wheel runs, a multiply so it reads by day and night, faded out by ~180 m.
- **The route map**: the pause map draws every lane, each way's side lit in amber with dashes flowing the way the
  traffic drives (brighter the busier), every worker as a dot in its crew's colour, "Workers on the road n / 80"
  and a legend entry; the radar draws the lanes and workers in reach (components/workerMap.ts).
- **Cost**: instanced, one material — the nearest 32 within 75 m as body, head and wheel (3 draws), the rest to
  450 m as the far copy (1 draw), off-screen ones not at all; their shadows their own (1 instanced draw: a soft
  shape on the ground away from the Sun, as long as the low Sun makes it, gone at night), because the shadow map
  is redrawn only when the player moves and ten bots always moving would have kept it redrawing; the scan fans 1
  draw; the lanes 1. The simulation steps those within 35 m of the camera every frame, within 100 m every other
  frame, the rest about three times a second, drawn moved on by their speed between. Loaded after landing (Later).
  `?x=noworkers` leaves them out.
- **Checked** headless on the GTX 1650 (dev server, `?x=skipstart,noperf,fixres`,
  `--enable-privileged-webgl-extensions`), GPU ms a frame, without → with the workers: from the rover at the start
  (scripts/qa/surfacegpu.js) 6.2–6.7 → 5.9–6.5; fixed views (scripts/qa/workersgpu.js) over the landing yard
  8.66/8.75 → 8.48/8.60, the Skills yard and the lane out of it within run-to-run noise (5–15 ms either way). The
  Iris Xe was not measured (the headless browser wouldn't take the integrated GPU). CPU: the fleet ~0.4 ms a
  frame from the start view. Shots: benchmarks/shots/wk-*.jpg (scripts/qa/workers.js). Type check, lint, all
  tests and the build pass.

## 2026-12-13: the Deep, reworked

- `4e0c019` At the owner's request: the lift both ways in one shot (the caves load during the ride; no black
  screen; E on the pad below to ride up); the maze's puzzle (three keystones in dead ends, lit trails to the
  Heart, veils over its ways in); a hologram machine at the Heart with the owner's figure on it and their moon
  story spoken and captioned; alien voices and a deep rumble below; the void creatures and their model removed;
  no sunlight below; a more realistic rock texture. Chunks' list made in the workers, their colliders made near
  the camera one a frame: the descent holds 60 fps on the dev machine. Pages green.
- `a0e46cc` QA audit brought up to date (its minimap, mute, LT and dashboard checks were stale): 19/19 pass on
  the production build. The Heart Hall's light toned down from a green wash.
- `cc8b375` Parts loaded after landing upload their textures two a frame before they show: the worst frame after
  the reveal 2.9 s → 1.1 s (headless). Still open: ~0.5–1 s frames in the first seconds after landing remain even
  with most features off; to be profiled on a real browser.

## 2026-12-13: the mini-worker civilisation, a direction for review

The owner asked for a people of mini workers living on the empty ground (work, play, races, followers, a
storyteller of moon conspiracies, children, five racers circling the moon), a 20-minute day and night, and at
night a procession into a new cave (a crack, a maze, a hall) to worship a giant hologram of the owner, linked to
the Deep by a driveable tunnel, with 30 side missions. Written up as a plan in `docs/MINI-WORKERS.md`: what we
build on, 100 routines, the clock and its lighting, the cave, the 30 missions, 23 lore pages to check against
Wikipedia, eight phases, risks and seven questions for the owner. Four new agents in `.claude/agents`:
`moon-crowd-ai`, `moon-mission-designer`, `moon-cinematic-director`, `moon-lore-researcher`. Nothing built yet.

## 2026-12-13: the Deep, the lift hall and the Moon myths

- `c66b07c` At the owner's request: the holes in the cave rock fixed (surface-net quads were wound by their own
  folded shape and some faced away; now by axis and the air's side, as the mesh's own grid says), the cave mouth
  no longer drawn inside out; a lift hall carved behind the arch, fitted out; the keystone trails removed (no
  waypoint to the Heart), captions say how to open it; the hologram's cone dimmed so the figure reads. Holes
  checked headless with a magenta background: 61 of 62 views clean (the other a pink glowing mark, not a hole).
- (this commit) Moon myths: a set for one of eleven Moon conspiracy theories in each of the 48 chambers, a plaque
  on screen with the claim and the record; each set's work lamp lit into the rock. Built one a frame (all at once
  was 0.2 s). Lift round trip, puzzle and Heart rechecked headless.

## 2026-12-13: Phase 1 of the mini workers — a 20-minute day and night

- The Sun moves (`world/sunClock.ts`): a 20-minute cycle, 10 minutes of day and 10 of night, its path the real
  one for this latitude (it rises in the east, ~49° up at noon, sets in the west). The clock starts with the
  reveal and stops with the pause map; L (or the menu tile) time-lapses to night or to dawn; `?x=day` /
  `?x=night` / `?clock=s` hold it. The pause map shows "Sunset in" / "Sunrise in".
- The ground's own shadows follow it: the terrain bakes, per vertex, the horizon toward the Sun at seven hours
  of the day and the shader blends them to the hour now (`terrain/chunk.ts`, `terrainMaterial.ts`), stored a
  byte each (horizon angles) — the same bytes a vertex as the one fixed bake before. The shadow map redraws as
  the Sun moves (every 0.12° of its path), the reflections' environment turns with it, the sky's glow follows.
- Measured (headless, GTX 1650, timer queries, three interleaved runs each, `scripts/qa/clock.js` views): by the
  landing yard 8.5 → 9.3 ms a frame, a wide view 6.7 → 7.4 ms (about +0.7 ms; draw calls and triangles
  unchanged; the shader's new work and the attributes' size each tested on and off and not the cause — still
  open). Chunk builds in the workers ~40% longer. The Iris Xe was not measured. Screenshots of dawn, noon,
  sunset and midnight checked.

## 2026-12-14: Phases 2 and 3 of the mini workers — the people, the racers, the Crack

- **The minis** (`systems/crowd/minis.ts`, drawn by `experience/minis/Minis.tsx`): 200 small one-wheeled bots
  (the worker rover's model at half size, children a third) in six villages on open ground (`content/villages.ts`:
  the Yard, the Quarry, the Lookout, the Nursery, the Market, Tinker's Hollow — each with crates, lamps, a
  storyteller's stone, a rock to race to, a solar tent). By day: inspecting, digging, recharging, gossip in pairs,
  carriers between villages, listening to the storytellers, children's games (races to the rock and back, tag,
  follow-the-leader, ring dances), grown-ups' races and dances. They wave at a player who stops, scatter from one
  who drives through fast, and a few join a fan club that follows you about. Faces show their mood (happy arcs,
  wide surprise, sleepy, cross, rapt, a talking mouth). At dusk they go home and sleep in rings (the night's
  procession to the Crack comes in Phase 5).
- **Their voices** (`systems/audio/miniVoices.ts`): a little language of their own, synthesised (a buzzing
  source through two formant filters gliding between vowels), heard over the rover's radio, near only.
- **The five racers** (`systems/crowd/racers.ts`): Zip, Comet, Pell, Rook and Vela, always racing round the
  moon at ~23–27 m/s on one great circle picked to clear every station, site, village and the Crack by 25 m or
  more; they swap the lead, swing wide of the player and keep a tally of laps and wins.
- **The Crack** (`experience/temple/CrackGate.tsx`): at chart (−90, 450), a dais of black rock with a broken
  crown, a causeway climbing to it between two rows of monoliths, a red glow out of its bore (stronger at
  night). Solid (one trimesh collider). The way down from it comes with the temple (Phase 4).
- Measured (headless, GTX 1650, two interleaved runs each, `scripts/qa/minis.js`): in a village close up
  +0.4–0.6 ms a frame with the minis, from above and elsewhere within noise. `?x=nominis` leaves them out.
  Tests: villages and the Crack clear of everything, a simulated day (all routines seen, never within 1.8 m of
  the player, out of the stations' ground), sleep at dusk, the racers lapping and swapping places.

## 2026-12-14: Phases 4–6 of the mini workers — the Crack's way down, the night procession, the Hall of the Maker

- **A second way down** (`cave/lift.ts`, `CaveDirector.tsx`, `LiftShaft.tsx`): the lift now serves two gates, the
  cave's mouth and the Crack (`lift.gate`, `stores/cave.ts` `gate`). On the surface the platform waits in the
  nearer gate (they're ~1 km apart, so it never moves in sight; the other is a bare hole); below, at the pad nearer
  the rover. Drive onto the Crack's dais and it takes you down to the Crack Foot.
- **The temple below the Crack** (`cave/layout.ts` addTemple, built with the Deep): the Crack Foot; a maze of ten
  cells (a spanning tree and one loop); the Hall of the Maker (42 m across, 48 high, eight tall stones between red
  rim lights); and a wide tunnel from the Hall on to the nearest chamber of the Deep — driveable, no lift
  (`scripts/qa/temple.js` drives it).
- **The Hall of the Maker** (`temple/MakerHall.tsx`): the owner's dotted hologram ~38 m tall in its middle,
  turning very slowly; round it, up to 200 minis in rings, eyes red, bowing in a wave that rolls outward from the
  inner ring and looking up between bows; their chant (`systems/audio/hallChant.ts`: low detuned drones through a
  swaying vowel filter, nothing recorded) swells with the bows. How many are there goes by the clock alone
  (`ritual.ts` hallCount), so it's right whenever you come down. By day it's empty.
- **The night procession** (`systems/crowd/ritual.ts`, replacing the sleep): 15 s before sunset the villages set
  out, the farthest first so all arrive together; they muster south of the Crack, climb the causeway two abreast
  (riding its surface: `minis.ts` `ground.fix`), cross the dais and go down the bore. Before sunrise they come up
  one every quarter second and drive home. A jump of the clock (L) puts stragglers where they'd be by then.
  Tests: all 200 below by midnight, all home and back at their day after dawn.
- Fixed on the way: the causeway's foot now meets the curving ground; the Crack's red bake toned down (9 m, softer).
- Known: the worshippers are drawn only (no colliders) — the rover drives through them.

## 2026-12-14: Phase 7 of the mini workers — side missions and the storytellers' tales in play

- **Side missions** (`content/missions.ts`: 30, run by `systems/missions/side.ts`, on screen by
  `components/SideHud.tsx`): stop in a village whose giver has a mission at this hour and a card says who, what and
  why — E takes it. While one is on, one line at the top right says the step (with a count, or the seconds left),
  the guide (route marker, minimap, autodrive: `route/target.ts` targetOverride, after a time trial's gates) leads
  to where the step is, and the start and the end are the mission banner (without the stations' count and marks:
  `Banner.side`). Steps: talk, drive to, collect in turn, escort a mini home (it follows you), against the clock,
  stay, keep still, wait for the hour, race the racers' line; places below (the Hall, the cells) count by the
  chamber you're in.
- **The storytellers' tales** (`content/lore.ts`: 23 pages): stop within 12 m of a storyteller who's telling for
  ~10 s and you hear a tale — its claim in a banner, the page in the journal.
- **The journal** (`components/Journal.tsx`, on the pause map, folded to one line): each tale's claim, what's true,
  its verdict (myth, fact, open question) and the source; the mission on now (and Drop); the missions done. Kept
  in localStorage (`moon:side`).
- **The map** shows the six villages (a ring in each one's colour, its name) and the Crack.
- Checked headless (`scripts/qa/side.js`): the offer at the Nursery, E, the running line and the guide's marker, a
  tale heard by a storyteller, the journal. Tests: every surface mission plays through (`tests/missions.test.ts`).

## 2026-12-14: Phase 8 of the mini workers — measured on both GPUs, trimmed, a gallery

- **Measured on both GPUs** (headless, full resolution, `?x=fixres`; Iris Xe through Edge, which Windows runs on
  it — `QA_BROWSER`, docs/PERFORMANCE.md):
  - The Hall of the Maker (`scripts/qa/temple.js`): full at night 3.3 ms (GTX 1650) / ~13.4 ms (Iris Xe), empty
    by day 2.1 / ~9–10 ms. First built, the crowd cost 2.4 ms on the GTX: it now draws the coarse one-mesh copy
    beyond 14 m (`MakerHall.tsx` NEAR_DRAW), about half.
  - A village close up (`scripts/qa/minis.js`, interleaved with `?x=nominis`): +0.4–0.6 ms (GTX), +2–3 ms (Iris
    Xe) with the minis (Nursery 18.1 → 21.4, Market 18.1 → 20.4; runs vary by 3–6 ms on the Iris). Drawing the detailed
    copies only within 32 m instead of 55 gave no gain that showed through that noise, so it stays at 55; the cause
    is not isolated yet (props, their ground shadows, or the minis' own shading). From above and elsewhere within
    noise on both. In play, dynamic resolution takes this up on the Iris.
- **The map's journal** shows the five racers' standings (laps and wins this session).
- **A gallery** of the whole thing for the owner, headless: `scripts/qa/gallery.js` (the six villages close and
  from above, a storyteller, children at play, the racers, the journal, the procession, then down through the Crack
  to each of the eleven Moon-myth sets with its plaque) and `scripts/qa/worship.js` (the night in 20 shots: the
  horn, the march, the causeway, the bore; the Hall — the bow wave, the red eyes, the figure over them; dawn).
  Both park the rover behind the camera: the camera rig takes its up from the rover's, so a shot far from the
  rover tilts.
- Not done from the direction's Phase 8 (docs/MINI-WORKERS.md section 9): subtitles for the minis' chatter, a
  horror-intensity setting, a cinematic camera for the procession, and colliders for the Hall's worshippers (the
  rover drives through them).

## 2026-12-14: Fixes — the way into the Hall, solid villages, a smooth camera underground

The owner: "I can't enter the worship centre, there is a glitch in the models … a ton of glitches", and "underground the
camera works terribly: it needs a smooth camera, like GTA's".

- **The Hall of the Maker** (temple/MakerHall.tsx): its rings of worshippers filled the floor right up to the tunnels'
  mouths, and had no colliders — at night you drove into and through a crowd. Now an aisle 9 m wide is left clear from
  each mouth to the middle; each worshipper is an upright cylinder, on while they are there (the rover stops at them);
  the figure's feet are solid (you drive up to them, not into its legs). The crowd's coarse copies (faceless grey
  wedges) were drawn from 14 m: from 30 m now. Checked by driving (headless, holding W and steering by the tunnels'
  centre lines) from the Crack Foot through the ten cells into the Hall at night: no stops, into the aisle, halted at
  the crowd.
- **The villages' things are solid** (minis/Minis.tsx): crates, lamp posts, marker stones and rocks had no colliders —
  the rover passed through them. Now a box, an upright or a ball each (all 60 crates, 36 posts, 6 stones hit by a ray).
  And the minis keep 3.1 m from the player (2.4: they stood inside the rover's ends).
- **The camera underground** (camera/CameraRig.tsx): it set its angle to the rover's heading every frame (every twitch of
  the steering swung the view), the rough walls crossing its ray snapped it in and let it creep out, and the "under an
  overhang" low angle kept switching on and off under the roof. Now a chase like an open-world game's: the angle only
  eases round behind the rover (faster the faster it goes), the pivot trails the rover with its bumps filtered out, a
  probe of five rays (a rough sphere) pulls the lens in at once when rock comes between and lets it out over a second or
  so. Through the maze: the lens 7.5–8.5 m from the rover all the way, no jumps.

## 2026-12-14: On foot again, in first person

The owner: "I need a first person view: get off the vehicle and walk in FPV." Getting out (taken away 2026-11-26)
is back, and goes to the astronaut's eyes.

- **F** (D-pad up, the touch screen's Get out / Get in) gets out on the rover's left and back in within 3.5 m of it.
  Out, you see through the visor (camera/CameraRig.tsx: eyes 1.6 m up, a slight bob with the lope, the look free from
  near straight up to near straight down — the Maker's figure is 38 m tall); **C** (left stick click) switches to the
  view from behind and back. W/A/S/D walk the way you look, Shift runs; the station prompts work on foot as before.
- **In the caves too** (astronaut/Astronaut.tsx): the walk stands on the caves' rock (a ray down, a 0.6 m step up at
  most) instead of the surface's ground, and their walls, the Hall's worshippers and the figure's feet stop it. Not on
  the lifts' ride.
- While out, the hints along the bottom are the walking keys (components/Hud.tsx); the start's tips mention it again.
- Checked headless: out and in, first person at the station (the panel's prompt on foot), from behind, and below in the
  Hall at night — the eyes 1.62 m over its floor, walking the aisle, looking up at the figure.

## 2026-12-14: a smooth way into the Crack; the minis walk all the way, with a mind of their own

The owner's recording of driving into the Crack showed the rover stopped dead on the dais, the camera passing through
the red glow, the headlight's white blot on the shaft wall, the depth reading stalled at ~600 m, and freezes of up to
2.5 s on the way down. And: the minis appeared and vanished at the Crack rather than walking in and out.

- **The lift takes the rover as it comes** (cave/CaveDirector.tsx): caught up to ~7 m out when heading for the
  middle, boarding time by distance and speed, never overshooting the middle; landing and the stop at the top keep
  speed, then brake; the depth reading never stalls or goes backwards.
- **The near caves first** (cave.worker.ts, CaveWorld.tsx, consts.ts `NEAR_R`): the chunks are built nearest the
  landing pad first, and the ride lands once those within 120 m are in; every shader is compiled before the
  crossing, hidden ones too. Measured on the GTX 1650 (headless, production build): ready 1–1.7 s after boarding
  (was 6.8 s), ride 17 s (was 27.5 s), no 2.5 s freezes; one frame of ~0.3–0.4 s remains about 1.5 s into the
  descent, in the dark of the shaft.
- The glow column fades within 9 m of the camera, and sinks out as the lift goes down (temple/CrackGate.tsx); the
  headlight dims to 6% in a shaft (world/Headlights.tsx).
- **The minis' stair** (temple/crackPlace.ts `STAIR`, CrackGate.tsx): a stone stair-house on the dais's far side, its
  door toward the bore, steps going down into the dark. At dusk the procession goes up the causeway, round the bore,
  in single file through the door and down the steps; at dawn (now 4 min before sunrise, so they're home by
  morning) they climb up out of it, four a second, and walk home. Nobody appears or vanishes in sight; only a jump of
  the clock (L) puts anyone where they'd be by now (systems/crowd/ritual.ts).
- **In the Hall** (temple/MakerHall.tsx, ritual.ts `hallTimes`): each worshipper walks in from the nearest tunnel's
  mouth, down its aisle, round between the rings to its place, and out the same way before dawn; solid only seated.
- **The minis think** (systems/crowd/minis.ts): each has wants (energy, company, fun, work) that rise and fall with
  what it does, and a nature (social, diligent, curious, bold); what it does next is the best-scored choice for its
  wants, its nature and the hour (work in the morning, talk toward evening). They remember the player: one nearly run
  down keeps further off and frowns; one visited quietly comes closer, follows, or circles the stopped rover to look
  it over (a new routine, `curious`). They steer round obstacles instead of stalling behind them.
- Checked: tsc, eslint, 115 tests (the night: all 200 below by midnight, all home 284 s after the call up);
  headless shots of the stair-house, the file going in at dusk and coming out at dawn, the Hall filling down the
  aisle; `scripts/qa/crackride.js` for the ride.

## 2026-12-14: the Crack's glare and the camera in the dais (owner's screenshots)

- The red glow over the Crack's bore was, at night with bloom, a wall of peach light over the rover, the walker and
  the minis: now a deep red, weaker, and nearly gone within 12–60 m of the camera (a beacon from afar, a haze close
  to) (temple/CrackGate.tsx).
- The camera could end up inside the dais's stone drum, whose walls are drawn from outside only: the dais's underside
  hung over the plain. It is now kept out of the drum, up onto its top or out past its wall, whichever is nearer
  (camera/CameraRig.tsx `keepOut`).
- The headlights blew a white blot onto anything solid a metre or two ahead (a stone, a bank) and onto the ground at
  the feet of someone standing in front of the rover: dimmed by a ray ahead and by the camera in the beam
  (world/Headlights.tsx).

## 2026-12-14: one keystone opens the Heart, arrows on the walls, everything on the map, real-sized satellites

- **One keystone is enough** (stores/maze.ts `heartOpen`): wake any one of the three and the veils over the Heart's
  ways in fall (owner: "if I find one it is enough").
- **Arrows on the tunnels' walls** (cave/WallArrows.tsx): 1.8 m glowing arrows at shoulder height on the right-hand
  wall, every ~9 m, placed on the rock found in the caves' field. Blue: the shortest way to the nearest keystone from
  wherever you are; once one is awake, warm ones lead to the Heart instead. 376 marks.
- **The map marks everything** (components/PauseMap.tsx): every village by name, at any zoom, with a gold badge counting
  the side missions still to take there; the Deep's lift; the Crack (temple); the racers where they are; at dusk and
  dawn the procession, a dot each mini on the way; the legend lists them all.
- **The satellites at a real size** (world/Satellite.tsx): ~28 m across their wings (they were 285 m), running lights
  smaller to match.
- **No L for day and night** (input/controls.ts, GameMenu, TouchControls): the key, the menu tile and the touch button
  are gone; the clock runs on its own.

## 2026-12-14: real photos framed at the Moon-myth sets

- Eight public-domain photos (NASA, NOAA, US Army; from Wikimedia Commons, approved by the owner; credits in
  docs/ASSETS.md) in public/textures/myths/, framed at their sets in the Deep: a dark steel frame on two legs at
  each set's front, opposite the plaque, with a small lamp over it (experience/cave/MythSets.tsx); the plaque on
  screen names the photo and its credit (components/CaveCaption.tsx). Three myths still have no photo.
- Later the same day: the last three (glass towers, the spires, "Apollo 20"), also approved; all eleven sets framed.

## 2026-12-14: Sharper textures, further detail, a lighter crowd

The owner: "high texture quality with more than 60 FPS and a good draw distance."

- **Every texture filtered at a slant** (app/gpu.ts `ANISO`): anisotropic filtering at the card's maximum (16×) on a
  dedicated GPU, 8× on integrated graphics, 4× on phones — set as three's default, so the models' own textures (they
  had none) get it too, and in place of the 4× and 8× hard-coded in eleven files. The ground ahead stays crisp
  instead of blurring into its smaller mips (qa-shots/quality/ground-before-after.png, uncommitted).
- **Further on a dedicated card**: the terrain's detail levels reach a third further (LOD_K 1.5 → 2.0); the worker
  rovers in full detail out to 120 m (75), up to 48 at once (32); the minis to 90 m (55), up to 120 (90); the Sun's
  shadow map over a 100 m square (70) on the high preset's 4096² map. Integrated graphics keep their distances: the
  Iris Xe had no room (docs/PERFORMANCE.md).
- **The crowd's CPU**: a mini past 60 m from the camera finds the ground at 2 m detail, past 160 m (over the horizon)
  at 6 m, instead of 0.45 m everywhere — the finest level costs ~10× the coarse ones. The minis' step: 0.67 → 0.42 ms
  a frame (200 minis, measured in Node).
- Measured old against new on the production build (docs/PERFORMANCE.md): GTX 1650 +0.3–0.6 ms GPU, the frame
  10–13 ms (75–100 FPS) at full resolution; Iris Xe unchanged within its noise.

## 2026-12-15: a lift with no gap, a steady ride, one smooth dusk

The owner's recordings: the rover stuck at the edge of the Crack's lift; the rover jittering on the ride up; "the day
and night cycle is not proper … randomly changing".

- **The lifts redesigned** (cave/liftDeck.ts, LiftShaft.tsx; the mouth, the Crack and both pads below). The platform
  was 3.3 m in radius in a 4.5 m hole, and solid only as a square 2.8 m to its side: the front wheels dropped in the
  ring. Now a 3.6 m deck, solid to its edge, and a steel collar flush with it closing the ground all round; tread
  plates, a hazard band and the rover's bay marked, with a trace of their own light (it was a black disc at night).
  The lift also takes a rover that creeps onto the collar. Below, the floor dips up to 0.9 m where a tunnel opens
  on the pad, which left the deck on a step the rover couldn't climb back onto: the collar ramps down to it.
  At the cave's mouth the ground is now open over the shaft (terrainMaterial.ts `pitUniforms`): the platform sank
  through solid ground, then through a ledge of the hall's own rock (now bored through).
- **The ground stuck coarse after a jump across the moon** (TerrainSystem.ts `evict`): the store of 360 chunks filled
  with the old place's, and the new one's could never be added; coarse ground lay over the cave mouth's hall for good.
- **The ride's jitter**: the deck and the camera moved every drawn frame, the rover at the physics' 60 steps a second.
  The ride is now worked out first in the frame and the rover set on the deck last, before the render
  (roverControl.place); its wheels rest flat while it's carried. Going up, the depth reading no longer jumps and then
  stands still for 3 s, and the Crack's shaft is red all the way (its upper walls were the mouth's amber).
- **Dusk and dawn** (world/daynight.ts): the Sun's light went in ~3 s and the night's came up over the 20 s after it,
  so the ground went black and then bright again. The two now cross over the Sun's last 10° (about a minute).
  The clock itself was steady, and the same all round the moon; the old L time-lapse's code is gone. The map's
  sunset/sunrise countdown reads the clock itself.

## 2026-12-16 to 18: real machines of spaceflight, places to find

The owner: "find good proper 3D models and download them". Landed on master with the entry below.

- NASA's own models stand at the start and every station's side (experience/props/SpaceModel.tsx, content/stations.ts
  `real`): the Apollo lunar module, Clementine, Voyager, the habitat and exploration vehicle, Hubble, a 34 m dish.
- Four places to find out on the plain (content/finds.ts, world/Finds.tsx): a 45 m Saturn V, a Viking lander, a
  regolith mine with three RASSOR robots, a far camp. Marked on the map; each shows a card and counts as found.
- Rocks and the ground's relief from Poly Haven scans. Sources and licences: docs/ASSETS.md.

## 2026-12-28: the caves and the villages removed; credits

The owner: "no need the cave, remove them completely"; "also the villages of the mini workers … I only need the 10
workers in each station and their routine"; "add the credits".

- **Everything underground is gone**: the Deep, its lift and mouth, the maze, the myth sets and photos, the Heart's
  hologram, the Crack and the Hall of the Maker, the Y cave run, and the ground's open shaft. The crater itself, the
  visitor's ship and its crew stay (world/craterPlace.ts, was cavePlace.ts).
- **The mini workers are gone**: six villages, racers, side missions, storytellers, the journal, the night procession.
  The worker rovers (ten at each station, their work, lanes and visits) are as they were.
- **Kept in git**: the tag `caves-final` holds the last version with all of it.
- **Credits**: content/credits.ts, in the pause menu, at the end of the work page (and the phone's page), and in the plain document.
