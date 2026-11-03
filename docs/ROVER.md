# Rover

## Source and preservation

The source model is the one supplied in chat, `mars rover 3d model (2).glb`, kept as
`references/rover/rover-source.glb`. It is git-ignored because of its size.

| | Source | Runtime (`public/models/rover/rover.glb`) |
|---|---|---|
| Size | 47.4 MB | 1.9 MB |
| Triangles | 1,951,534 | 226,125 |
| Parts (meshes) | 97 | 97 |
| UVs / textures | none | none (finishes are procedural, see below) |

`npm run rover:build` (`scripts/rover-build.mjs`) does only geometry-preserving work:

- welds duplicate vertices;
- simplifies each part with meshoptimizer, capped at an error of 0.2% of the model's extent (5.6 mm on
  the 2.8 m rover, invisible at driving distance);
  - every part keeps at least min(its triangles, 500), so small parts are never collapsed;
  - a 511k-triangle build at 0.08% error can be regenerated with `npm run rover:build -- 400000`;
- quantises positions to 14 bits and normals to 10 bits;
- compresses with `EXT_meshopt_compression`.

Part names, hierarchy, proportions and silhouette are unchanged. `npm run rover:inspect` writes every
part's triangle count, centre and size to `docs/rover-inspection.json`.

## Scale and axes

The model is 0.98 units long. It is scaled to 2.8 m (`ROVER_LENGTH_M`), about the size of the Apollo
Lunar Roving Vehicle (3.1 m). In model space, +X is forward, +Y is up and +Z is the rover's right.

## Part map

`src/experience/rover/roverParts.ts` maps every part to a finish and to the rig groups (wheels, dish,
camera head, hands, controller). The map was built in `dev/rover-parts.html`, which colour-codes and labels
each part from any view, and checked against the three reference images.

| Finish | Look (from the references) | Parts |
|---|---|---|
| paint | Warm white painted aluminium, light clearcoat | Body panels, boxes, mast heads |
| gunmetal | Anodised dark metal | Wheel rims, suspension arms, frame |
| steel | Polished steel | Beams, masts, tubes |
| gold | Gold hubs and fittings | Wheel hubs, joints |
| tyre | Steel-mesh tyre | Six tyres |
| dish | Metallic white | Antenna dish |
| suit / helmet / glove | Fabric suit, white helmet with a gold-film visor, dark gloves | Astronaut |
| seat / black | Dark seat, black controller | Seat, hand controller |

## Finishes

The model has no UVs, so `roverMaterials.ts` projects all surface detail in the model's own space
(triplanar), on top of `MeshPhysicalMaterial`:

- **Micro-roughness:** handling marks and brushing.
- **Lunar dust:** it settles on upward faces and coats the wheels and lower chassis.
- **Helmet visor:** its region is painted per vertex (`aVisor`) and rendered as a mirror-smooth gold film.

## Shadow copy

`npm run rover:build -- 30000 shadow` writes `public/models/rover/rover-shadow.glb`: the same 97 parts
simplified to 42k triangles (1% error). It is drawn only into the shadow map, and its wheel parts ride
the same pivots as the visible wheels, so the shadows of the wheels steer and spring too.

## Rig

Every moving assembly hangs on a pivot built when the model loads (`Rover.tsx`). Positions come from the
geometry itself: `scripts/rover-axes.mjs` measures the axes. The shadow copy's matching parts ride the
same pivots. Everything that doesn't move is then merged into one mesh per material.

The rig is built once per model: React's dev mode runs effects twice. Before this was guarded, the
second pass re-rigged merged meshes as if they were parts. That was why the dish and the camera head
moved wrongly and pieces flew off.

| Joint | Where | What moves |
|---|---|---|
| Dish yaw | the stalk's axis, (−0.1973, −0.0001), measured at its top | the gimbal block (part 0's triangles below the tilt joint, near the axis) |
| Dish tilt | the gimbal, y 0.392 | the bowl, its ribs and its feed (the rest of part 0) |
| Mast pan | the mast's axis, measured at the pan unit's foot (0.2419, 0.0028) | pan unit and head (28, 40) |
| Mast tilt | the head's centre | the head (40) |
| Suspension arms | each arm's chassis end (its point farthest from its wheel) | arms 70, 71, 36, 51 and carriers 78, 76 swing so their outer end follows the wheel's spring travel |

| Assembly | Parts | Pivot | Moved by |
|---|---|---|---|
| 6 wheels | tyre, rim, hub | wheel centre | the vehicle: spin, steering, spring travel (`docs/PHYSICS.md`) |
| High-gain dish | 0 (dish, feed, gimbal) | bottom of the gimbal | `DishBrain` |
| Camera mast | 28 + 40 pan; 40 tilts | mast axis; head centre | `MastBrain` |
| Hands | left 95/65/90, right 69 | the wrists | `HandsBrain` |

## Mechanisms (Phase 5)

`rig/behaviours.ts` holds the behaviours. They are pure logic over angles in the rover's frame, and
they are tested in `tests/rig.test.ts`.

**Motion.** Every axis moves through a servo (`rig/servo.ts`). Speed and acceleration are limited, so
it starts, cruises and stops like an actuator rather than easing like an interface animation.

**Dish.** On the Apollo rover, the high-gain antenna was pointed at Earth for the TV and voice link, and
only once the rover had stopped. The dish behaves the same way:
- While driving, it sweeps the sky (smaller, slower sweeps).
- Once stopped, it makes a few more search sweeps, then slews onto Earth.
- It then holds the lock, with a faint servo dither, to within 0.15° (measured in the app).
- It never aims below 8° above the deck.
- Where it points at rest comes from the dish's geometry: the dish's smallest principal axis, facing up
  out of the bowl.

**Camera mast.** A robotic survey camera:
- It pans and tilts to a spot, then holds still to observe (0.6–2.4 s).
- When parked, it looks all round and turns to study boulders at least 1 m across within 25 m, each one
  once, for 2–3.5 s.
- When driving, it watches the way ahead (or behind, in reverse) and glances into turns.

**Hands.** The astronaut's hands rest on the control console:
- The wrists turn and roll up to about ±11° with the steering.
- They press forward with the throttle and ease back with the brake.
- A 0.18 s lag gives the deliberate movement of a pressurised glove, with a slight drift at rest.
- The movement is at the wrist, so the gloves stay joined to the sleeves.

`scripts/qa/rig.js` checks all three in the running app. It measures how far the dish points from Earth
and photographs the dish, the mast and the hands.
