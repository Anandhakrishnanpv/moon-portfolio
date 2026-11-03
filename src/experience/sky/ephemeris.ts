/**
 * Where things are in the sky above the landing site at a given moment: the Sun, Earth, the planets and
 * the stars, seen from the Moon's surface. Pure maths, no rendering.
 *
 * Sources (accuracy; checked against 2026 events in tests/ephemeris.test.ts):
 *  - Planets and the Earth–Moon barycentre: E. M. Standish, "Keplerian Elements for Approximate Positions
 *    of the Major Planets" (JPL; Table 1, valid 1800–2050), ≲ 1′ for the inner planets, a few ′ for the
 *    outer ones over this period.
 *  - The Moon around Earth: J. Meeus, Astronomical Algorithms (2nd ed., ch. 47), the largest terms only:
 *    ~0.3° in longitude, ~0.2° in latitude.
 *  - The Moon's orientation (which way its surface faces): IAU WGCCRE 2009 rotation model, B. A. Archinal
 *    et al., Celest. Mech. Dyn. Astron. 109, 101–135 (2011).
 *  - Earth's rotation: mean sidereal time (IAU 1982 expression), precession and nutation ignored (~0.4°).
 *
 * Frames: J2000 equatorial (ICRF-aligned), x to the March equinox, z to the celestial north pole.
 * Distances in AU unless noted.
 */

export type Vec3 = [number, number, number]

const RAD = Math.PI / 180
const AU_KM = 149597870.7
const OBLIQUITY = 23.43928 * RAD // J2000
const EARTH_MOON_MASS_RATIO = 81.30056
export const MOON_RADIUS_KM = 1737.4

const sin = (d: number) => Math.sin(d * RAD)
const cos = (d: number) => Math.cos(d * RAD)
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Julian date from a JavaScript time (ms since 1970 UTC). */
export const julianDate = (ms: number) => ms / 86400000 + 2440587.5
const daysSinceJ2000 = (jd: number) => jd - 2451545.0

/** Ecliptic J2000 → equatorial J2000. */
function eclipticToEquatorial([x, y, z]: Vec3): Vec3 {
  const c = Math.cos(OBLIQUITY),
    s = Math.sin(OBLIQUITY)
  return [x, c * y - s * z, s * y + c * z]
}

// ── Planets (Standish, Table 1: a, e, I, L, long. perihelion, long. node; and rates per century) ──
type Elements = [number, number, number, number, number, number]
export const PLANET_ELEMENTS: Record<string, { el: Elements; rate: Elements }> = {
  mercury: {
    el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  },
  venus: {
    el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    rate: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  },
  emb: {
    el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
    rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  },
  mars: {
    el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  },
  jupiter: {
    el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  },
  saturn: {
    el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  },
  uranus: {
    el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  },
  neptune: {
    el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
  },
}

/** Heliocentric position (equatorial J2000, AU) of a body from its Keplerian elements. */
export function heliocentric(body: keyof typeof PLANET_ELEMENTS, jd: number): Vec3 {
  const T = daysSinceJ2000(jd) / 36525
  const { el, rate } = PLANET_ELEMENTS[body]
  const [a, e, I, L, peri, node] = el.map((v, i) => v + rate[i] * T)
  const w = peri - node
  let M = ((((L - peri) % 360) + 540) % 360) - 180 // mean anomaly, −180…180°
  M *= RAD
  // Kepler's equation, Newton's method.
  let E = M + e * Math.sin(M)
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E))
  const xp = a * (Math.cos(E) - e),
    yp = a * Math.sqrt(1 - e * e) * Math.sin(E)
  const cw = cos(w),
    sw = sin(w),
    cO = cos(node),
    sO = sin(node),
    cI = cos(I),
    sI = sin(I)
  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp
  const z = sw * sI * xp + cw * sI * yp
  return eclipticToEquatorial([x, y, z])
}

// ── The Moon around Earth (Meeus ch. 47, largest terms) ──
/** Geocentric position of the Moon (equatorial J2000, km). */
export function moonGeocentric(jd: number): Vec3 {
  const T = daysSinceJ2000(jd) / 36525
  const Lp = 218.3164477 + 481267.88123421 * T
  const D = 297.8501921 + 445267.1114034 * T
  const M = 357.5291092 + 35999.0502909 * T
  const Mp = 134.9633964 + 477198.8675055 * T
  const F = 93.272095 + 483202.0175233 * T
  const lon =
    Lp +
    6.289 * sin(Mp) +
    1.274 * sin(2 * D - Mp) +
    0.658 * sin(2 * D) +
    0.214 * sin(2 * Mp) -
    0.186 * sin(M) -
    0.114 * sin(2 * F) +
    0.059 * sin(2 * D - 2 * Mp) +
    0.057 * sin(2 * D - M - Mp) +
    0.053 * sin(2 * D + Mp) +
    0.046 * sin(2 * D - M) -
    0.041 * sin(M - Mp) -
    0.035 * sin(D) -
    0.03 * sin(M + Mp)
  const lat =
    5.128 * sin(F) +
    0.281 * sin(Mp + F) +
    0.278 * sin(Mp - F) +
    0.173 * sin(2 * D - F) +
    0.055 * sin(2 * D - Mp + F) +
    0.046 * sin(2 * D - Mp - F) +
    0.033 * sin(2 * D + F) +
    0.017 * sin(2 * Mp + F)
  const dist =
    385000.56 -
    20905.36 * cos(Mp) -
    3699.11 * cos(2 * D - Mp) -
    2955.97 * cos(2 * D) -
    569.93 * cos(2 * Mp) +
    48.89 * cos(M) -
    3.15 * cos(2 * F) +
    246.16 * cos(2 * D - 2 * Mp) -
    152.14 * cos(2 * D - M - Mp) -
    170.73 * cos(2 * D + Mp) -
    204.59 * cos(2 * D - M) -
    129.62 * cos(M - Mp) +
    108.74 * cos(D) +
    104.76 * cos(M + Mp)
  // Meeus's longitude is referred to the equinox of date: precess back to J2000 (50.29″/yr).
  const l = lon - 1.396971 * T
  return eclipticToEquatorial([dist * cos(lat) * cos(l), dist * cos(lat) * sin(l), dist * sin(lat)])
}

// ── The Moon's orientation (IAU 2009) ──
/** Rotation from J2000 equatorial to the Moon's body-fixed frame (mean Earth / polar axis), row-major. */
export function moonFrame(jd: number): number[] {
  const d = daysSinceJ2000(jd),
    T = d / 36525
  const E = [
    0,
    125.045 - 0.0529921 * d,
    250.089 - 0.1059842 * d,
    260.008 + 13.0120009 * d,
    176.625 + 13.3407154 * d,
    357.529 + 0.9856003 * d,
    311.589 + 26.4057084 * d,
    134.963 + 13.064993 * d,
    276.617 + 0.3287146 * d,
    34.226 + 1.7484877 * d,
    15.134 - 0.1589763 * d,
    119.743 + 0.0036096 * d,
    239.961 + 0.1643573 * d,
    25.053 + 12.9590088 * d,
  ]
  const ra =
    269.9949 +
    0.0031 * T -
    3.8787 * sin(E[1]) -
    0.1204 * sin(E[2]) +
    0.07 * sin(E[3]) -
    0.0172 * sin(E[4]) +
    0.0072 * sin(E[6]) -
    0.0052 * sin(E[10]) +
    0.0043 * sin(E[13])
  const dec =
    66.5392 +
    0.013 * T +
    1.5419 * cos(E[1]) +
    0.0239 * cos(E[2]) -
    0.0278 * cos(E[3]) +
    0.0068 * cos(E[4]) -
    0.0029 * cos(E[6]) +
    0.0009 * cos(E[7]) +
    0.0008 * cos(E[10]) -
    0.0009 * cos(E[13])
  const W =
    38.3213 +
    13.17635815 * d -
    1.4e-12 * d * d +
    3.561 * sin(E[1]) +
    0.1208 * sin(E[2]) -
    0.0642 * sin(E[3]) +
    0.0158 * sin(E[4]) +
    0.0252 * sin(E[5]) -
    0.0066 * sin(E[6]) -
    0.0047 * sin(E[7]) -
    0.0046 * sin(E[8]) +
    0.0028 * sin(E[9]) +
    0.0052 * sin(E[10]) +
    0.004 * sin(E[11]) +
    0.0019 * sin(E[12]) -
    0.0044 * sin(E[13])
  // R = Rz(W) · Rx(90° − δ0) · Rz(90° + α0)  (frame rotations)
  const rz = (t: number) => [cos(t), sin(t), 0, -sin(t), cos(t), 0, 0, 0, 1]
  const rx = (t: number) => [1, 0, 0, 0, cos(t), sin(t), 0, -sin(t), cos(t)]
  return mul(rz(W), mul(rx(90 - dec), rz(90 + ra)))
}
function mul(a: number[], b: number[]) {
  const r = new Array(9).fill(0)
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j]
  return r
}
const apply = (m: number[], v: Vec3): Vec3 => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
]

// ── The site ──
export interface Site {
  lat: number // selenographic latitude (°, north +)
  lon: number // selenographic longitude (°, east +)
}

/**
 * The local frame at the site, as the scene uses it: x east, y up, z south (−z north). Returns a function
 * taking a J2000 equatorial vector to that frame.
 */
export function localFrame(site: Site, jd: number) {
  const R = moonFrame(jd)
  const { lat, lon } = site
  const up: Vec3 = [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)]
  const east: Vec3 = [-sin(lon), cos(lon), 0]
  const north: Vec3 = [-sin(lat) * cos(lon), -sin(lat) * sin(lon), cos(lat)]
  return {
    up,
    /** J2000 equatorial → local (x east, y up, z south). */
    toLocal: (v: Vec3): Vec3 => {
      const b = apply(R, v)
      return [dot(east, b), dot(up, b), -dot(north, b)]
    },
    /** Body-fixed vector → J2000 equatorial (the transpose). */
    bodyToEquatorial: (b: Vec3): Vec3 => [
      R[0] * b[0] + R[3] * b[1] + R[6] * b[2],
      R[1] * b[0] + R[4] * b[1] + R[7] * b[2],
      R[2] * b[0] + R[5] * b[1] + R[8] * b[2],
    ],
  }
}

// ── Everything at once ──
export interface PlanetView {
  name: string
  dir: Vec3 // local frame, unit
  distance: number // AU from the Moon
  magnitude: number // apparent visual magnitude
}
export interface SkyState {
  jd: number
  sun: Vec3 // local frame, unit
  sunDistanceAu: number
  earth: Vec3 // local frame, unit (from the site: includes the parallax of standing 1737 km off-centre)
  earthDistanceKm: number
  /** Earth's orientation in the local frame: its north pole and the Greenwich meridian on the equator. */
  earthPole: Vec3
  earthGreenwich: Vec3
  /** Fraction of Earth's disc that is sunlit, seen from the site. */
  earthLit: number
  planets: PlanetView[]
  toLocal: (v: Vec3) => Vec3
}

// Apparent magnitude from distances and phase angle: the Astronomical Almanac's classic expressions
// (Explanatory Supplement to the Astronomical Almanac, 1992), good to ~0.1–0.3 mag.
const MAG: Record<string, (r: number, d: number, phase: number) => number> = {
  mercury: (r, d, a) => -0.6 + 5 * Math.log10(r * d) + 0.0498 * a - 0.000488 * a * a + 3.02e-6 * a * a * a,
  venus: (r, d, a) => -4.47 + 5 * Math.log10(r * d) + 0.0103 * a + 0.000057 * a * a + 1.3e-7 * a * a * a,
  mars: (r, d, a) => -1.52 + 5 * Math.log10(r * d) + 0.016 * a,
  jupiter: (r, d, a) => -9.4 + 5 * Math.log10(r * d) + 0.005 * a,
  saturn: (r, d, a) => -8.88 + 5 * Math.log10(r * d) + 0.044 * a, // (ring tilt ignored: ±0.5 mag)
  uranus: (r, d) => -7.19 + 5 * Math.log10(r * d),
  neptune: (r, d) => -6.87 + 5 * Math.log10(r * d),
}

/** Greenwich mean sidereal time (°) at a Julian date (UT). */
export const gmst = (jd: number) => (((280.46061837 + 360.98564736629 * daysSinceJ2000(jd)) % 360) + 360) % 360

export function skyAt(site: Site, jd: number): SkyState {
  const emb = heliocentric('emb', jd)
  const moonGeoKm = moonGeocentric(jd)
  const moonGeo = scale(moonGeoKm, 1 / AU_KM)
  const earth = sub(emb, scale(moonGeo, 1 / (1 + EARTH_MOON_MASS_RATIO)))
  const moon = add(earth, moonGeo)
  const frame = localFrame(site, jd)
  // The site, 1737 km from the Moon's centre (body-fixed up → equatorial).
  const siteKm = scale(frame.bodyToEquatorial(frame.up), MOON_RADIUS_KM)
  const earthFromSiteKm = sub(scale(moonGeoKm, -1), siteKm)
  const sunFromMoon = scale(moon, -1)
  const sunLocal = norm(frame.toLocal(sunFromMoon))
  const earthLocal = norm(frame.toLocal(earthFromSiteKm))
  // Earth's phase seen from the Moon: the angle Sun–Earth–Moon.
  const toSun = norm(scale(earth, -1)),
    toMoon = norm(moonGeo)
  const phase = Math.acos(Math.max(-1, Math.min(1, dot(toSun, toMoon))))
  const earthLit = (1 + Math.cos(phase)) / 2
  const g = gmst(jd)
  const planets: PlanetView[] = []
  for (const name of ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const) {
    const p = heliocentric(name, jd)
    const rel = sub(p, moon)
    const r = Math.hypot(...p),
      d = Math.hypot(...rel)
    const a = Math.acos(Math.max(-1, Math.min(1, dot(norm(scale(p, -1)), norm(scale(rel, -1)))))) / RAD // phase angle
    planets.push({ name, dir: norm(frame.toLocal(rel)), distance: d, magnitude: MAG[name](r, d, a) })
  }
  return {
    jd,
    sun: sunLocal,
    sunDistanceAu: Math.hypot(...moon),
    earth: earthLocal,
    earthDistanceKm: Math.hypot(...earthFromSiteKm),
    earthPole: norm(frame.toLocal([0, 0, 1])),
    earthGreenwich: norm(frame.toLocal([cos(g), sin(g), 0])),
    earthLit,
    planets,
    toLocal: frame.toLocal,
  }
}

/** Altitude (°) of a local-frame direction. */
export const altitude = (v: Vec3) => Math.asin(Math.max(-1, Math.min(1, v[1]))) / RAD
/** Azimuth (°, from north through east) of a local-frame direction (x east, z south). */
export const azimuth = (v: Vec3) => (((Math.atan2(v[0], -v[2]) / RAD) % 360) + 360) % 360
