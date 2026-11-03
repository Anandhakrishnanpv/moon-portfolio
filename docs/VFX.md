# Dust, tracks and environmental feedback (Phase 6)

## What the wheels do to the ground

After every physics step, `src/experience/rover/telemetry.ts` reads each wheel:
- whether it touches the ground, and where;
- how hard it presses (its spring force);
- the force it puts through the ground along the wheel (driving or braking) and across it (turning);
- the share of its grip in use: (force along + across) ÷ (0.9 × load). At 1 or more, the wheel is slipping.

The dust and the tracks are driven only by this, so they follow the physics rather than the key presses.

## Dust (`vfx/dustPlume.ts`, `vfx/dust.ts`, `vfx/WheelDust.tsx`)

Two layers, launched by the same wheel physics.

Kept light (2026-11-03): about 16 grains and 20 plume sprites per second per wheel per m/s, thrown
knee-high, fainter. More when a wheel slips.

**The rooster tail** (`dustPlume.ts`).
- The sheet of fine dust a wheel throws on the Moon, as in the Apollo rover films.
- Each particle is a soft, translucent sprite stretched on screen along its velocity: the streak a grain
  draws in a frame. Thousands of them read as continuous fans of dust arcing up and back down, not as
  dots.
- In vacuum nothing billows: each particle flies a clean parabola and vanishes as it lands.
- It is lit by the Sun and glows looking toward it through the spray.

**Clods and grains** (`dust.ts`): coarse specks within the sheet.

**No air on the Moon.** A grain thrown up by a wheel doesn't drift, hang or billow. It flies a clean
parabola under 1.62 m/s² and drops back: the "rooster tails" filmed behind the Apollo rovers. A grain
thrown up at 2 m/s rises 1.2 m, where on Earth it would rise 0.2 m.

**GPU flight.** Each grain is fully described by its launch: position, velocity and time. The GPU
computes its whole flight; the CPU writes only newly launched grains into a ring buffer (9,000 / 6,000 /
3,000 grains on the high / medium / low preset). A landed grain lies where it fell for 1.6 s and then
fades into the ground.

**How each wheel throws dust:**

| Situation | Dust |
|---|---|
| Rolling | Lifted by the tread and released backwards and up at 20–65°, at up to ~85% of the speed. The arcs rise higher the faster the rover goes. |
| Driving hard (accelerating, climbing) | More grains, thrown lower and further back as the wheel digs |
| Braking | Soil shoved forward, ahead of the wheel |
| Turning | Soil pushed out of the turn, a sideways spray |
| Slipping | The most dust: the emission rate scales with slip |

**Looks.**
- Each point stands for a clump of grains, 1–4 cm, and is never drawn larger than 3.5 px, so up close it
  stays a speck.
- A grain in the air faces the Sun square on, while the ground takes the Sun at 13°, so lit grains are
  brighter than the surface they came from.
- Looking toward the Sun through the spray, it glows (forward scattering).

## Wheel tracks (`vfx/tracks.ts`, `vfx/WheelTracks.tsx`, `terrain/terrainMaterial.ts`)

**The track map.** An 80 m square map around the rover, 2048² at about 4 cm per texel. Each frame every
wheel touching the ground is stamped into it, from where it touched last frame to where it touches now,
so the track has no gaps at any frame rate. Each texel stores:
- how deep the wheel pressed (deeper when slipping);
- which way it was rolling;
- how far in from the track's edge it is. This falls to zero at the edge, like the empty map around it,
  so texture filtering never shows a seam.

**Drawing it.** The terrain shader adds the rut to the regolith's bump height, so ruts take the Sun's
light like the rest of the ground:
- a rut about 2 cm deep, with sloping sides;
- the chevron tread plates of the wire-mesh tyre, every 9 cm;
- the compacted regolith slightly darker.

**Following the rover.** When the rover is 14 m from the map's centre, the map shifts by copying itself
at an offset, so the tracks stay where they were made. Tracks older than the map's reach are forgotten.

## The rover gets dusty

With no fenders, the wheels throw regolith over the rover. A shared dust level in `roverMaterials.ts`
rises with distance driven, and faster when the wheels slip: from 0.8 toward 1.2, approaching the limit
over a few hundred metres.

## Checks

- `tests/vfx.test.ts`: grains fly the vacuum parabola and land on the ground; the ring buffer.
- `scripts/qa/dust.js`: in the app, the rover drives past a fixed camera, then brakes and turns.
- `scripts/qa/tracks.js`: in the app, an S-curve, then views back along the tracks.

Profiling switches: `?x=nodust`, `?x=notracks`.
