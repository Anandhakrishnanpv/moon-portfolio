/**
 * Word logos ("word as image", expressive typography): in each key word one letter — never the first or the last,
 * so the word still reads — is a symbol of what the word means: ABOUT's O an astronaut, SKILLS' I a lightning bolt,
 * WORK's O a gear, PAUSED's U the pause bars, FUEL's U a drop, MAP's A a pin.
 *
 * The symbols live in the fonts themselves (scripts/wordfont/build.py reads this file and adds them to Bangers,
 * Bricolage Grotesque and Geist Mono, with contextual substitutions per word): so every word on the site gets its
 * symbol wherever it's written — titles, buttons, labels, the HUD, body text, the canvas labels in the world —
 * with no markup. Each symbol is drawn on a cap-height box (y 0 at the cap line, 24 at the baseline) as SVG path
 * data: strokes (outlined in the font at the font's weight) and fills.
 */
export interface Glyph {
  /** the box's width, in the same units as its 24 high */
  w: number
  stroke?: string[]
  fill?: string[]
}

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`
const f2 = (n: number) => n.toFixed(2)

function gear(cx: number, cy: number, r: number, teeth: number) {
  let d = ''
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2
    const w = 0.28
    const p = (ang: number, rr: number) => `${f2(cx + Math.cos(ang) * rr)} ${f2(cy + Math.sin(ang) * rr)}`
    d += `M${p(a - w, r)}L${p(a - w * 0.7, r + 3.2)}L${p(a + w * 0.7, r + 3.2)}L${p(a + w, r)}Z`
  }
  return d
}
function star(cx: number, cy: number, R: number, r: number) {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r : R
    d += `${i ? 'L' : 'M'}${f2(cx + Math.cos(a) * rr)} ${f2(cy + Math.sin(a) * rr)}`
  }
  return d + 'Z'
}
function rays(cx: number, cy: number, r0: number, r1: number, n: number) {
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    out.push(`M${f2(cx + Math.cos(a) * r0)} ${f2(cy + Math.sin(a) * r0)}L${f2(cx + Math.cos(a) * r1)} ${f2(cy + Math.sin(a) * r1)}`)
  }
  return out
}
function octagon(cx: number, cy: number, r: number) {
  let d = ''
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4
    d += `${i ? 'L' : 'M'}${f2(cx + Math.cos(a) * r)} ${f2(cy + Math.sin(a) * r)}`
  }
  return d + 'Z'
}

export const GLYPHS: Record<string, Glyph> = {
  person: { w: 22, stroke: [circle(11, 12, 10), 'M5 20.2Q11 13.6 17 20.2'], fill: [circle(11, 9.2, 3.4)] },
  bolt: { w: 14, fill: ['M9.5 0L1 13.6H6.4L4.2 24L13 9.4H7.4L10.6 0Z'] },
  gear: { w: 22, stroke: [circle(11, 12, 6.4)], fill: [gear(11, 12, 6.4, 8), circle(11, 12, 2.2)] },
  bulb: { w: 20, stroke: ['M6.5 16.5C3 14 2.6 9.6 4.4 6.4A6.6 6.6 0 0 1 15.6 6.4C17.4 9.6 17 14 13.5 16.5V18.6H6.5Z', 'M7 21.2H13', 'M8.4 23.6H11.6', 'M10 9V13'] },
  arrow: { w: 14, stroke: ['M7 24V2.5', 'M1.5 8.5L7 2.5L12.5 8.5'] },
  gradcap: { w: 24, stroke: ['M12 11V24', 'M21 6.8V13.6', 'M5.6 9.4V12.6Q12 15.6 18.4 12.6V9.4'], fill: ['M0 6.4L12 0.8L24 6.4L12 12Z', circle(21, 14.8, 1.6)] },
  medal: { w: 20, stroke: [circle(10, 8.6, 7), 'M6 14.4L4.4 23.4L7.6 21.6L9.6 23.8', 'M14 14.4L15.6 23.4L12.4 21.6L10.4 23.8'], fill: [star(10, 8.9, 4.4, 1.9)] },
  at: { w: 22, stroke: [circle(11, 12, 4.2), 'M15.2 8.4V13.4A2.6 2.6 0 0 0 20.4 13.4V12A9.4 9.4 0 1 0 16.4 19.8'] },
  target: { w: 22, stroke: [circle(11, 12, 10), circle(11, 12, 5.6)], fill: [circle(11, 12, 1.8)] },
  compass: { w: 22, stroke: [circle(11, 12, 10), 'M11 4.4L13.6 12L11 19.6L8.4 12Z'], fill: ['M11 4.4L13.6 12H8.4Z'] },
  crescent: { w: 20, fill: ['M14.6 3.2A10 10 0 1 0 14.6 20.8A7.8 7.8 0 1 1 14.6 3.2Z'] },
  pause: { w: 18, fill: ['M1.4 1H7V24H1.4Z', 'M11 1H16.6V24H11Z'] },
  ring: { w: 22, stroke: ['M11 2.6A9.4 9.4 0 1 1 1.6 12'] },
  dpad: { w: 22, stroke: [circle(11, 12, 10)], fill: ['M8.6 5H13.4V9.6H18V14.4H13.4V19H8.6V14.4H4V9.6H8.6Z'] },
  slider: { w: 14, stroke: ['M7 0.6V24'], fill: ['M1.2 9.4H12.8V15H1.2Z'] },
  check: { w: 22, stroke: [circle(11, 12, 10), 'M6 12.4L9.6 16L16.2 8.2'] },
  porthole: { w: 22, stroke: [circle(11, 12, 10), circle(11, 12, 6.2)], fill: [circle(11, 3.9, 1), circle(11, 20.1, 1), circle(2.9, 12, 1), circle(19.1, 12, 1)] },
  trophy: { w: 16, stroke: ['M8 13V22', 'M3 23.4H13', 'M2.4 3.4H0.8V6.2A3 3 0 0 0 3.4 9', 'M13.6 3.4H15.2V6.2A3 3 0 0 1 12.6 9'], fill: ['M2.4 1H13.6V6.6A5.6 5.6 0 0 1 2.4 6.6Z'] },
  // ── the wider vocabulary ──
  antenna: { w: 14, stroke: ['M7 24V9', 'M2.6 2.6Q0.4 7 2.6 11.4', 'M11.4 2.6Q13.6 7 11.4 11.4'], fill: [circle(7, 7, 2.4)] },
  wheel: { w: 22, stroke: [circle(11, 12, 10), circle(11, 12, 3.4), 'M11 2V8.6', 'M11 15.4V22', 'M1 12H7.6', 'M14.4 12H21'] },
  pin: { w: 18, stroke: ['M9 23.5C9 23.5 1.5 14.6 1.5 9A7.5 7.5 0 0 1 16.5 9C16.5 14.6 9 23.5 9 23.5Z', circle(9, 9, 2.8)] },
  lens: { w: 22, stroke: [circle(11, 12, 10)], fill: [circle(11, 12, 5)] },
  speaker: { w: 22, fill: ['M1 8.5H5.5L11 3.5V20.5L5.5 15.5H1Z'], stroke: ['M14.5 8.4A5 5 0 0 1 14.5 15.6', 'M17.4 5.4A9 9 0 0 1 17.4 18.6'] },
  drop: { w: 16, fill: ['M8 1C8 1 1 10.4 1 15.6A7 7 0 0 0 15 15.6C15 10.4 8 1 8 1Z'] },
  flame: { w: 16, fill: ['M8 0.5C9 5 14.8 8.4 14.8 15.6A6.8 6.8 0 0 1 1.2 15.6C1.2 11.6 3.6 9.6 4.6 6.6C5.8 9.4 7 9.6 7.4 8.6C8.2 6.4 7.4 3.4 8 0.5Z'] },
  star: { w: 22, fill: [star(11, 12.8, 11, 4.6)] },
  badge: { w: 22, stroke: [circle(11, 12, 10)], fill: [star(11, 12.4, 6, 2.6)] },
  ramp: { w: 24, fill: ['M0 24L24 24L24 13Z', 'M18.6 0.4L23 5.4L16.6 7.4Z'], stroke: ['M2 15Q6 3 18.4 4.2'] },
  stop: { w: 22, stroke: [octagon(11, 12, 10.6), 'M6 12H16'] },
  steer: { w: 22, stroke: [circle(11, 12, 10), circle(11, 12, 2.6), 'M1.6 10.4Q11 7 20.4 10.4', 'M11 14.6V22'] },
  flag: { w: 16, stroke: ['M2.5 24V1.5'], fill: ['M2.5 2H15L11.6 6.6L15 11.2H2.5Z'] },
  briefcase: { w: 22, stroke: ['M1 7.5H21V22H1Z', 'M7.5 7.5V3.5H14.5V7.5', 'M1 13.5H21'] },
  code: { w: 24, stroke: ['M7 6L1.5 12L7 18', 'M17 6L22.5 12L17 18', 'M13.6 3.5L10.4 20.5'] },
  close: { w: 22, stroke: [circle(11, 12, 10), 'M7 8L15 16', 'M15 8L7 16'] },
  mail: { w: 24, stroke: ['M1 5H23V20H1Z', 'M1 5.6L12 13.4L23 5.6'] },
  phone: { w: 22, fill: ['M4.6 1.4L8.4 1L10 6.6L7.4 8.4C8.4 11.2 10.8 13.6 13.6 14.6L15.4 12L21 13.6L20.6 17.4C20.4 19.4 18.6 20.8 16.6 20.4C8.4 19 3 13.6 1.6 5.4C1.2 3.4 2.6 1.6 4.6 1.4Z'] },
  cloud: { w: 26, fill: ['M6.5 20.5A5.5 5.5 0 0 1 5.6 9.6A7.4 7.4 0 0 1 19.6 8A6.2 6.2 0 0 1 19.8 20.5Z'] },
  lock: { w: 18, stroke: ['M4.6 10.4V6.8A4.4 4.4 0 0 1 13.4 6.8V10.4'], fill: ['M1.4 10.4H16.6V23.4H1.4Z'] },
  wrench: { w: 22, stroke: ['M3 21L12.4 11.6'], fill: ['M14.6 1.4A6 6 0 0 0 11 11.4L13.6 14A6 6 0 0 0 21.6 8.4L18 10L15.4 9.2L14.6 6.6Z'] },
  sun: { w: 22, fill: [circle(11, 12, 4.6)], stroke: rays(11, 12, 7.4, 10.4, 8) },
  globe: { w: 22, stroke: [circle(11, 12, 10), 'M1 12H21', 'M11 2C5.6 7.4 5.6 16.6 11 22C16.4 16.6 16.4 7.4 11 2Z'] },
  planet: { w: 26, fill: [circle(13, 12, 6.6)], stroke: ['M2 15.2C0.6 12.6 25.4 6.2 24 8.8C22.6 11.4 3.4 17.8 2 15.2Z'] },
  eye: { w: 24, stroke: ['M1 12C5 4.6 19 4.6 23 12C19 19.4 5 19.4 1 12Z'], fill: [circle(12, 12, 3.6)] },
}

/** Which letter of which word (A–Z only, counted from 0: never the first or last), and its symbol. */
export const WORD_RULES: Record<string, [number, keyof typeof GLYPHS]> = {
  // the portfolio
  ABOUT: [2, 'person'],
  SKILL: [2, 'bolt'],
  SKILLS: [2, 'bolt'],
  WORK: [1, 'gear'],
  WORKSHOP: [1, 'gear'],
  WORKSHOPS: [1, 'gear'],
  PROJECT: [2, 'bulb'],
  PROJECTS: [2, 'bulb'],
  EXPERIENCE: [5, 'arrow'],
  EDUCATION: [6, 'gradcap'],
  CERTIFICATION: [11, 'medal'],
  CERTIFICATIONS: [11, 'medal'],
  CONTACT: [1, 'at'],
  PORTFOLIO: [1, 'briefcase'],
  DEVELOPER: [5, 'code'],
  SOFTWARE: [1, 'code'],
  PYTHON: [4, 'code'],
  CLOUD: [2, 'cloud'],
  SECURITY: [3, 'lock'],
  EMAIL: [2, 'mail'],
  MAIL: [1, 'mail'],
  PHONE: [2, 'phone'],
  // the mission
  MISSION: [5, 'target'],
  MISSIONS: [5, 'target'],
  OBJECTIVE: [6, 'flag'],
  GOAL: [1, 'target'],
  EXPLORE: [4, 'compass'],
  MOON: [1, 'crescent'],
  EARTH: [1, 'globe'],
  ORBIT: [3, 'planet'],
  SIGNAL: [1, 'antenna'],
  SIGNALS: [1, 'antenna'],
  STATION: [4, 'antenna'],
  STATIONS: [4, 'antenna'],
  RADIO: [3, 'antenna'],
  NIGHT: [1, 'crescent'],
  DAY: [1, 'sun'],
  // driving and flying
  ROVER: [1, 'wheel'],
  AUTODRIVE: [3, 'steer'],
  TURBO: [1, 'bolt'],
  BRAKE: [2, 'stop'],
  MAP: [1, 'pin'],
  GARAGE: [1, 'wrench'],
  ROCKET: [1, 'porthole'],
  ABOARD: [2, 'porthole'],
  DOCKED: [1, 'porthole'],
  FUEL: [1, 'drop'],
  ENGINE: [3, 'flame'],
  BOOST: [1, 'flame'],
  THRUST: [3, 'flame'],
  LAUNCH: [2, 'flame'],
  ALTITUDE: [3, 'arrow'],
  CLIMB: [2, 'arrow'],
  LANDED: [1, 'flag'],
  LANDING: [1, 'flag'],
  // playing
  SCORE: [2, 'star'],
  POINTS: [1, 'star'],
  PATCH: [1, 'badge'],
  PATCHES: [1, 'badge'],
  STUNT: [2, 'ramp'],
  STUNTS: [2, 'ramp'],
  ACHIEVEMENT: [3, 'trophy'],
  ACHIEVEMENTS: [3, 'trophy'],
  COMPLETE: [1, 'check'],
  DONE: [1, 'check'],
  TIP: [1, 'bulb'],
  TIPS: [1, 'bulb'],
  PROGRESS: [2, 'ring'],
  LOADING: [1, 'ring'],
  // the interface
  PAUSED: [2, 'pause'],
  CONTROL: [1, 'dpad'],
  CONTROLS: [1, 'dpad'],
  SETTINGS: [4, 'slider'],
  SOUND: [1, 'speaker'],
  VOLUME: [1, 'speaker'],
  PHOTO: [2, 'lens'],
  PICTURE: [1, 'lens'],
  ZOOM: [1, 'lens'],
  LOOK: [1, 'eye'],
  VIEW: [1, 'eye'],
  CLOSE: [2, 'close'],
}
