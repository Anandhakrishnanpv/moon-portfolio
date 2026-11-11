# Project history

A running log of what has been built on moon_poto and where each piece of work lives. Newest at the
bottom. Add to it whenever work lands.

## Where the work lives

| Place | What it holds |
|---|---|
| `master` (commit `1f82eaf`, 2026-11-04) | The last clean, building version before the work below. |
| `wip/recovered-2026-11-04-05` | The uncommitted work found in the main folder on 2026-11-11 (sky, impacts, suspension, QA scripts), plus the merged start page, committed as found. **It does not compile** (see 2026-11-04/05). |
| `claude/website-live-6db874` | Built on `1f82eaf`: the start page (builds, 48/48 tests) and the moon halved (work in progress, 6 tests failing). |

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

## Open

- Finish the smaller moon: physics/terrain mismatch, driving tests' coordinates.
- FPS: frame pacing on integrated graphics (docs/AUDIT.md), and checking the smaller moon's cost.
- Rover wheel jitter.
- Merge the useful parts of the recovered 2026-11-04/05 work onto the committed code.
