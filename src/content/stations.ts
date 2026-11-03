/**
 * The stations: one per portfolio section, set down across the valley. Each is a small surface
 * instrument package (experience/stations) the rover drives up to; pressing E there opens its section.
 *
 * Positions (x east, z south, metres from the landing point) were chosen on the flattest, least rocky
 * ground near a spread of nominal spots (relief under 0.35 m within 9 m; rocks cleared around them).
 * The first is 24 m away, in the opening view; the rest lie 175–611 m out, to be found.
 */
export interface StationDef {
  id: string
  title: string // the section's name, shown once the station has been discovered
  x: number
  z: number
  /** A model standing beside the station: a glTF in public/models, its height (m), offset from the
   * station (x, z, m) and turn (rad). */
  landmark?: { url: string; height: number; offset: [number, number]; yaw: number }
}

export const STATIONS: StationDef[] = [
  { id: 'about', title: 'About', x: -20, z: -14 },
  { id: 'skills', title: 'Skills', x: 160, z: -70, landmark: { url: '/models/lander/lander.glb', height: 7, offset: [14, -6], yaw: 0.6 } },
  { id: 'projects', title: 'Projects', x: -260, z: -206 },
  { id: 'experience', title: 'Experience', x: 356, z: 182 },
  { id: 'education', title: 'Education', x: -158, z: 262 },
  { id: 'certifications', title: 'Certifications', x: 512, z: -334 },
  { id: 'contact', title: 'Contact', x: -500, z: 60 },
]

/** Within this distance (m) of a station's centre, the rover can interact with it. */
export const INTERACT_RADIUS = 7
/** Within this distance (m), a station counts as discovered (its name shows from then on). */
export const DISCOVER_RADIUS = 40
/** Ground kept clear of rocks around each station (m). */
export const CLEARING_RADIUS = 9
