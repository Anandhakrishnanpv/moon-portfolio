# Game audit — 2026-11-03

An audit of moon_poto after the little-moon rebuild, run on the production build (`npm run build` +
`vite preview`) in real browsers. **Executed results and code-review findings are kept apart**: every row
marked PASS/FAIL below was run, with what was measured; rows marked NOT TESTED say why.

## Test environment

| | |
|---|---|
| Machine | Windows 11 laptop, on mains power (results on battery are much lower and noisier) |
| Dedicated GPU | NVIDIA GeForce GTX 1650 (Chrome, set to it in Windows' graphics settings) |
| Integrated GPU | Intel Iris Xe (Microsoft Edge, which Windows runs on it) |
| Window | 1920×1080 (and 1280×720 for screenshot checks), headless, driven over the Chrome DevTools Protocol |
| Engine | No game engine: React 19 + React Three Fiber + three.js r171 (WebGL 2), Rapier physics (WASM) |
| Automated tests | Vitest unit and simulation tests (46), browser scripts in `scripts/qa/` |

## Architecture found

- Rendering: WebGL 2 through three.js. One custom render pipeline (`app/RenderPipeline.tsx`): an HDR
  buffer allocated once, dynamic resolution by sub-viewport (no reallocation), 4× MSAA on dedicated GPUs,
  contrast-adaptive sharpening, ACES tone mapping. WebGPU is not used (the WebGL path is the only path,
  so nothing depends on WebGPU being available).
- The world: a sphere 3 km round, terrain streamed in chunks by six worker-built quadtrees, drawn with one
  `BatchedMesh` multi-draw. Physics: Rapier with a ground patch rebuilt in a worker as the rover drives.
- Input: keyboard, mouse (pointer lock), Gamepad API (polled each frame). Audio: an HTML audio element
  (music) and Web Audio synthesis (rover sounds).

## Functional tests (executed: `scripts/qa/audit.js`, both GPUs)

| Test | Description | Expected | Actual (GTX 1650 / Iris Xe) | Status | Severity |
|---|---|---|---|---|---|
| Load | Assets and first terrain load, the loader hands over | Game shown, no errors | Loaded in 7.9 s (Iris, dashboard); no errors | PASS | — |
| Opening skip | Space during the hologram opening | HUD and compass appear | Shown on both | PASS | — |
| Drive | W held 3.5 s | > 10 km/h | 24 / 24 km/h | PASS | — |
| Turbo | Shift with W | Faster, badge shown | 34–35 km/h, badge shown | PASS | — |
| Brake | Space from speed, 3 s | Near stop | 34 → 1.1 km/h (Iris); 33 → 8 km/h (GTX: airborne over crests part of the time) | WARNING | Low |
| Reverse | S when slow | Reverses, "R" shown | 11 km/h R on both | PASS | — |
| Steering | A with W | Heading changes | Compass turned on both | PASS | — |
| Gamepad accelerate | Simulated pad, RT | Accelerates | 23 / 21 km/h in 3 s | PASS | — |
| Gamepad steer | Left stick right | Turns | Compass moved | PASS | — |
| Gamepad brake | LT, 3 s | Near stop | 3 / 8.3 km/h | PASS / WARNING | Low |
| Gamepad View | Toggle the cinematic camera | On, then off | On and off (once missed: see issue 6) | PASS | Low |
| Cinematic camera | R | Letterbox, HUD hidden, back on R | Works on both | PASS | — |
| Mute | Button, then M | Toggles, remembered | false → true → false | PASS | — |
| Autodrive | Q | Drives itself, badge | 20 km/h, badge shown | PASS | — |
| Take over | A driving key during autodrive | Control returns | Badge gone | PASS | — |
| Zoom | Mouse wheel out to 700 m and back | Whole moon, no errors | Works, no errors | PASS | — |
| Unexpected input | Every key pressed at once | No error | No error | PASS | — |
| Focus loss | Window loses focus with W held | Keys released | Coasts down (no drag on the Moon), not accelerating | PASS | — |
| Interaction | Approach a station, E opens, Esc closes | Prompt, panel | Prompt "E Open About" shown in reach (`scripts/qa/holo.js`); open/close logic in unit tests | PASS | — |
| Station guide | Hologram astronaut near a station | Powers up, waves in reach | Seen in screenshots (`holo.js`) | PASS | — |
| GPU reset | `WEBGL_lose_context`: lose, then restore | Recovers | Restored, rendering resumed, no errors | PASS | — |
| Dashboard | F3 / `?x=dash` | Measured figures | 17 rows, all measured or labelled unavailable | PASS | — |
| Physics | Unit/simulation tests | — | 7 drive tests pass (incl. far side of the moon, autodrive lap progress) | PASS | — |
| Pause / resume, menus, game over, win, levels | — | — | Not features of this game (an open-world portfolio) | N/A | — |
| Save / load | Discovered stations kept in `localStorage` | Kept across reloads | Unit-tested logic; not run across a real reload | NOT TESTED | Low |
| Tab hidden / restored | Background the tab, return | Resumes | Not run (headless tabs don't background) | NOT TESTED | Low |

## Bugs found and fixed in this pass (verified by re-running)

| # | Bug | Effect | Fix | Severity |
|---|---|---|---|---|
| 1 | Loader handed over again whenever terrain streaming dipped below 98% and recovered | The opening re-entered for a frame mid-game (a moment's control lock); wrong loading time | Hand over once (`components/Loader.tsx`) | High |
| 2 | Ground patch for the physics centred 3 s ahead: at turbo that put it past the rebuild distance | A 200 ms synchronous rebuild after every background swap: a freeze every ~1 s at speed | Lead capped at 14 m (`physics/groundPatch.ts`) | Critical |
| 3 | Rock meshes got their colour buffer, and empty ones their first draw, mid-drive | New shader variants compiled on first use: ~0.45 s freezes on Direct3D | Colour buffer and one (invisible) instance from the start (`terrain/Rocks.tsx`) | High |
| 4 | Finest terrain level too fine (0.18 m spacing) | 1.7 M triangles; the GTX fell to 25–39 FPS | 0.37 m spacing; shader relief carries the cm detail (`terrain/quadtree.ts`) | High |
| 5 | Stations sat on up to 1.2 m of relief on the new terrain | Tilted stations, lander legs in the air | Level pads blended into the ground (`terrain/heightfield.ts`) | Medium |
| 6 | Physics ground sampled the height a little to the side of each point | Up to 33 cm between drawn and physical ground | Sample points refined twice (`physics/groundPatch.ts`) | High |
| 7 | Hologram projector cone hid the astronaut | Guide unreadable | Faint fading beam | Low |
| 8 | Earlier this session: duplicate terrain chunks leaked batch slots; the middle-left wheel's rim was off-centre | Terrain stopped streaming after a long drive; wobbling rim | Fixed and committed | Critical / Medium |
| 9 | r3f-perf (the old overlay) counted only the last render call | Reported 1 draw call, 2 triangles | New dashboard counts the scene pass | Medium |

## Open issues (prioritised)

1. **An occasional 0.4–0.5 s hitch when driving starts** (1 run in 3 on the GTX). Not traced to any
   marked game work; likely a first-use GPU pipeline set-up. Medium.
2. **Frame pacing on integrated graphics**: 55–58 FPS on the Iris Xe (median 15–16 ms), short of a locked
   60. The GPU is near its limit even at reduced resolution. Medium.
3. **No braking while airborne**: at turbo the rover flies over crests in the low gravity (1–2 s), where
   the brakes can't act. By design (physics), but it can feel unresponsive. Low.
4. **Gamepad presses shorter than a long frame can be missed**: the Gamepad API has no button events;
   buttons are polled once a frame. Only matters if a hitch coincides. Low.
5. **The frame of reference is undefined at the moon's two poles** (as on any globe): the compass and the
   sky's turn swing quickly there. The autodrive loop stays far from them. Low.
6. Firefox and Safari not tested (not installed); Lighthouse, Spector.js and RenderDoc not run (not
   installed; no new dependencies added for the audit).

## Performance (production build, 1920×1080, 15 s turbo drive or 30 s autodrive; mains power)

| | Before the rebuild (flat 16 km world) | After (3 km moon) |
|---|---|---|
| GTX 1650, FPS | 100–112 | 85–107 (autodrive 90–107, turbo 85–88) |
| GTX 1650, median frame | 8.3–9.1 ms | 8.3–9.8 ms |
| GTX 1650, GPU time | 3.9–4.5 ms | 6–7 ms (bigger rover, hologram guides, sky) |
| Iris Xe, FPS | 47–60 (noisy) | 55–58 |
| Iris Xe, median frame | 14–17 ms | 15–16 ms |
| Draw calls (scene pass) | — (old overlay miscounted) | 132–163 |
| Triangles (scene pass) | — | 0.6 M (Iris) – 1.3 M (GTX) |
| Shader programs | — | 31–34 |
| Loading time | — | 7.9 s (Iris, Edge) |

The dashboard (F3) cost nothing measurable (autodrive with and without it: within run-to-run noise).

## Graphics quality

| Item | State |
|---|---|
| Resolution | Native up to 2560×1440 on dedicated GPUs (1440×810 on integrated), dynamic resolution holds the frame rate without reallocating buffers |
| Anti-aliasing | 4× MSAA on dedicated GPUs; off on integrated (with sharpening off too) |
| Upscaling | Contrast-adaptive sharpening (after AMD FidelityFX CAS) when below native |
| Shadows | Real-time 4096² sun shadows around the rover (dedicated); crater shadows baked per vertex for the Sun over each point |
| Lighting | Low warm sun, cool sky fill and warm ground bounce, image-based reflections; always daytime on the little moon |
| Materials | Physically based: Lommel–Seeliger regolith with opposition surge, metal/foil rover finishes |
| LOD | Six quadtrees, 0.37 m near spacing, one chunk per face beyond the horizon; rocks by distance |
| Texture filtering | Anisotropic on the Earth map; procedural detail faded by pixel footprint (no shimmer) |
| Post-processing | Tone mapping and sharpening only; no motion blur (none wanted at these frame rates) |

## Stability

- **Soak**: 3.5 minutes of autodrive round the moon with a full zoom out and back: no errors; objects
  (398), geometries (170) and textures (13) constant; JS heap 149–178 MB, not growing.
- **GPU reset**: context lost and restored: recovered, no errors (both GPUs).
- **Unexpected input**: all keys at once, focus loss mid-drive: no errors, keys released.

## Compatibility

| Browser / GPU | Result |
|---|---|
| Chrome + GTX 1650 (dedicated) | All functional checks pass; 85–107 FPS |
| Edge + Iris Xe (integrated) | All functional checks pass; 55–58 FPS |
| Firefox, Safari | NOT TESTED (not installed). Expected to run; without timer queries, dynamic resolution falls back to missed-frame control |
| WebGPU | Not used; WebGL 2 everywhere |
| Gamepad | Simulated standard-mapping pad: all mapped controls work. A physical controller has not been tested |

## Security

- `npm audit --omit=dev`: **0 vulnerabilities** in the shipped dependencies.
- No server, accounts, network APIs or user-entered text: no injection or session surface.
- `localStorage` (mute, discovered stations) is validated on read (non-strings dropped); tampering can at
  most mark stations discovered.
- Panel content is static and rendered by React (escaped): no XSS path.

## Deployment readiness

**Ready for a local or staging deployment; not yet production-ready** for the stated goal of a locked
60 FPS for everyone. Before production: resolve the occasional start-of-drive hitch (issue 1), decide how
far to cut integrated-graphics detail to lock 60 FPS there (issue 2), and test Firefox, Safari and a
physical controller. The game is not deployed (local only), so HTTPS, caching and post-deployment checks
are NOT TESTED.

## How to re-run

- `npx vitest run` (46 tests)
- `node scripts/qa.mjs "http://localhost:5211/?x=noperf,dash" scripts/qa/audit.js audit` (functional)
- `node scripts/qa.mjs "http://localhost:5211/?x=noperf,dash" scripts/qa/soak.js soak` (3.5 min soak)
- `node scripts/qa.mjs "http://localhost:5211/?x=noperf" scripts/qa/stutter.js bench` (frame times)
- Set `QA_BROWSER` to Edge's path to run on the integrated GPU.
