/**
 * The rover's collision shape (chassis space, metres; +x forward, +y up): the deck and the payload
 * stack on it. Its mass sits low, in the deck, as on the real vehicle, so it doesn't topple in turns.
 */
export const CHASSIS_COLLIDERS: { half: [number, number, number]; at: [number, number, number]; mass: number }[] = [
  { half: [1.25, 0.1, 0.42], at: [0, 0.46, 0], mass: 380 }, // deck, batteries, frame
  { half: [0.55, 0.3, 0.32], at: [-0.25, 0.92, 0], mass: 70 }, // seat, astronaut, mast bases
]
