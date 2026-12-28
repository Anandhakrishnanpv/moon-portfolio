import { L } from './scale'
/**
 * The stations: one per portfolio section, set down across the valley. Each is a small surface
 * instrument package (experience/stations) the rover drives up to; pressing E there opens its section.
 *
 * Positions (x east, z south, metres from the landing point) were chosen on the flattest, least rocky
 * ground near a spread of nominal spots (relief under 0.35 m within 9 m; rocks cleared around them).
 * The first, "Building our portfolio", is at the landing point beside the lunar lander the rover starts
 * from; the rest are visited in order as waypoints (systems/interaction/waypoint.ts), 24–305 m out
 * (the far ones were brought in by half when the moon was halved).
 */
export interface StationDef {
  id: string
  title: string // the section's name, shown once the station has been discovered
  x: number
  z: number
  /** The lunar module by the landing point: its model (experience/props/SpaceModel.tsx), its height (m), offset from the
   * station (x, z, m) and turn (rad). */
  landmark?: { model: string; height: number; offset: [number, number]; yaw: number }
  /** Real machines beside the station (NASA's own models: experience/props/SpaceModel.tsx), the first its landmark:
   * which, how tall (m), where from the station (x, z, m), its turn from facing the station, how high on a stand. */
  real?: { model: string; height: number; offset: [number, number]; turn?: number; stand?: number }[]
}

const STATION_LIST: StationDef[] = [
  // The landing point: the lunar lander the rover drove off, and the first stop. The rover starts here.
  { id: 'start', title: 'Building our portfolio', x: 7, z: -6, landmark: { model: 'lunar-module', height: 7, offset: [7, -5], yaw: 0.6 } },
  // Then the waypoints, in this order (systems/interaction/waypoint.ts).
  // (×0.8 with the moon on 2026-11-20, then checked for flat ground: tests/interaction.test.ts)
  { id: 'about', title: 'About', x: -16, z: -11, real: [{ model: 'clementine', height: 3.6, offset: [-15, -9], stand: 2.6 }] },
  { id: 'skills', title: 'Skills', x: 64, z: -28, real: [{ model: 'voyager', height: 7, offset: [-15, -12], stand: 2.4 }] },
  { id: 'projects', title: 'Projects', x: -104, z: -82, real: [{ model: 'habitat', height: 4.6, offset: [16, -13] }, { model: 'lunar-rover', height: 3.6, offset: [24, -8], turn: 0.7 }] },
  { id: 'experience', title: 'Experience', x: 142, z: 73 }, // (its spaceplane removed at the owner's request, 2026-12-10)
  { id: 'education', title: 'Education', x: -63, z: 105, real: [{ model: 'hubble', height: 10, offset: [16, 11], stand: 1.2 }] },
  { id: 'certifications', title: 'Certifications', x: 205, z: -134 },
  { id: 'contact', title: 'Contact', x: -200, z: 24, real: [{ model: 'dish', height: 15, offset: [-18, -12] }] },
]
/** (spread out with the moon, 2026-12-10: content/scale.ts — except the start, by the lander) */
export const STATIONS: StationDef[] = STATION_LIST.map((s) => (s.id === 'start' ? s : { ...s, x: L(s.x), z: L(s.z) }))

/** Within this distance (m) of a station's centre, the rover can interact with it. */
export const INTERACT_RADIUS = 7
/** Within this distance (m), a station counts as discovered (its name shows from then on). */
export const DISCOVER_RADIUS = 40
/** Ground kept clear of rocks around each station (m). */
export const CLEARING_RADIUS = 9
