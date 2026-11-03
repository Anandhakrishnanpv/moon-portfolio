/**
 * The rover's collision shape (chassis space, metres; +x forward, +y up): the deck and the payload
 * stack on it. Its mass sits low, in the deck, as on the real vehicle, so it doesn't topple in turns.
 */
export const CHASSIS_COLLIDERS: { half: [number, number, number]; at: [number, number, number]; mass: number }[] = [
  { half: [1.62, 0.13, 0.55], at: [0, 0.6, 0], mass: 525 }, // deck, batteries, frame
  { half: [0.72, 0.39, 0.42], at: [-0.32, 1.2, 0], mass: 95 }, // seat, astronaut, mast bases
]
