# The little moon (2026-11-03)

The world is a small sphere 1.2 km round (radius ≈ 191 m; 3 km until 2026-11-11, 1.5 km until 2026-11-20): drive straight in
any direction and you come back to where you started (a lap is about 4 minutes at 25 km/h). Before the
little moon, it was a flat 16 × 16 km map.

## Geometry (`world/planet.ts`, `terrain/heightfield.ts`)

- The centre is (0, −PLANET_R, 0) ≈ (0, −191, 0): the landing point, the world origin, is on top.
- Every point has a local frame: `up` (away from the centre), `east` (round the pole axis, world −z is
  north) and `south`. At the landing point it is the world's own (x east, y up, z south), so everything
  near there works as on flat ground. The frame is undefined at the two poles, as on any globe; the
  autodrive loop runs round the equator, far from them.
- Helpers: `frameAt`, `frameQuaternion`, `groundPoint`, `altitude`, `keepAbove`, `arcDistance`,
  `bearingTo`, `headingAt` / `headingDir`, and `chartPoint` (stations are laid out in "chart" metres east
  and south of the landing point, along the ground).

## The surface

- It is laid out on the six faces of a cube (equal-angle face coordinates, in metres). Each face carries
  the existing 2D crater field (`height2D`), and near a face's edge the neighbouring faces' fields are
  blended in (`heightAtDir`, ±~3° of each edge), so there is no seam. The top face's coordinates are
  metres east and south of the landing point, so the ground around the start is as it was.
- Crater sizes re-tuned for a small body: 0.7 m to 120 m (240 m on the 3 km moon; up to 1.4 km on the flat
  map), gentle long undulation (halved with the moon).
- A level pad under each station and the lunar lander, blended into the ground around.
- Terrain chunks: a quadtree on each cube face (`terrain/quadtree.ts`; one level fewer since the moon was
  halved, so the finest chunk stays the same size), 23 m chunks near the camera
  (64 cells: 0.37 m spacing; 48 cells on integrated graphics), one chunk per face beyond the horizon.
  Each vertex stands along its direction from the centre (`terrain/chunk.ts`). Faces whose grid winds the
  other way get a flipped index. All chunks are drawn by one `BatchedMesh` (one multi-draw call).
- The terrain shader's detail (relief, albedo, pebbles) uses 3D noise on the world position.
- Sun shadows are baked per vertex for the Sun as it stands over that point (see "Always daytime").

## Physics (`physics/groundPatch.ts`, `rover/vehicle.ts`)

- The physics world has no gravity; each step the rover is pulled toward the moon's centre (1.62 m/s²),
  plus the off-road grip force while its wheels are down.
- The ground patch under the rover is a heightfield on the tangent plane at its centre, turned to the
  local vertical, with heights measured up from that plane (so the curvature is in the heights: −2.4 m at
  its edge on the 3 km moon). It is 64 m across (96 m on the 3 km moon). Sample points are refined twice so they sit exactly over the ground (`tests/physics.test.ts`:
  within a few cm, on top and a third of the way round).
- Air control, rollover recovery and slide detection all use the local vertical.
- The next patch is centred at most 14 m ahead of the rover (it was 3 s of travel: at 36 km/h turbo that
  put the new patch past the rebuild distance, and a 200 ms synchronous rebuild followed every swap).

## Always daytime (`world/skyFrame.ts`)

On a moon this small, the real Sun would set within a kilometre. Instead, the whole sky (Sun, Earth,
stars, the environment map, the fill light) turns with the rover's position: wherever the rover is, the
Sun stands 13° over the same point of its horizon, as at the landing point. `skyFrame.q` is the rotation
from the landing point's frame to the rover's; `skyFrame.sun` / `.earth` are the world directions.

## Everything else on the sphere

- Rocks: scattered per cube face (each rock belongs to the face it lies in), standing on the local
  vertical. Every rock mesh draws from the start (an invisible instance when empty) and has its colour
  buffer from the start: adding either later compiled a new shader variant mid-drive (~0.45 s freezes).
- Dust: grains fall along the local vertical.
- Wheel tracks: the track map lies on the tangent plane at its centre; when it re-centres, its axes are
  carried over the surface (parallel transport), so old tracks stay put.
- Stations: upright in their own frames (`stations/stationPlace.ts`); their ground rings use 3D
  positions.
- Compass: bearings and great-circle distances in the rover's frame.
- Autodrive: a great circle round the moon through the landing point (`content/orbit.ts`).
- Camera (`camera/CameraRig.tsx`): its own orbit in the rover's frame (three's OrbitControls assume a
  fixed world up). The wheel zooms from 3.5 m out to 700 m: far enough to see the whole moon.
- The opening hologram sweeps over the whole moon; grid lines follow the rover's frame.

## Checks

`tests/terrain.test.ts` (size, seams, chunks on the sphere, coverage, rocks on every face),
`tests/physics.test.ts` (ground on top and partway round), `tests/drive.test.ts` (settles upright on the
far side; autodrive gets well round the moon), `scripts/qa/planet.js` (opening, drive, zoom out).
