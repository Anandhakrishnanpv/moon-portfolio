import { PLANET_R } from '../terrain/heightfield'
import { dirOfLocal, TUBE } from '../world/cavePlace'

/**
 * THE HOLLOW MOON — the master plan (docs/HOLLOW-MOON.md). The single source of truth for where everything
 * inside the moon is: the game builds from it, and scripts/blueprint.mjs draws every map from it.
 *
 * The moon is hollow. Under its crust lies the Void, and in the Void hangs the Inner World, a second sphere
 * whose surface carries the alien city. Gravity points to the moon's centre everywhere, so you drive on
 * the outside of the inner sphere with the crust's underside a ceiling 47 m above, lost in the dark.
 *
 *   radius from the centre (m)
 *   191 ─ the surface (unchanged)
 *   177 ─ the research hall's floor (the cave, unchanged) → the Throat's door in its end wall
 *   157 ─ R_CEIL, the crust's underside: the Throat leaves the rock and spirals down round the Axis Pillar
 *   110 ─ R_IN, the Inner World's ground: the city
 *    96 ─ the Rift's floor (a chasm ring, 20 m wide, round the far side)
 *    62 ─ R_HEART, the Heart of the Moon: under the far pole, reached by the Last Descent
 *
 * The chart: (rho, theta). rho is the arc distance in metres over the inner ground from the Arrival Plaza
 * (where the Axis Pillar stands, under the Throat), up to π·R_IN ≈ 345.6 m at the far pole. theta is the
 * bearing in degrees, 0 toward the Command District (onward, away from the cave), increasing clockwise as
 * seen from above the plaza.
 */

export const R_SURF = PLANET_R
export const R_CEIL = PLANET_R - 34 // ≈ 157
export const R_IN = 110
export const R_HEART = 62
export const RHO_MAX = Math.PI * R_IN // ≈ 345.6: the far pole

// ── The Throat: from a door in the research hall's end wall (local e, s, as world/cavePlace.ts), a short
// corridor, then a spiral road round a vertical axis down through the crust and on through the Void, round
// the Axis Pillar, to the Arrival Plaza ──
export const THROAT = {
  door: [TUBE[TUBE.length - 1][0], TUBE[TUBE.length - 1][1]] as [number, number],
  /** How far beyond the door (true metres, onward along the hall) the Throat's axis stands. */
  axisBeyond: 36,
  /** The spiral's radius (true metres, at every depth), the road's width, its grade. */
  helixR: 20,
  roadW: 9,
  grade: 0.14, // rise over run (8°)
  /** The Axis Pillar's radius: from the crust to the plaza, the spiral round it. */
  pillarR: 7,
}

type V3 = [number, number, number]
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** The chart's pole (the Arrival Plaza, under the Throat's axis) and its bearings' basis: the axis stands
 * `axisBeyond` true metres past the door, onward along the hall (the way its last stretch points). */
const DOOR_DIR: V3 = dirOfLocal(THROAT.door[0], THROAT.door[1])
const ONWARD: V3 = (() => {
  const prev = TUBE[TUBE.length - 2]
  const a = dirOfLocal(prev[0], prev[1])
  const v: V3 = [DOOR_DIR[0] - a[0], DOOR_DIR[1] - a[1], DOOR_DIR[2] - a[2]]
  const k = dot(v, DOOR_DIR)
  return norm([v[0] - k * DOOR_DIR[0], v[1] - k * DOOR_DIR[1], v[2] - k * DOOR_DIR[2]])
})()
const AX = THROAT.axisBeyond / (PLANET_R - 14.3) // (as an angle, at about the hall floor's radius)
export const POLE: V3 = norm([
  DOOR_DIR[0] * Math.cos(AX) + ONWARD[0] * Math.sin(AX),
  DOOR_DIR[1] * Math.cos(AX) + ONWARD[1] * Math.sin(AX),
  DOOR_DIR[2] * Math.cos(AX) + ONWARD[2] * Math.sin(AX),
])
// theta = 0: onward, the way the hall points, continued past the axis.
export const NORTH: V3 = (() => {
  const k = dot(ONWARD, POLE)
  return norm([ONWARD[0] - k * POLE[0], ONWARD[1] - k * POLE[1], ONWARD[2] - k * POLE[2]])
})()
export const EAST: V3 = norm(cross(NORTH, POLE)) // (theta 90: clockwise from north, seen from above)

/** World direction (unit, from the moon's centre) of chart point (rho m, theta °). */
export function chartToDir(rho: number, thetaDeg: number): V3 {
  const a = rho / R_IN,
    t = (thetaDeg * Math.PI) / 180
  const c = Math.cos(a),
    s = Math.sin(a)
  return norm([
    POLE[0] * c + (NORTH[0] * Math.cos(t) + EAST[0] * Math.sin(t)) * s,
    POLE[1] * c + (NORTH[1] * Math.cos(t) + EAST[1] * Math.sin(t)) * s,
    POLE[2] * c + (NORTH[2] * Math.cos(t) + EAST[2] * Math.sin(t)) * s,
  ])
}
/** Chart point (rho, theta °) of a world direction. */
export function dirToChart(d: V3): [number, number] {
  const c = Math.max(-1, Math.min(1, dot(d, POLE)))
  const rho = Math.acos(c) * R_IN
  const t = (Math.atan2(dot(d, EAST), dot(d, NORTH)) * 180) / Math.PI
  return [rho, (t + 360) % 360]
}

// ── Districts: rings (rho) and sectors (theta) ──
export type DistrictId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L'
export type District = {
  id: DistrictId
  name: string
  rho: [number, number]
  theta: [number, number] // (from, to, clockwise; to < from wraps through 0)
  light: string // its light's colour (CSS)
  role: string
}
export const RINGS = {
  plaza: 28, // the Arrival Plaza's edge
  inner: 50, // Inner Ring road
  transit: 95, // Middle Ring: the maglev and its road
  tier1: 128, // the first tier of chambers
  outer: 160, // Outer Ring road (the second tier opens off it)
  tier2: 188, // the second tier
  rift: [214, 234] as [number, number], // the Great Rift (a chasm round the far side)
  deep: 244, // the Deep Ring road
  tier3: 278, // the deep chambers
  forbidden: 310, // the Forbidden Depths begin
}
export const DISTRICTS: District[] = [
  { id: 'A', name: 'Entrance District', rho: [0, RINGS.plaza], theta: [0, 360], light: '#6fe3ff', role: 'Where the Throat lands: the Arrival Plaza round the Axis Pillar, the dead transit hub.' },
  { id: 'B', name: 'Central Megacity', rho: [RINGS.plaza, 104], theta: [0, 360], light: '#8fb4ff', role: 'The city proper: towers, plazas and walkways between the Inner and Middle Rings; the Suspended City hangs above it.' },
  { id: 'C', name: 'Command District', rho: [104, 210], theta: [334, 32], light: '#7fd6ff', role: 'The Moon is run from here: the Command Bridge, Navigation, the AI.' },
  { id: 'J', name: 'Observation District', rho: [104, 210], theta: [32, 106], light: '#9ad8ff', role: 'Earth, watched: surveillance, intelligence, communication, the Ancient Observatory.' },
  { id: 'D', name: 'Science District', rho: [104, 210], theta: [106, 152], light: '#b8f3ff', role: 'Research: the Main Laboratory, the Medical Bay, the sealed Alien Technology Lab.' },
  { id: 'L', name: 'Biological District', rho: [104, 210], theta: [152, 196], light: '#7dff9b', role: 'What they kept alive: biological research, the Crystal Forest.' },
  { id: 'E', name: 'Residential District', rho: [104, 210], theta: [196, 264], light: '#ffcf8a', role: 'Where they lived: life support, the dormitories, the Fallen Civilisation.' },
  { id: 'H', name: 'Military District', rho: [104, 210], theta: [264, 298], light: '#ff6a5a', role: 'Restricted: weapons control and the shield generator.' },
  { id: 'I', name: 'Hangar District', rho: [104, 210], theta: [298, 334], light: '#ffb347', role: 'The fleet: the Main Hangar, the Shuttle Docking Bay, freight and industry.' },
  { id: 'F', name: 'Industrial District', rho: [RINGS.outer - 8, 210], theta: [298, 306], light: '#ffb347', role: 'Freight portals, foundries and the power relay that moves the Rift bridges.' },
  { id: 'G', name: 'Energy District', rho: [RINGS.rift[1], RINGS.forbidden], theta: [0, 360], light: '#5af2ff', role: 'Beyond the Rift: the Power Core, the Engine Cathedral, the Cryogenic Vault, the Black Lake.' },
  { id: 'K', name: 'Deep Restricted District', rho: [RINGS.forbidden, RHO_MAX], theta: [0, 360], light: '#ff2a3c', role: 'The Forbidden Depths round the far pole, and the Last Descent to the Heart.' },
]

// ── The 20 chambers ──
export type Chamber = {
  n: number
  key: string
  name: string
  district: DistrictId
  rho: number
  theta: number
  r: number // footprint radius (m)
  h: number // height (m)
  faces: 'pole' | 'out' // its door faces back toward the plaza, or outward
  gate?: GateId // locked until this gate is open
  purpose: string
}
export const CHAMBERS: Chamber[] = [
  { n: 1, key: 'command', name: 'Main Command Bridge', district: 'C', rho: RINGS.tier1, theta: 0, r: 22, h: 34, faces: 'pole', gate: 'command-seal', purpose: 'The Moon is flown from here: a command platform over a well of light, the observation interface that is the whole far wall.' },
  { n: 2, key: 'navigation', name: 'Navigation Control Room', district: 'C', rho: RINGS.tier2, theta: 346, r: 18, h: 26, faces: 'pole', purpose: 'A three-dimensional star map — with a course plotted to somewhere that is not in any human catalogue.' },
  { n: 3, key: 'core', name: 'Central Power Core', district: 'G', rho: RINGS.tier3, theta: 90, r: 22, h: 38, faces: 'pole', gate: 'rift-bridges', purpose: 'The energy of the whole world: a column of light in turning rings, stalled. Restarting it opens the deep.' },
  { n: 4, key: 'engine', name: 'Main Engine Room — the Engine Cathedral', district: 'G', rho: RINGS.tier3, theta: 0, r: 22, h: 38, faces: 'pole', gate: 'rift-bridges', purpose: 'Engines the size of buildings. They are warm.' },
  { n: 5, key: 'lifesupport', name: 'Life Support Control Room', district: 'E', rho: RINGS.tier1, theta: 210, r: 20, h: 22, faces: 'pole', purpose: 'The world’s lungs: air and water still cycling for a crew that isn’t here. The air is being kept breathable — for whom?' },
  { n: 6, key: 'comms', name: 'Communication Control Centre', district: 'J', rho: RINGS.tier2, theta: 45, r: 18, h: 28, faces: 'pole', purpose: 'Arrays aimed outward, and one aimed at Earth. A signal is still going out, every 26 minutes.' },
  { n: 7, key: 'ai', name: 'AI Control Room', district: 'C', rho: RINGS.tier2, theta: 18, r: 18, h: 26, faces: 'pole', purpose: 'The mind of the place. It is running. It recognises you — and unseals the Command Bridge.' },
  { n: 8, key: 'science', name: 'Main Science Laboratory', district: 'D', rho: RINGS.tier1, theta: 120, r: 22, h: 24, faces: 'pole', purpose: 'Bays of experiments left running; the archive of everything they learned.' },
  { n: 9, key: 'bio', name: 'Biological Research Laboratory', district: 'L', rho: RINGS.tier1, theta: 165, r: 22, h: 22, faces: 'pole', purpose: 'Specimens of every animal Earth ever had, and growth chambers where something is still growing.' },
  { n: 10, key: 'medical', name: 'Medical Bay', district: 'D', rho: RINGS.tier2, theta: 120, r: 16, h: 18, faces: 'pole', purpose: 'Regeneration pods sized for them, and one sized for us.' },
  { n: 11, key: 'cryo', name: 'Cryogenic Chamber — the Cryogenic Vault', district: 'G', rho: RINGS.tier3, theta: 180, r: 22, h: 38, faces: 'pole', gate: 'rift-bridges', purpose: 'Hundreds of pods in a vault that goes up into the dark. Some are empty. Some were opened from inside.' },
  { n: 12, key: 'surveillance', name: 'Earth Surveillance Centre', district: 'J', rho: RINGS.tier1, theta: 55, r: 22, h: 30, faces: 'pole', purpose: 'Earth, live, ten metres across — and the archive behind it, going back before there were people.' },
  { n: 13, key: 'intel', name: 'Intelligence Analysis Room', district: 'J', rho: RINGS.tier2, theta: 68, r: 16, h: 20, faces: 'pole', purpose: 'What they made of us: our languages, our wars, our cities, sorted into patterns we can’t read.' },
  { n: 14, key: 'weapons', name: 'Weapons Control Centre', district: 'H', rho: RINGS.tier1, theta: 285, r: 20, h: 22, faces: 'pole', gate: 'military', purpose: 'The defence of the Moon. Its targeting grid holds one target: the third planet.' },
  { n: 15, key: 'shield', name: 'Shield Generator Chamber', district: 'H', rho: RINGS.tier2, theta: 274, r: 18, h: 30, faces: 'pole', gate: 'military', purpose: 'Rings of field generators. It is why no telescope has ever seen the hollow.' },
  { n: 16, key: 'hangar', name: 'Main Aircraft Hangar', district: 'I', rho: RINGS.tier1, theta: 320, r: 22, h: 36, faces: 'pole', purpose: 'The fleet, racked to the ceiling. The power relay for the Rift bridges is on its maintenance deck.' },
  { n: 17, key: 'shuttle', name: 'Shuttle Docking Bay', district: 'I', rho: RINGS.tier2, theta: 312, r: 18, h: 24, faces: 'pole', purpose: 'Shuttles in their cradles, airlocks to nowhere — and one cradle empty, recently.' },
  { n: 18, key: 'dormitories', name: 'Crew Dormitories', district: 'E', rho: RINGS.tier1, theta: 250, r: 22, h: 26, faces: 'pole', purpose: 'Sleeping alcoves stacked up the walls, a dining hall laid for a meal never eaten.' },
  { n: 19, key: 'alientech', name: 'Alien Technology Research Lab', district: 'D', rho: RINGS.tier2, theta: 142, r: 18, h: 22, faces: 'pole', gate: 'military', purpose: 'Their own technology, studied as if it were someone else’s. Older than they are.' },
  { n: 20, key: 'heart', name: 'Central Alien Intelligence Chamber — the Heart of the Moon', district: 'K', rho: RHO_MAX, theta: 0, r: 24, h: 30, faces: 'pole', gate: 'last-descent', purpose: 'The deepest place. Whatever built them — or whatever they built.' },
]

// ── Signature landmarks ──
export type Landmark = { key: string; name: string; rho: number; theta: number; r: number; what: string }
export const LANDMARKS: Landmark[] = [
  { key: 'void', name: 'The Infinite Cavern', rho: 0, theta: 0, r: 0, what: 'The Void itself: 47 m of dark between the inner ground and a ceiling no light reaches.' },
  { key: 'pillar', name: 'The Axis Pillar', rho: 0, theta: 0, r: THROAT.pillarR, what: 'A column from the crust to the plaza; the Throat spirals down round it.' },
  { key: 'suspended', name: 'The Suspended City', rho: 75, theta: 200, r: 30, what: 'An inverted city hanging from the ceiling over the megacity, lit windows facing down.' },
  { key: 'lake', name: 'The Black Lake', rho: RINGS.tier3, theta: 270, r: 22, what: 'A still black lake; something lit lies far under its surface.' },
  { key: 'observatory', name: 'The Ancient Observatory', rho: RINGS.tier2, theta: 98, r: 16, what: 'An instrument older than the city, aimed up through the crust at where Earth is.' },
  { key: 'forest', name: 'The Crystal Forest', rho: RINGS.tier2, theta: 170, r: 18, what: 'Luminous crystal growths taller than towers; they ring faintly as you pass.' },
  { key: 'fallen', name: 'The Fallen Civilisation', rho: RINGS.tier2, theta: 215, r: 18, what: 'A quarter frozen in the moment of a catastrophe: toppled towers, a road split open.' },
  { key: 'cathedral', name: 'The Engine Cathedral', rho: RINGS.tier3, theta: 0, r: 22, what: 'The engine room (chamber 4) — monumental.' },
  { key: 'vault', name: 'The Cryogenic Vault', rho: RINGS.tier3, theta: 180, r: 22, what: 'The cryogenic chamber (11) — a vault of pods into the dark.' },
  { key: 'forbidden', name: 'The Forbidden Depths', rho: 330, theta: 135, r: 14, what: 'The far pole: even the machines avoid it. The Last Descent opens here.' },
  { key: 'heart', name: 'The Heart of the Moon', rho: RHO_MAX, theta: 0, r: 24, what: 'Chamber 20, under the far pole.' },
]

// ── Roads and transport ──
export type RoadKind =
  | 'boulevard'
  | 'industrial'
  | 'residential'
  | 'research'
  | 'military'
  | 'freight'
  | 'walkway'
  | 'bridge'
  | 'shaft'
  | 'transit'
  | 'cargo'
  | 'evacuation'
  | 'maintenance'
  | 'hidden'
  | 'ring'
  | 'spoke'
export type Road = {
  key: string
  name: string
  kind: RoadKind
  /** A ring at constant rho, or a path of chart points. */
  ring?: number
  path?: [number, number][]
  w: number
  drivable: boolean
  gate?: GateId
}
const spoke = (theta: number, from: number, to: number): [number, number][] => [
  [from, theta],
  [to, theta],
]
export const ROADS: Road[] = [
  { key: 'meridian', name: 'Main Central Boulevard (the Meridian)', kind: 'boulevard', path: spoke(0, RINGS.plaza, RINGS.tier1 - 26), w: 18, drivable: true },
  { key: 'ring-inner', name: 'Inner Ring', kind: 'ring', ring: RINGS.inner, w: 12, drivable: true },
  { key: 'ring-transit', name: 'Middle Ring (under the maglev)', kind: 'ring', ring: RINGS.transit, w: 14, drivable: true },
  { key: 'ring-outer', name: 'Outer Ring', kind: 'ring', ring: RINGS.outer, w: 12, drivable: true },
  { key: 'ring-deep', name: 'Deep Ring', kind: 'ring', ring: RINGS.deep, w: 12, drivable: true, gate: 'rift-bridges' },
  // Spokes from the Inner Ring out between the first tier's chambers (the second tier opens off the Outer
  // Ring). Four go on, through gaps in the second tier, to the Rift's bridges.
  { key: 'spoke-obs', name: 'Observation Way', kind: 'research', path: spoke(28, RINGS.inner, RINGS.outer), w: 10, drivable: true },
  { key: 'spoke-sci', name: 'Research Access Road', kind: 'research', path: spoke(82, RINGS.inner, RINGS.rift[0] - 2), w: 10, drivable: true },
  { key: 'spoke-bio', name: 'Garden Road', kind: 'research', path: spoke(140, RINGS.inner, RINGS.outer), w: 10, drivable: true },
  { key: 'spoke-res1', name: 'Residential Road (east)', kind: 'residential', path: spoke(190, RINGS.inner, RINGS.rift[0] - 2), w: 10, drivable: true },
  { key: 'spoke-res2', name: 'Residential Road (west)', kind: 'residential', path: spoke(230, RINGS.inner, RINGS.outer), w: 10, drivable: true },
  { key: 'spoke-mil', name: 'Military Restricted Road', kind: 'military', path: spoke(268, RINGS.transit, RINGS.outer), w: 10, drivable: true, gate: 'military' },
  { key: 'causeway', name: 'Restricted Causeway (to the West Bridge)', kind: 'military', path: spoke(288, RINGS.outer, RINGS.rift[0] - 2), w: 10, drivable: true, gate: 'military' },
  { key: 'spoke-ind', name: 'Industrial Transportation Road', kind: 'industrial', path: spoke(302, RINGS.inner, RINGS.outer), w: 12, drivable: true },
  { key: 'spoke-cmd', name: 'Command Avenue', kind: 'boulevard', path: spoke(0, RINGS.outer, RINGS.rift[0] - 2), w: 12, drivable: true },
  // The Rift's bridges (gated) and the Deep.
  { key: 'bridge-n', name: 'North Rift Bridge', kind: 'bridge', path: spoke(0, RINGS.rift[0] - 2, RINGS.rift[1] + 2), w: 12, drivable: true, gate: 'rift-bridges' },
  { key: 'bridge-e', name: 'East Rift Bridge', kind: 'bridge', path: spoke(82, RINGS.rift[0] - 2, RINGS.rift[1] + 2), w: 12, drivable: true, gate: 'rift-bridges' },
  { key: 'bridge-s', name: 'South Rift Bridge', kind: 'bridge', path: spoke(190, RINGS.rift[0] - 2, RINGS.rift[1] + 2), w: 12, drivable: true, gate: 'rift-bridges' },
  { key: 'bridge-w', name: 'West Rift Bridge', kind: 'bridge', path: spoke(288, RINGS.rift[0] - 2, RINGS.rift[1] + 2), w: 12, drivable: true, gate: 'rift-bridges' },
  { key: 'deep-in', name: 'The Pilgrims’ Road (to the Last Descent)', kind: 'military', path: spoke(135, RINGS.deep, 326), w: 10, drivable: true, gate: 'rift-bridges' },
  // Non-drivable networks (drawn, and on the maps).
  { key: 'maglev', name: 'High-Speed Transit (the maglev ring)', kind: 'transit', ring: RINGS.transit, w: 4, drivable: false },
  { key: 'maglev-spoke', name: 'Transit spur to the Axis', kind: 'transit', path: spoke(180, 0, RINGS.transit), w: 4, drivable: false },
  { key: 'walk-1', name: 'Skywalk (megacity, north)', kind: 'walkway', path: [[64, -36], [64, 50]], w: 3, drivable: false },
  { key: 'walk-2', name: 'Skywalk (megacity, south)', kind: 'walkway', path: [[64, 150], [64, 236]], w: 3, drivable: false },
  { key: 'freight', name: 'Underground Freight Tunnels (20 m down: the industrial portals, under the Rift, to the Engine)', kind: 'freight', path: [[RINGS.outer, 304], [RINGS.deep, 330], [RINGS.deep, 350]], w: 8, drivable: false },
  { key: 'cargo', name: 'Cargo Conveyor Line (overhead)', kind: 'cargo', path: [[RINGS.outer, 304], [RINGS.outer, 322]], w: 3, drivable: false },
  { key: 'evac', name: 'Emergency Evacuation Route (lanes along the Outer Ring, Residential to the Shuttle Bay)', kind: 'evacuation', path: [[RINGS.outer, 250], [RINGS.outer, 312]], w: 6, drivable: false },
  { key: 'maint', name: 'Core Maintenance Tunnels (under the Power Core)', kind: 'maintenance', path: [[RINGS.deep, 66], [RINGS.tier3 + 26, 90], [RINGS.deep, 114]], w: 5, drivable: false },
  { key: 'hidden', name: 'The Undercroft (hidden passage under the Rift)', kind: 'hidden', path: spoke(215, RINGS.tier2 + 20, RINGS.deep - 6), w: 8, drivable: true, gate: 'undercroft' }, // (an optional way into the Deep before the bridges: by design)
  { key: 'shafts', name: 'Skyhook Shafts (elevators to the ceiling)', kind: 'shaft', path: [], w: 6, drivable: false },
]
/** The Skyhooks: six pillars from the ground to the ceiling with elevator cars, round the megacity. */
export const SKYHOOKS: [number, number][] = [14, 58, 112, 166, 210, 250].map((t) => [80, t])

// ── Progression gates ──
export type GateId = 'command-seal' | 'military' | 'rift-bridges' | 'undercroft' | 'last-descent'
export type Gate = { id: GateId; name: string; opens: string; requires: string; trigger: { rho: number; theta: number; r: number } | null }
export const GATES: Gate[] = [
  { id: 'command-seal', name: 'The Command Seal', opens: 'the Command Bridge', requires: 'Reach the AI Control Room: the AI recognises you.', trigger: { rho: RINGS.tier2, theta: 18, r: 12 } },
  { id: 'military', name: 'Military Clearance', opens: 'the Military District, the Alien Technology Lab', requires: 'Stand on the Command Bridge.', trigger: { rho: RINGS.tier1, theta: 0, r: 10 } },
  { id: 'rift-bridges', name: 'The Rift Bridges', opens: 'the bridges over the Great Rift: the Energy District', requires: 'Throw the power relay on the Main Hangar’s maintenance deck.', trigger: { rho: RINGS.tier1 + 10, theta: 320, r: 8 } },
  { id: 'undercroft', name: 'The Undercroft', opens: 'a hidden passage under the Rift', requires: 'Find the collapsed road at the back of the Fallen Civilisation.', trigger: { rho: RINGS.tier2 + 12, theta: 215, r: 8 } },
  { id: 'last-descent', name: 'The Last Descent', opens: 'the way down to the Heart', requires: 'Restart the Power Core, having seen the Earth Surveillance Centre.', trigger: { rho: RINGS.tier3, theta: 90, r: 10 } },
]

/** The intended order of play (the gameplay map). */
export const PROGRESSION: { step: number; where: string; what: string }[] = [
  { step: 1, where: 'The cave and the research hall', what: 'The surface mystery (unchanged): the hall, the watchers at work. A door in the end wall stands open.' },
  { step: 2, where: 'The Throat', what: 'A spiral road down through the rock. The rock ends: the Void opens, and the city is below.' },
  { step: 3, where: 'Arrival Plaza', what: 'The dead transit hub. The maglev cars stand where they stopped.' },
  { step: 4, where: 'Residential District', what: 'The dormitories, the meal laid out, the Fallen Civilisation: they lived here, and left in a moment.' },
  { step: 5, where: 'Observation District', what: 'The Earth Surveillance Centre: Earth, live, and the archive going back before people.' },
  { step: 6, where: 'Command District', what: 'The AI Control Room wakes and unseals the Command Bridge; the bridge grants military clearance.' },
  { step: 7, where: 'Hangar District', what: 'The power relay on the hangar’s maintenance deck: the Rift bridges extend.' },
  { step: 8, where: 'Across the Rift', what: 'The Engine Cathedral (the engines are warm), the Cryogenic Vault (pods opened from inside), the Black Lake.' },
  { step: 9, where: 'The Central Power Core', what: 'Restarting it: the world lights up — and the Last Descent opens at the far pole.' },
  { step: 10, where: 'The Heart of the Moon', what: 'The end of the road. What is there is not explained.' },
]

/** World position at chart (rho, theta), `lift` m above the inner ground (or at radius r if given). */
export function chartPoint(rho: number, theta: number, lift = 0, r = R_IN): V3 {
  const d = chartToDir(rho, theta)
  const k = r + lift
  return [d[0] * k, d[1] * k - PLANET_R, d[2] * k]
}
