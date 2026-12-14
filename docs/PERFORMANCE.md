# Performance

Target: 60 FPS. Reference machine: Intel Iris Xe (integrated, `ANGLE D3D11`), 1600×900, device pixel
ratio 1. FPS is measured in headless Chrome on the real GPU, with no vsync, counting animation frames over
5 s after loading, with the debug overlay off (`?x=noperf`). Repeated runs vary a lot with the laptop's
thermal state (the same build has measured 41 and 70 FPS), so ranges are given.

## Current build (2026-11-03): production build, 1920×1080

Measured on the production build (`npm run build`, served by `vite preview`), driving at turbo for 15 s
(`scripts/qa/stutter.js`). The integrated GPU is reached through Microsoft Edge, which Windows runs on the
Iris Xe; Chrome is set to the GTX 1650.

| GPU | FPS | Median frame | p99 | Resolution held |
|---|---|---|---|---|
| NVIDIA GeForce GTX 1650 (dedicated, high preset) | 110–112 | 8.4 ms | 23–24 ms | 98% of native |
| Intel Iris Xe (integrated, medium preset) | 47–60 in most runs (26–37 in some) | 14–17 ms | 37–74 ms | 50–67% |

The Iris Xe also drives the laptop's own display, so whatever else is on screen (a browser, a video
player) competes for it: the same build measured 26 FPS in one run and 57 in the next. Its median frame
(14–17 ms) is within 60 FPS; the remaining misses are spikes. On the GTX, regular 0.5 s freezes in one
series of runs disappeared on rerunning the same build: another program's load, not the game.

Since the previous table (Iris 38–45 FPS, GTX 103–119):
- **Terrain in one draw call.** All terrain chunks live in one `THREE.BatchedMesh` (`TerrainSystem.ts`),
  drawn with a single multi-draw call (`WEBGL_multi_draw`) instead of ~180, each chunk still culled
  against the view. Every chunk has the same layout, so a retired chunk's slot is refilled in place.
- **The controller reads the GPU's own time** (timer queries, now in production too; `?x=notimer` turns
  them off). It jumps straight to the resolution the GPU can afford (GPU time grows with the pixel count;
  aiming for 75% of a 60 FPS frame), instead of 5% steps every 3 s. A frame missed while the GPU was
  mostly idle is the CPU's, so the resolution isn't lowered for it. Before this, a few early hitches left
  the GTX at 60% resolution for the rest of the drive. Browsers without timer queries (Safari, Firefox)
  use the missed-frame rules below.
- **Rock scatter warming:** 0.5 ms a frame on integrated graphics (1.5 ms on dedicated).

### What this pass built

1. **Stall-free dynamic resolution** (`app/RenderPipeline.tsx`).
   - The scene renders into an HDR buffer allocated once at full size, and a smaller corner of it is used
     to go lighter. Nothing is reallocated.
   - Before this, resizing the canvas stalled the game for up to 2.4 s, and that was the source of the
     long freezes: with resizing off, the GTX went from 70–99 FPS with hitches to 117–119 with no frame
     over 26 ms.
2. **Upscaling.** The image is stretched to the screen with contrast-adaptive sharpening (after AMD
   FidelityFX CAS) on dedicated GPUs, then tone-mapped (ACES).
3. **A controller that watches missed frames, not frame time.**
   - More than 8% missed over 2 s → 10% fewer pixels; 3 clean seconds → 5% more, with a 10-second ceiling
     at the level that last missed.
   - It only defends 60 FPS: on faster screens it never gives up resolution to chase 144.
4. **Quality fallback in place:** MSAA off, then shadow detail halved, with nothing reloaded.
5. **Pixel budget:** the drawing buffer is at most 2560×1440 on a dedicated GPU and 1920×1080 on
   integrated, and MSAA is used only up to about 1080p.
6. **Integrated-GPU detail tier.** Each item was chosen from GPU timer-query measurements
   (`utils/gpuTimer.ts`):
   - terrain LOD factor 1.0 and 48 cells per chunk, about 60% fewer terrain vertices;
   - a 126k-triangle rover instead of 226k;
   - no centimetre-scale regolith relief;
   - no Milky Way, which is a full-screen pass;
   - 3,000 stars instead of 6,000;
   - small rocks drawn only to 22 m;
   - no sharpening.

### Where the integrated GPU's time goes (GPU timer queries, Iris Xe, 50% scale, before the last cuts)

| Part | GPU time |
|---|---|
| Whole scene | 12.3 ms |
| of which terrain | 4.5 ms |
| of which rover | 2.4 ms |
| of which rocks and stations | 2.5 ms |
| of which shadows | 1.3 ms |
| Upscale pass (full-screen) | 3.0 ms |

The frame takes longer than the GPU work it contains. The integrated GPU shares its power budget and
memory bandwidth with the CPU and the browser's compositor, so on such machines the remaining limit is
the whole system rather than any one part of the game.

## Current build: dedicated GPU, high graphics

Measured on the NVIDIA GeForce GTX 1650 (Chrome set to use it through Windows' graphics preference),
driving at turbo for 15 s (`scripts/qa/stutter.js`). The high preset is chosen automatically on a dedicated
GPU: 4× MSAA, 4096² shadows, pixel ratio up to 2.

| Screen | FPS | Median frame | p95 | Resolution held |
|---|---|---|---|---|
| 1920×1080, 1× | 72–108 | 8.6–13.6 ms | 14–22 ms | 86–100% |
| 1920×1080 physical (1.5× scaling) | 58–99 | 9.7–16 ms | 12–25 ms | 70–96% |

Results swing widely with the machine's other load: other programs held the CPU at 59–91% during these
runs. In the better runs 99% of frames finished within 14 ms. Isolated hitches of 0.1–0.5 s still appear,
about one per 15 s run, in frames where none of the game's measured work ran.

What this pass changed:
- **Removed** the combat system and the Titan.
- **Terrain streaming budget:** finished chunks are added one per frame, nearest first.
- **Calmer dynamic resolution:**
  - it waits 3 s after load;
  - it steps down only after 1.5 s of long frames, and up only after 4 s of short ones;
  - its floor is 70%.
  Each change resizes the canvas, which costs a frame.
- **Physics-ground worker:** warmed up at start, and the main thread waits for its result while there is
  still ground under the rover.
- **Timeline marks:** `utils/perfMarks.ts` records heavy work in dev, and `stutter.js` reports what ran in
  each long frame.

## Current build: a steady 60 FPS

Measured on the reference GPU at 1600×900, driving at turbo for 15 s (`scripts/qa/stutter.js`), default
(medium) preset with dynamic resolution:

| | FPS | Median frame | p95 | Worst frame | Frames over 100 ms |
|---|---|---|---|---|---|
| Before this pass | 23–35 | 26–45 ms | 47–81 ms | 138–628 ms | 3–12 |
| Now | 65–66 | 14.5–14.9 ms | 22–23 ms | 61–73 ms | 0 |

What it took, in order of effect:

1. **No shader compiles mid-drive.** On Direct3D each first-use compile froze the game for 0.1–0.8 s: the
   Sun's disc and glare (compiled only when first seen) and the wheel-track shaders (first stamp, first
   shift). Everything is now compiled behind the loader (`gl.compile`), the off-screen ones into their own
   render target.
2. **The rover:**
   - 511k → 226k triangles (`rover:build`, 5.6 mm error);
   - the parts that don't move merged per material, which takes draw calls from 333 to 157 in the
     whole scene;
   - standard materials instead of physical ones (clearcoat and sheen).

   With the rover off, the scene ran at 60 FPS; with it on, it ran at 35.
3. **Nothing heavy on the main thread while driving:**
   - The physics ground patch (170 ms) is now built in a worker, ahead of the rover.
   - Rocks are cached per ground cell (a fresh 32 m step costs 10 ms, down from about 150 ms across its
     three users).
   - The rock cache is warmed 1.5 ms a frame ahead of the rover.
   - The rock meshes are no longer re-created.
4. **Dynamic resolution** (`app/AdaptiveResolution.tsx`):
   - It holds the frame under 16.7 ms by rendering 60–100% of the pixels.
   - It settles at about 80–88% on the reference GPU.
   - The device pixel ratio is capped at 1.5.
5. **Lighter terrain and shadows:**
   - LOD factor 1.7 → 1.4: fewer, larger chunks, with the morph hiding the switch.
   - A plain PCF shadow filter instead of PCF-soft.
   - The Sun-shadow march shortened from 9 km to 3 km now that there are no mountains.

The default preset is now `medium`. `high` adds 4× MSAA, which drives dynamic resolution to its 60% floor
on this GPU.

## Earlier measurements (Phase 4), by preset

Standing is the rover at rest. Driving is holding W, which redraws the shadow map every frame, streams
terrain and moves the physics patch and the rocks.

| Preset (`?quality=`) | MSAA | Shadow map | Standing | Driving |
|---|---|---|---|---|
| high (default) | 4× | 2048² | 41–70 | 28–47 |
| medium | off | 2048² | 88–91 | 62–64 |
| low | off | 1024² | not measured | not measured |

**Verdict:** `medium` meets 60 FPS while driving on this integrated GPU, and `high` does not. Phase 12
will choose the preset automatically from measured frame times.

## What was measured and changed

| Step | FPS (high) | Finding |
|---|---|---|
| First build | 18 | |
| Logarithmic depth off | 26 | Log depth writes depth per fragment, which disables the GPU's early-Z. Replaced by a 0.25 m near plane: the depth step is ~2 mm at 100 m. |
| Reversed-Z depth | — | Renders a black frame on three r171 here; not used |
| Shadows off (for scale) | 30 | Re-rendering the 500k-triangle rover into a 4096² map every frame was the largest cost. The map now redraws only when the light moves or a shadow caster is added. |
| Depth fix + static shadow map | 43 | |
| Cobbles to 35 m (from 55 m) | 52 | 3,443 → 1,837 rocks; the ones removed would each be under 2 px |

Phase 4 (driving):

| Step | Driving FPS (high) | Finding |
|---|---|---|
| First drivable build | 20 | The shadow map redrew every frame even at rest, because the suspension's sub-millimetre jitter moved the shadow camera |
| Redraw only when the rover moves more than 4 mm | 20 driving, ~40 at rest | |
| Rover shadow from a coarse copy (`rover-shadow.glb`, 42k triangles, same parts) | about 21 | The shadow pass's triangles weren't the main cost |
| Shadow map 4096² → 2048² | 38 | Clearing and filling a 4096² depth map every frame is the cost on integrated-GPU memory bandwidth. At 2048² over 70 m a texel is 3.4 cm, and the PCF-soft edge hides it (checked in screenshots). |
| One layer of shader pebbles instead of two | within noise | |

Phase 6 (dust and tracks), medium preset, driving. Three runs each, interleaved, median frame time:

| Configuration | Median frame (ms) | Finding |
|---|---|---|
| Neither | 19.4–20.5 | |
| Tracks only | 19.4–20.3 | The track map and its terrain-shader lookup cost about nothing |
| Dust only, first version | 23.7–27.7 | |
| Dust with uploads skipped, for comparison | ~20 | The cost was not the JavaScript (0.09 ms a frame) nor drawing the points: it was updating vertex buffers the GPU was still drawing from, which stalls the pipeline under ANGLE/D3D11 |
| Dust, one interleaved buffer in three GPU copies used in turn | same as without dust (24.1–25.3 vs 24.2–24.7 in that session) | Fixed |

Scene totals (from the debug overlay): about 2.1 million triangles without rocks (rover 511k, terrain about 1.6M), and about 320 draw calls.

## Profiling switches

`?x=a,b,…` (`src/stores/profileFlags.ts`) turns single costs off to measure their share:

- `noshadow`
- `noaa`
- `norover`
- `norocks`
- `noperf` (hides the debug overlay)
- `notimer` (no GPU timer queries: the resolution controller falls back to missed frames)
- `dpr1`
- `logdepth` (turns the logarithmic depth buffer back on, for comparison)

The debug overlay (dev builds or `?debug`) shows FPS, CPU and GPU time, draw calls, triangles, geometries,
textures and shader programs.

## Next (Phase 12)

- **Automatic preset.** Choose the preset from a short frame-time probe, and lower it when frame times
  stay high.
- **Streaming hitches.** While driving, 120–180 ms frames come from rebuilding the physics patch and
  re-scattering rocks on the main thread. Both should move to a worker.
- **Fewer terrain triangles.** Draw fewer terrain triangles on the horizon (the LOD factor, or
  geomorphing).
- **Smaller bundle.** Split the JavaScript bundle (currently 1.43 MB, 424 kB gzipped).

## 2026-12-14: sharper textures and further detail, old against new

Production builds of the previous commit (old) and this one (new) side by side, `?x=noperf,fixres` (full
resolution, no dynamic scaling), 1280×760 headless, the median over 5 s standing at the start and 8 s driving at
turbo; two runs each. GPU = the scene + bloom + blit timer queries.

| GPU | build | GPU still | GPU driving | frame still | frame driving |
|---|---|---|---|---|---|
| GTX 1650 (Chrome) | old | 6.7–6.9 ms | 6.8–7.2 ms | 10–12 ms | 9–13 ms |
| GTX 1650 (Chrome) | new | 6.9–7.2 ms | 7.5–7.8 ms | 12–13 ms | 11–13 ms |
| Iris Xe (Edge) | old | 18.3–18.8 ms | 17.5–19.0 ms | 30–36 ms | 33–36 ms |
| Iris Xe (Edge) | new (with LOD_K 1.15) | 18.7–20.1 ms | 18.3–19.3 ms | 33–34 ms | 35–37 ms |

- On the GTX the new filtering and distances cost 0.3–0.6 ms of a 16.7 ms frame: it stays well over 60 FPS.
- On the Iris Xe the larger terrain reach measured +0.5–1 ms, inside the run-to-run noise (two identical runs of one
  build: 16.7 and 20.3 ms) but not free on a GPU already past its budget at full resolution, so integrated graphics
  keep LOD_K 1.0 and the 22 m cobbles; they get only the 8× filtering (sampling cost, no new geometry). Toggling the
  Iris's big costs one at a time (`nominis` −2.6 ms, `nolife` −4.5 ms, `noshadow` −2 ms, each within that noise) shows
  no single pass to cut; there it is the dynamic resolution (down to 75%) that keeps the frame.
- Contamination: a browser tab of the owner's was using ~5 of the 8 CPU threads during the first runs (frames of
  0.3–0.5 s in both builds); these figures were taken after it was closed.
