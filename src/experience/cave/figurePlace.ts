/**
 * Where the owner's figure stands in the Heart Hall (cave frame: the hall's floor y = 0, the Heart 18 m over its
 * middle): as a hologram on the machine at the hall's middle (HoloMachine.tsx), on the emitter's lens, under the
 * Heart. HOLO is the lens (its top); the figure's feet are on it. Its height in metres.
 */
export const HOLO: [number, number, number] = [0, 1.62, 0]
export const FIGURE_AT: [number, number, number] = [HOLO[0], HOLO[1] + 0.1, HOLO[2]]
export const FIGURE_HEIGHT = 9.5
/** Its turn about y at rest (it turns slowly round, a hologram for every side). */
export const FIGURE_YAW = 0
