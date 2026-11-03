# Gameplay: autodrive, camera, music

## Controls

| Input | Action |
|---|---|
| W / S, A / D (or arrows) | Drive, steer |
| Shift / Space | Turbo / brake |
| Click the game | Capture the mouse: free look, as in a third-person driving game (Esc releases it) |
| Mouse | Look around; leave it still while driving and the view swings back behind the rover |
| Right button (held) | Closer, over-the-shoulder view |
| Q | Autodrive on/off (any driving key takes back control) |
| E / Esc | Open / close a station |
| M, or the speaker button (bottom right) | Sound on/off: the rover's sounds (remembered). No background music (removed 2026-11-03) |
| R | Cinematic camera on/off |
| Mouse wheel | Zoom, from close in to 700 m out (the whole moon) |

**Gamepad** (standard mapping; Xbox, PlayStation and most others): RT accelerate, LT reverse/brake (both
analogue), left stick steer, right stick look around, RB turbo, X brake, A open a station, B close, Y
autodrive, View/Share cinematic camera. Read once a frame through the Gamepad API (`systems/input/controls.ts`).

## Cinematic camera (`experience/camera/cinematic.ts`)

R (or View) hands the camera to a director that cuts between shots every 7 s while you keep driving,
never the same shot twice running: tracking alongside, low from the front as the rover drives at the
lens, down by a wheel looking back, a slow orbit, a crane rising away, a fixed fly-by it passes, a long
telephoto, the rover against Earth, a drone overhead. Letterbox bars come in and the HUD fades out. R again
returns to the normal camera, which swings back round behind the rover. `scripts/qa/cinematic.js`
screenshots it through several cuts.


## Autodrive (`systems/autodrive/autopilot.ts`)

**Driving.**
- Q engages it. It uses pure pursuit along an invisible 5.65 km loop round the plain (`content/orbit.ts`), aiming 10 m plus 2.2 s of travel ahead.
- From anywhere off the road, the same target leads back onto it.
- It cruises at 5.5 m/s and slows for bends.
- If it stalls, it backs out for 2 s and tries again.
- A 4-minute headless run stayed within 5 m of the centre line (`tests/drive.test.ts`).

**Camera.** Side-on, like Hill Climb Racing:
- level horizon;
- the rover crossing the screen left to right, a little ahead of centre;
- eased in and out.


## Sound (`systems/audio/music.ts`)

No background music: the soundtrack was removed on 2026-11-03. The only sounds are the rover's (motor,
ground, brakes, suspension, rattles: `systems/audio/roverAudio.ts`), starting on the first key press or
click (browsers require one). M or the speaker button mutes them.

## GPU

The canvas requests the high-performance GPU, and `app/gpu.ts` detects what it actually got:
- **Dedicated GPU:** the high preset (4× MSAA, 4096² shadows) at up to 2× pixel density.
- **Integrated graphics:** the medium preset, up to 1.5×.

Dynamic resolution then holds 60 FPS on either. This laptop has an NVIDIA GeForce GTX 1650 beside the
Intel Iris Xe. Windows decides per browser which GPU it gets, and Chrome runs on the Iris Xe by default.
The setting is under Settings → System → Display → Graphics: pick the browser and choose High
performance. The PowerShell commands in the project README do the same.


## Station landmarks

A station can have a supplied model beside it (`landmark` in `content/stations.ts`). The Skills station
has the lunar lander:
- 7 m tall, built 1.98M → 120k triangles with 2K WebP textures (2 MB);
- solid, casting shadows, rocks cleared around it;
- its fully-metallic export toned down so its colours show under the black sky.

## Station guides (`experience/stations/HoloAstronaut.tsx`)

Each station has a holographic astronaut on a projector pad beside it: a spacesuited figure drawn in light
(glowing edges, scan lines, a faint flicker). It powers up from the feet as the rover comes within ~34 m,
turns to face you, breathes and sways while idle, waves when the rover is in reach (E to open), and opens
its arms while the station's panel is open. `scripts/qa/holo.js` screenshots it.

## Sky

Earth is drawn 3.5× its true size, looming close over the little moon. The constellation figures show
only their stars (no lines), and the gold P beside Earth.
