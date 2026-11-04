# Rover physics and driving (Phase 4)

**Engine and timing.** Rapier through `@react-three/rapier`. The world steps at a fixed 60 Hz with lunar
gravity (1.62 m/s²), and rendering is interpolated between steps.

## Pieces

| File | Role |
|---|---|
| `src/systems/input/controls.ts` | One key map: W/A/S/D (or the arrow keys), Shift turbo, Space brake. E (interact) and Esc (exit) are delivered as presses, for the interaction system in Phase 9. |
| `src/experience/physics/groundPatch.ts` | The physics ground: a 96 m heightfield at 0.5 m resolution, sampled from the same `heightAt` the terrain draws (it matches the drawn surface to within 4.4 cm; `tests/physics.test.ts`). It also has a ball collider for every rock larger than 35 cm. The patch is rebuilt around the rover once the rover is 24 m from its centre. |
| `src/experience/rover/chassis.ts` | Collision shape: the deck (380 kg, low) and the seat/astronaut stack (70 kg) |
| `src/experience/rover/vehicle.ts` | The six-wheel ray-cast vehicle, its tuning (`VEHICLE`) and the driving logic |
| `src/experience/rover/RoverVehicle.tsx` | The rigid body, the vehicle, and the model's wheels spun, steered and sprung from the simulation |
| `src/experience/camera/CameraRig.tsx` | Orbit camera that travels with the rover and eases round behind it while driving |

## The handling, and why (off-road game tuning, 2026-11-03)

True lunar physics made the rover sluggish: a sixth of Earth's gravity means a sixth of the grip, so it
could only accelerate, brake and corner at about 1.4 m/s², and the narrow rover tipped at about the same.
It now drives like an off-road game, while jumps still float like on the Moon.

| Quantity | Value | Reason |
|---|---|---|
| Mass | 450 kg | LRV 210 kg empty, plus payload and a suited astronaut |
| Wheels | 6, radius 0.215 m | The model's wheels; positions are measured from the model at load |
| Grip force | Effective gravity 4.2 m/s² while wheels touch the ground, in proportion to how many; lunar 1.62 m/s² in the air | Arcade off-road technique: firm traction and steering on the ground, floaty jumps |
| Terrain following | The grip force keeps pressing in full while the chassis is within 0.5 m of the ground with its wheels just off it, fading out above that | Small crests at speed no longer throw it into the air; a real jump leaves the band at once and floats |
| Downforce | 0.03 m/s² per (m/s)² of ground speed, on top of the grip force (1.5 m/s² at 7 m/s, 3 m/s² at turbo) | Planted at speed, so steering and brakes work at turbo |
| Anti-roll bars | 3,500 N per m of left/right spring difference, per axle | Flat through turns, still free over rocks |
| Air control | Off the ground, roll and pitch are damped (3/s) and eased toward level | Lands on its wheels instead of tumbling after a crest at speed |
| Steering | The four corner wheels, 0.55 rad lock, 3.2 rad/s; the rears counter-steer below 1.5 m/s and are straight by 3.5 m/s | Quick and tight at low speed. Rear steering at speed makes a vehicle oversteer. |
| Suspension | Spring 5.5 (sag and droop about 13 cm), rest length 0.5 m, 27 cm of bump travel; compression damping 1.2, rebound 3.2 | A ray-cast wheel only reaches as far as its spring sags (no preload), so the old stiff spring (9 cm) let the wheels leave the ground over every small dip at speed. Soft compression soaks up bumps instead of launching off them; firm rebound stops it pogoing. The arms visibly swing with each wheel. |
| Top speed | 7 m/s (25 km/h); turbo 10 m/s (36 km/h); reverse 3 m/s | |
| Acceleration / braking | About 3 / 4.4 m/s² (more at speed, with the downforce) | From turbo (10 m/s) it stops in 2.3–3.2 s and 9–17 m on typical ground (was 3–5.4 s and 16–39 m, mostly spent in the air) |
| Steering lock at speed | Limited to 2.8 m/s² of sideways acceleration | Under the tipping point (about 3.4 m/s² with the grip force) |
| Parked | The motors hold it; no coasting drag below 0.3 m/s | The drag flipped sign about zero speed and rocked it |
| Slides | Corner wheels counter-steer into a slide | What a driver does after a hop or a turn taken too fast |
| Rollover | After 2.5 s on its side or roof (and nearly still), the rover is set back on its wheels | |

Boulders are real obstacles. Driving into one stops the rover (`tests/drive.test.ts`).

## Tests

The tests in `tests/drive.test.ts` drive the app's own code headlessly (`tests/sim/driveSim.ts`) and check
that the rover:
- settles on its wheels and holds still;
- reaches its 7 m/s top speed;
- brakes to a firm stop without nosing over;
- takes a full-lock turn at turbo speed without spinning out or rolling, at three sites;
- keeps physics ground under it on a 40 s drive;
- keeps four or more wheels on rough ground over 80% of the time at turbo (93–99% at three sites; it was
  42–70%), and brakes from turbo to a stop within 3.5 s and 19 m;
- still floats off a big crest (a 6 m, 3.5 s jump) and lands on its wheels;
- is stopped by a boulder.

`scripts/qa/drive.js` drives the real app in headless Chrome: it accelerates, turns, uses turbo and brakes,
reporting the HUD speed and taking screenshots.

## Sounds (`src/systems/audio/roverAudio.ts`)

Synthesised live with Web Audio from the physics, so each sound follows the drive (the game's licence:
there's no air on the Moon; this is what you'd hear through the frame and the seat):
- the electric motor's whine, pitch with wheel speed, louder under load, with a turbo layer;
- a ground rumble with speed and with how hard the springs are working;
- a brake squeal and scrape while braking at speed;
- a thump and a spring creak on big suspension hits and on landing a jump;
- clicks and rattles of loose parts, more often over rough ground.

They start on the first key press or click (browsers allow sound only then) and mute with the music.
