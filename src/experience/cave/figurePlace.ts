/**
 * Where the owner's dotted figure stands in the Heart Hall (cave frame: the hall's floor y = 0, the Heart over its
 * middle): at its edge, 38 m out, in the widest gap between the three tunnels in (they come in at about −32°,
 * −114° and 141° round the hall), facing the Heart. Its height in metres.
 */
const A = (55 * Math.PI) / 180
export const FIGURE_AT: [number, number, number] = [Math.cos(A) * 38, 0.4, Math.sin(A) * 38]
export const FIGURE_HEIGHT = 26
/** Its turn about y so that its front (+z in the cloud's own frame) faces the hall's middle. */
export const FIGURE_YAW = Math.atan2(-FIGURE_AT[0], -FIGURE_AT[2])
