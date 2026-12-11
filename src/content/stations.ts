import { asset } from '../utils/asset'
import { L } from './scale'
import { REPAIRS } from './story'
/**
 * The stations: the comms chain the story repairs (content/story.ts — their names are its), set down across the
 * valley; each keeps the id of the portfolio section it once held (the résumé lives on the site's pages). Each is a small surface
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
  /** A model standing beside the station: a glTF in public/models, its height (m), offset from the
   * station (x, z, m) and turn (rad). */
  landmark?: { url: string; height: number; offset: [number, number]; yaw: number }
  /** A landmark built in code (experience/landmarks/models.ts), its offset from the station (x, z, m); it faces the
   * station. */
  built?: { kind: 'satellite' | 'probe' | 'habitat' | 'spaceplane' | 'observatory' | 'antenna'; offset: [number, number] }
}

const STATION_LIST: StationDef[] = [
  // The landing point: the lunar lander the rover drove off, and the first stop. The rover starts here.
  { id: 'start', title: REPAIRS.start.title, x: 7, z: -6, landmark: { url: asset('models/lander/lander.glb'), height: 7, offset: [7, -5], yaw: 0.6 } },
  // Then the waypoints, in this order (systems/interaction/waypoint.ts).
  // (×0.8 with the moon on 2026-11-20, then checked for flat ground: tests/interaction.test.ts)
  { id: 'about', title: REPAIRS.about.title, x: -16, z: -11, built: { kind: 'satellite', offset: [-15, -9] } },
  { id: 'skills', title: REPAIRS.skills.title, x: 64, z: -28, built: { kind: 'probe', offset: [-15, -12] } },
  { id: 'projects', title: REPAIRS.projects.title, x: -104, z: -82, built: { kind: 'habitat', offset: [15, -12] } },
  { id: 'experience', title: REPAIRS.experience.title, x: 142, z: 73 }, // (its spaceplane removed at the owner's request, 2026-12-10)
  { id: 'education', title: REPAIRS.education.title, x: -63, z: 105, built: { kind: 'observatory', offset: [16, 11] } },
  { id: 'certifications', title: REPAIRS.certifications.title, x: 205, z: -134 },
  { id: 'contact', title: REPAIRS.contact.title, x: -200, z: 24, built: { kind: 'antenna', offset: [-17, -11] } },
]
/** (spread out with the moon, 2026-12-10: content/scale.ts — except the start, by the lander) */
export const STATIONS: StationDef[] = STATION_LIST.map((s) => (s.id === 'start' ? s : { ...s, x: L(s.x), z: L(s.z) }))

/** Within this distance (m) of a station's centre, the rover can interact with it. */
export const INTERACT_RADIUS = 7
/** Within this distance (m), a station counts as discovered (its name shows from then on). */
export const DISCOVER_RADIUS = 40
/** Ground kept clear of rocks around each station (m). */
export const CLEARING_RADIUS = 9
