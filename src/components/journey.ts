/**
 * "View the work" on a desktop (components/PortraitSite.tsx, wide; components/moonStage.ts): the Moon, and nothing
 * else in the frame but the Earth far behind it and the sky. Each section of the page is a view of it — the camera
 * somewhere round it, the Sun somewhere round it (so its phase), a real place on it facing you — and scrolling
 * glides the camera slowly from one to the next, round the globe.
 */

export type MoonShot = {
  /** the place this view looks down on (selenographic, degrees; east positive) */
  site: { name: string; note: string; lat: number; lon: number }
  /** the camera's distance from the centre, in Moon radii */
  dist: number
  /** where the Moon's centre sits across the screen (-1 left … 1 right of centre, of the half-width) */
  x: number
  /** the Sun, degrees round from behind the camera (0 full, 90 half, 150 a thin crescent); and how high */
  phase: number
  sunUp: number
  /** the camera's look a little away from the site (degrees east, north) so the place isn't dead centre */
  offLon?: number
  offLat?: number
  /** the section's kicker */
  label: string
}

export const SHOTS: MoonShot[] = [
  { site: { name: 'Sea of Tranquility', note: 'Apollo 11 · 1969', lat: 0.67, lon: 23.47 }, dist: 3.4, x: 0.36, phase: 58, sunUp: 8, offLon: -12, label: 'The Moon · Home station' },
  { site: { name: 'Copernicus', note: 'Crater · 93 km', lat: 9.62, lon: -20.08 }, dist: 2.35, x: 0.42, phase: 78, sunUp: 6, label: 'Copernicus · Mission profile' },
  { site: { name: 'Tycho', note: 'Crater · rays 1,500 km', lat: -43.31, lon: -11.36 }, dist: 3.0, x: 0.4, phase: 28, sunUp: 10, offLat: 14, label: 'Tycho · Instrument payload' },
  { site: { name: 'Plato', note: 'Crater · 101 km', lat: 51.62, lon: -9.38 }, dist: 2.6, x: 0.42, phase: 70, sunUp: 14, offLat: -10, label: 'Plato · Field experiments' },
  { site: { name: 'Mare Orientale', note: 'Impact basin · 930 km', lat: -19.4, lon: -92.8 }, dist: 2.8, x: 0.4, phase: 52, sunUp: 4, label: 'Mare Orientale · Flight record' },
  { site: { name: 'Tsiolkovskiy', note: 'Far side · 185 km', lat: -20.4, lon: 129.1 }, dist: 2.5, x: 0.42, phase: 46, sunUp: 10, label: 'Far side · Training' },
  { site: { name: 'Shackleton', note: 'South pole · in shadow', lat: -89.9, lon: 0 }, dist: 2.7, x: 0.42, phase: 84, sunUp: 2, offLat: 22, label: 'South pole · Credentials' },
  { site: { name: 'Taurus–Littrow', note: 'Apollo 17 · 1972', lat: 20.19, lon: 30.77 }, dist: 2.9, x: 0.4, phase: 36, sunUp: 8, label: 'Taurus–Littrow · Open channel' },
  // the end: pulled back, the Earth rising over the limb
  { site: { name: 'Earthrise', note: 'From lunar orbit', lat: 0, lon: 98 }, dist: 3.9, x: 0.3, phase: 70, sunUp: 10, label: 'Earthrise' },
]

/** the Moon's radius, km (for the altitude readout) */
export const MOON_KM = 1737.4
