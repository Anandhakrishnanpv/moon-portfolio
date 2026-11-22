/**
 * The supplied rover (references/rover/rover-source.glb, a 97-part Tripo model, positions + normals
 * only) mapped part by part: what each mesh is, the finish it gets, and how the movable assemblies are
 * rigged. Identified from colour-coded renders (dev/rover-parts.html) against the reference images in
 * references/rover/. See docs/ROVER.md.
 *
 * Model axes: +X forward (camera mast, front instruments), +Y up, +Z to the rover's right.
 */

export type Finish =
  | 'paint' // white painted aluminium panels and boxes
  | 'gunmetal' // dark anodised suspension arms
  | 'steel' // polished/satin steel masts and tubes
  | 'gold' // gold anodised wheel rims and hubs, rings, fittings
  | 'tyre' // woven steel-mesh tyre with dark tread plates
  | 'dish' // satin aluminium antenna dish
  | 'suit' // EVA suit fabric (white, matte)
  | 'helmet' // helmet shell (white) + gold visor (painted by region at load)
  | 'glove' // dark grey gloves
  | 'seat' // dark charcoal seat
  | 'black' // black plastic/rubber controls, lens housings

/** Part index (tripo_part_N) → finish. Anything not listed is painted panel ('paint'). */
export const FINISH: Record<number, Finish> = {
  // Wheels: tyres, spoked rims, hub discs.
  5: 'tyre',
  6: 'tyre',
  8: 'tyre',
  10: 'tyre',
  11: 'tyre',
  15: 'tyre',
  // Rims: gold on all six wheels (owner's request, 2026-11-11; they were dark gunmetal).
  7: 'gold',
  14: 'gold',
  19: 'gold',
  23: 'gold',
  24: 'gold',
  38: 'gold',
  31: 'gold',
  32: 'gold',
  35: 'gold',
  48: 'gold',
  64: 'gold',
  // Suspension arms, steering links, chassis beams.
  1: 'steel',
  2: 'steel',
  25: 'steel',
  74: 'gunmetal',
  86: 'gunmetal',
  18: 'gunmetal',
  53: 'gunmetal',
  70: 'gunmetal',
  71: 'gunmetal',
  36: 'gunmetal',
  44: 'gunmetal',
  51: 'gunmetal',
  22: 'gunmetal',
  80: 'gunmetal',
  82: 'gunmetal',
  // Masts, posts and small tubes.
  29: 'steel',
  85: 'steel',
  28: 'steel',
  52: 'steel',
  12: 'steel',
  17: 'steel',
  27: 'steel',
  89: 'steel',
  93: 'steel',
  96: 'steel',
  75: 'steel',
  // Fittings and joints.
  60: 'gold',
  91: 'gold',
  92: 'gold',
  77: 'gold',
  50: 'gold',
  81: 'gold',
  83: 'gold',
  88: 'gold',
  94: 'gold',
  61: 'gold',
  62: 'gold',
  // Antenna dish.
  0: 'dish',
  // Astronaut.
  41: 'helmet',
  43: 'suit',
  39: 'suit',
  21: 'suit',
  87: 'suit',
  84: 'suit',
  68: 'suit',
  72: 'suit',
  55: 'suit',
  79: 'suit',
  57: 'suit',
  73: 'suit',
  95: 'glove',
  69: 'glove',
  90: 'glove',
  65: 'glove',
  3: 'seat',
  56: 'seat',
  58: 'seat',
  // Hand controller, camera heads.
  49: 'black',
  40: 'paint',
  63: 'paint',
}

/** The six wheels: tyre, rim and hub parts, and whether the wheel steers (front and rear pairs do). */
export const WHEELS = [
  { id: 'FL', parts: [8, 19, 35], steer: true },
  { id: 'FR', parts: [5, 38, 31], steer: true },
  { id: 'ML', parts: [11, 7], steer: false },
  { id: 'MR', parts: [10, 24, 48], steer: false },
  { id: 'RL', parts: [15, 23, 64], steer: true },
  { id: 'RR', parts: [6, 14, 32], steer: true },
] as const

/**
 * Modelling faults fixed at load: the middle-left tyre (11) is modelled 2.5 cm (model units) off its rim
 * (7), so the rim wobbled round inside it as the wheel turned. The tyre is moved onto the rim, as on the
 * opposite wheel (where tyre and rim share a centre within 1 mm).
 */
export const CONCENTRIC = [{ tyre: 11, rim: 7 }] as const
/**
 * The middle-left wheel has no hub part of its own (the model merged it into its dark rim), so it showed
 * no gold hub and its spin barely read. It gets a copy of the middle-right wheel's hub (48), on its outer face.
 */
export const MIRRORED_HUB = { from: 'MR', part: 48, to: 'ML' } as const

/**
 * High-gain antenna: the dish with its feed and gimbal (part 0) on its stalk (12). Measured from the
 * geometry (scripts/rover-axes.mjs): the stalk's top, the yaw axis, is at (x, z) = (−0.1973, −0.0001),
 * y 0.3895; the gimbal block runs up to y ≈ 0.392, where the bowl's tilt joint is.
 */
export const ANTENNA = { parts: [0], axis: [-0.1973, -0.0001] as const, tiltY: 0.392 }
/**
 * Front stereo camera: the pan unit and head pan together on the mast (28 + 40); the head (40) tilts
 * within it.
 */
// Pan axis: the centre of the post it turns on (part 52, x 0.2470 z 0.0001 from its foot to its top, measured
// 2026-11-11); the pan unit's foot ring sits on it within 2 mm. It was (0.2419, 0.0028), 5 mm off (~2 cm on
// the rover): the head swung off its post as it turned, which read as a broken joint.
export const CAMERA_HEAD = { pan: [28, 40], tilt: [40], axis: [0.247, 0.0001] as const }
/**
 * Astronaut's hands on the control console (49): left hand and wrist band (95, 65, 90), right hand (69).
 * They move at the wrist, so they stay joined to the sleeves (suit parts 79 and 55).
 */
/**
 * Suspension: the arm (or carrier) each wheel hangs from. It swings about its chassis end as the wheel
 * rises and falls (Rover.tsx finds that end from the geometry: the arm's point farthest from its wheel).
 */
export const SUSPENSION: Record<string, number> = { FR: 70, FL: 71, RL: 36, RR: 51, ML: 78, MR: 76 }

export const HANDS = { left: [95, 65, 90], right: [69] }
/** The hand controller the driver grips: the black bar across in front of the seat. */
export const CONSOLE = 49

/** The rover's length as drawn (metres): the model is 0.98 units long. (2.8 m, the LRV's length, until
 * 2026-11-03; drawn 30% bigger since, to suit the little moon.) */
export const ROVER_LENGTH_M = 3.64
