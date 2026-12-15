/** Baked light and glow colours are stored as Uint16 normalized, times this (HDR). */
export const BAKE_SCALE = 8
/** The lift's shaft (m): its radius, and the spacing of its lamp rings (under the mouth and in the caves alike). */
export const SHAFT_R = 4.2
export const LAMP_GAP = 8
/** The lift's deck (m: as wide as the shaft's rails and lamps let past), and the collar that closes the ground to it. */
export const PLATFORM_R = 3.6
export const COLLAR_R = 4.8
/** The lift's middle at the cave's mouth (the mouth's frame, z). */
export const MOUTH_PAD_Z = -5.5
/** The caves' mesh chunks: their edge (m). */
export const CHUNK = 32

/** m: the chunks (centres) within this of the lift's pad below are built before it lands; the rest stream in after. */
export const NEAR_R = 120
