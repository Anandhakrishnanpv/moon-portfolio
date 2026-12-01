/**
 * Word logos ("word as image", expressive typography): in each key word one letter — never the first or the last,
 * so the word still reads — is swapped for a symbol of what the word means: the O of ABOUT an astronaut, the I of
 * SKILLS a lightning bolt, the O of WORK a gear, the U of PAUSED the pause bars. Each symbol is drawn on a cap-height
 * box (y 0 at the cap line, 24 at the baseline), as SVG path data, so the same shapes draw in the page
 * (components/Wordmark.tsx) and on canvases (the station names in the world: stations/SignalBeam.tsx).
 */
export interface Glyph {
  /** the box's width, in the same units as its 24 high */
  w: number
  /** strokes (outlined, round caps) and fills */
  stroke?: string[]
  fill?: string[]
  /** a faint part (a progress ring's track) */
  faint?: string[]
}

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

function gear(cx: number, cy: number, r: number, teeth: number) {
  let d = ''
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2
    const w = 0.28
    const p = (ang: number, rr: number) => `${(cx + Math.cos(ang) * rr).toFixed(2)} ${(cy + Math.sin(ang) * rr).toFixed(2)}`
    d += `M${p(a - w, r)}L${p(a - w * 0.7, r + 3.2)}L${p(a + w * 0.7, r + 3.2)}L${p(a + w, r)}Z`
  }
  return d
}

export const GLYPHS: Record<string, Glyph> = {
  // ABOUT: an astronaut in the O's ring
  person: { w: 22, stroke: [circle(11, 12, 10), 'M5 20.2Q11 13.6 17 20.2'], fill: [circle(11, 9.2, 3.4)] },
  // SKILLS: a lightning bolt for the I
  bolt: { w: 14, fill: ['M9.5 0L1 13.6H6.4L4.2 24L13 9.4H7.4L10.6 0Z'] },
  // WORK: a gear
  gear: { w: 22, stroke: [circle(11, 12, 6.4)], fill: [gear(11, 12, 6.4, 8), circle(11, 12, 2.2)] },
  // PROJECTS: an idea, a light bulb
  bulb: { w: 20, stroke: ['M6.5 16.5C3 14 2.6 9.6 4.4 6.4A6.6 6.6 0 0 1 15.6 6.4C17.4 9.6 17 14 13.5 16.5V18.6H6.5Z', 'M7 21.2H13', 'M8.4 23.6H11.6', 'M10 9V13'] },
  // EXPERIENCE: an I that climbs, an arrow up
  arrow: { w: 14, stroke: ['M7 24V2.5', 'M1.5 8.5L7 2.5L12.5 8.5'] },
  // EDUCATION: the I in a mortarboard
  gradcap: { w: 24, stroke: ['M12 11V24', 'M21 6.8V13.6', 'M5.6 9.4V12.6Q12 15.6 18.4 12.6V9.4'], fill: ['M0 6.4L12 0.8L24 6.4L12 12Z', circle(21, 14.8, 1.6)] },
  // CERTIFICATIONS: a medal with its ribbons
  medal: { w: 20, stroke: [circle(10, 8.6, 7), 'M6 14.4L4.4 23.4L7.6 21.6L9.6 23.8', 'M14 14.4L15.6 23.4L12.4 21.6L10.4 23.8'], fill: ['M10 4.6L11.2 7.4L14.2 7.6L11.9 9.5L12.7 12.4L10 10.8L7.3 12.4L8.1 9.5L5.8 7.6L8.8 7.4Z'] },
  // CONTACT: @
  at: { w: 22, stroke: [circle(11, 12, 4.2), 'M15.2 8.4V13.4A2.6 2.6 0 0 0 20.4 13.4V12A9.4 9.4 0 1 0 16.4 19.8'] },
  // MISSION: a target
  target: { w: 22, stroke: [circle(11, 12, 10), circle(11, 12, 5.6)], fill: [circle(11, 12, 1.8)] },
  // EXPLORE: a compass
  compass: { w: 22, stroke: [circle(11, 12, 10), 'M11 4.4L13.6 12L11 19.6L8.4 12Z'], fill: ['M11 4.4L13.6 12H8.4Z'] },
  // MOON: a crescent
  crescent: { w: 20, fill: ['M14.6 3.2A10 10 0 1 0 14.6 20.8A7.8 7.8 0 1 1 14.6 3.2Z'] },
  // PAUSED: the pause bars for the U
  pause: { w: 18, fill: ['M1.4 1H7V24H1.4Z', 'M11 1H16.6V24H11Z'] },
  // PROGRESS: a ring three-quarters full
  ring: { w: 22, faint: [circle(11, 12, 9.4)], stroke: ['M11 2.6A9.4 9.4 0 1 1 1.6 12'] },
  // CONTROLS: a D-pad in the O
  dpad: { w: 22, stroke: [circle(11, 12, 10)], fill: ['M8.6 5H13.4V9.6H18V14.4H13.4V19H8.6V14.4H4V9.6H8.6Z'] },
  // SETTINGS: the I as a slider
  slider: { w: 14, stroke: ['M7 0.6V24'], fill: ['M1.2 9.4H12.8V15H1.2Z'] },
  // COMPLETE: a tick in the O
  check: { w: 22, stroke: [circle(11, 12, 10), 'M6 12.4L9.6 16L16.2 8.2'] },
  // ABOARD, ROCKET: a porthole
  porthole: { w: 22, stroke: [circle(11, 12, 10), circle(11, 12, 6.2)], fill: [circle(11, 3.9, 1), circle(11, 20.1, 1), circle(2.9, 12, 1), circle(19.1, 12, 1)] },
  // ACHIEVEMENTS: a trophy for the I
  trophy: { w: 16, stroke: ['M8 13V22', 'M3 23.4H13', 'M2.4 3.4H0.8V6.2A3 3 0 0 0 3.4 9', 'M13.6 3.4H15.2V6.2A3 3 0 0 1 12.6 9'], fill: ['M2.4 1H13.6V6.6A5.6 5.6 0 0 1 2.4 6.6Z'] },
}

/** Which letter of which word, and its symbol. The index counts the word's letters (A–Z only), from 0. */
export const WORD_RULES: Record<string, [number, keyof typeof GLYPHS]> = {
  ABOUT: [2, 'person'],
  SKILLS: [2, 'bolt'],
  WORK: [1, 'gear'],
  PROJECTS: [2, 'bulb'],
  EXPERIENCE: [5, 'arrow'],
  EDUCATION: [6, 'gradcap'],
  CERTIFICATIONS: [11, 'medal'],
  CONTACT: [1, 'at'],
  MISSION: [5, 'target'],
  EXPLORE: [4, 'compass'],
  MOON: [1, 'crescent'],
  PAUSED: [2, 'pause'],
  PROGRESS: [2, 'ring'],
  CONTROLS: [1, 'dpad'],
  SETTINGS: [4, 'slider'],
  COMPLETE: [1, 'check'],
  ABOARD: [2, 'porthole'],
  ROCKET: [1, 'porthole'],
  ACHIEVEMENTS: [3, 'trophy'],
}

/** Splits a phrase for drawing: the text before the swapped letter, the symbol, the text after (null: no rule). */
export function splitWord(text: string, all = false): (string | { glyph: string; letter: string })[] {
  const out: (string | { glyph: string; letter: string })[] = []
  let used = false
  let buf = ''
  const re = /[A-Za-z]+|[^A-Za-z]+/g
  for (const m of text.match(re) ?? []) {
    const rule = /[A-Za-z]/.test(m[0]) ? WORD_RULES[m.toUpperCase()] : undefined
    if (rule && (all || !used) && rule[0] < m.length - 1 && rule[0] > 0) {
      used = true
      buf += m.slice(0, rule[0])
      out.push(buf)
      buf = ''
      out.push({ glyph: rule[1], letter: m[rule[0]] })
      buf += m.slice(rule[0] + 1)
    } else buf += m
  }
  if (buf) out.push(buf)
  return out
}
