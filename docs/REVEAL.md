# Loading and the holographic reveal (Phase 8)

## Loading

The loader (`components/Loader.tsx`) reports two things honestly:
- **Rover model:** the download progress of the rover and its shadow copy (40% of the bar);
- **Lunar surface:** the first ring of terrain chunks being built in the workers (60%).

Only what the opening view needs is loaded: the two rover models (3.8 + 0.5 MB), Earth's day map
(0.25 MB) and the near terrain. Everything else is generated in code or streams in while driving. When
loading is done, the loader fades away and hands over to the reveal. It doesn't come back, even when
terrain streams in later.

## The reveal (`experience/reveal/`)

The world is reconstructed around the rover over 7.4 s, in the spirit of the Animus in Assassin's Creed:

| Time (s) | What happens |
|---|---|
| 0–0.7 | The loader fades out |
| 0.8–3.0 | **The rover is scanned into being from the ground up.** A scan line climbs it: above it nothing, at it a cyan wireframe (construction lines in the rover's own frame), below it the finished rover. Sparks rise off the scan line. |
| 0.6–2.2 | A disc of ground about 7 m across forms under the rover |
| 2.2–5.8 | **The ground is rebuilt out to the horizon (20 km).** The front grows exponentially, so near and far are rebuilt at the same visual pace. The front glows, the newest ground is only a holographic grid (a square grid plus height contours, sized to stay a pixel or two wide at any distance), and finished terrain and rocks follow behind. |
| 4.6–6.4 | The sky comes up: stars, the Milky Way, Earth, the Sun |
| 5.6–6.8 | The shadows come up |
| 5.4–7.2 | The holographic tint fades from everything built |
| 0–7.4 | **Camera move:** the camera eases in to the opening shot, from closer, higher and a quarter-turn round the rover |

**Controls.**
- Any key or click skips the reveal.
- With reduced motion requested by the system, it is skipped outright.
- The driving controls are locked until the reveal is over.

**How it works.**
- **Shared state.** `reveal.ts` holds the timeline (`revealAt(t)`) and a set of shared shader uniforms.
  The terrain, rocks and rover materials read them in their own shaders through `REVEAL_GLSL`, so
  nothing is swapped or duplicated.
- **Running it.** `RevealDirector.tsx` drives the uniforms each frame.
- **Afterwards.** The reveal is switched off in every shader (a single uniform branch), and the world
  renders exactly as before.

`tests/reveal.test.ts` checks the order: the rover, then the ground, then the sky. It also checks that
nothing is ever un-built, and that everything is complete at the end. `scripts/qa/reveal.js` captures
frames of the reveal in the app.
