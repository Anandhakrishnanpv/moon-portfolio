/**
 * The little moon's size, and the scale of everything laid out on it. The layout (stations, massifs, jumps,
 * trial gates, pads, patches) was drawn in chart metres for the 1.2 km moon; on a bigger moon each spot moves
 * out with it (×LAYOUT), keeping its angle from the landing point — the same map, the same sight lines, the
 * drives between spots longer. Sizes of things (pads, buildings, offsets beside a station) stay in metres.
 *
 * 3 km round until 2026-11-11, 1.5 km until 2026-11-20, 1.2 km until 2026-12-10, 2.2 km until 2026-12-12; now
 * 4.2 km — two kilometres more, at the owner's request (a farther horizon, a fuller surface).
 */
export const PLANET_CIRCUMFERENCE = 4200 // m
export const LAYOUT = PLANET_CIRCUMFERENCE / 1200
/** A chart position of the 1.2 km layout, on this moon. */
export const L = (m: number) => Math.round(m * LAYOUT)
