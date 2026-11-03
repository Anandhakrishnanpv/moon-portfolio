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
| M, or the speaker button (bottom right) | Music on/off (remembered) |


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


## Music (`systems/audio/music.ts`)

The supplied track `D-Minor Sonority.mp3` (`public/audio/d-minor-sonority.mp3`) loops in the background,
fading in on the first key press or click (browsers require one). M or the speaker button toggles it.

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
