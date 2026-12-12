/**
 * The station puzzles' rules (components/puzzles), kept apart from their UI so they can be tested.
 */

/** A small seeded random (mulberry32), so a station's puzzle is the same each time it's opened. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── Power Relay: breakers. Throwing one flips it and its neighbours; all on to pass.
/** Throw breaker i: it and the ones beside it flip. */
export function throwBreaker(on: boolean[], i: number): boolean[] {
  return on.map((v, k) => (Math.abs(k - i) <= 1 ? !v : v))
}
/** A start that can be solved: from all on, a few throws backwards. */
export function breakerStart(n: number, seed: number): boolean[] {
  const r = rng(seed)
  let s = Array.from({ length: n }, () => true)
  for (let k = 0; k < 4 || s.every(Boolean); k++) s = throwBreaker(s, Math.floor(r() * n))
  return s
}

// ── Solar Array: panels turn in 45° steps; some are geared, so turning one turns its partner too.
export const PANEL_STEPS = 8
/** Turn panel i one step: and the panels geared to it. */
export function turnPanel(a: number[], i: number, gears: number[][]): number[] {
  const out = [...a]
  for (const k of [i, ...(gears[i] ?? [])]) out[k] = (out[k] + 1) % PANEL_STEPS
  return out
}
export function panelStart(n: number, gears: number[][], seed: number): number[] {
  const r = rng(seed)
  let a = Array.from({ length: n }, () => 0)
  for (let k = 0; k < 9 || a.every((v) => v === 0); k++) {
    // (backwards: turning one 7 times is the same as turning it back once)
    const i = Math.floor(r() * n)
    for (let j = 0; j < PANEL_STEPS - 1; j++) a = turnPanel(a, i, gears)
  }
  return a
}

// ── Relay Tower: pipes on a grid. Each tile's openings as bits: 1 up, 2 right, 4 down, 8 left.
export const UP = 1,
  RIGHT = 2,
  DOWN = 4,
  LEFT = 8
/** A tile turned a quarter clockwise. */
export const rot = (t: number) => ((t << 1) | (t >> 3)) & 15
/**
 * The tiles the signal reaches from the source (its left edge at row `inRow`), and whether it gets out of
 * the right edge at row `outRow`.
 */
export function flow(grid: number[][], inRow: number, outRow: number): { lit: boolean[][]; through: boolean } {
  const H = grid.length,
    W = grid[0].length
  const lit = grid.map((r) => r.map(() => false))
  if (!(grid[inRow][0] & LEFT)) return { lit, through: false }
  const st: [number, number][] = [[inRow, 0]]
  lit[inRow][0] = true
  const dirs: [number, number, number, number][] = [
    [UP, -1, 0, DOWN],
    [RIGHT, 0, 1, LEFT],
    [DOWN, 1, 0, UP],
    [LEFT, 0, -1, RIGHT],
  ]
  while (st.length) {
    const [y, x] = st.pop()!
    for (const [d, dy, dx, back] of dirs) {
      if (!(grid[y][x] & d)) continue
      const ny = y + dy,
        nx = x + dx
      if (ny < 0 || ny >= H || nx < 0 || nx >= W || lit[ny][nx] || !(grid[ny][nx] & back)) continue
      lit[ny][nx] = true
      st.push([ny, nx])
    }
  }
  return { lit, through: lit[outRow][W - 1] && !!(grid[outRow][W - 1] & RIGHT) }
}
/** A solved path from the left at `inRow` to the right at `outRow` (a random walk), the rest filled, then scrambled. */
export function routeGrid(H: number, W: number, inRow: number, outRow: number, seed: number): { grid: number[][]; solved: number[][] } {
  const r = rng(seed)
  const g = Array.from({ length: H }, () => Array.from({ length: W }, () => 0))
  // a monotone path: right across the columns, wandering up and down
  let y = inRow
  g[y][0] |= LEFT
  for (let x = 0; x < W; x++) {
    const target = x === W - 1 ? outRow : Math.floor(r() * H)
    while (y !== target) {
      const d = target > y ? 1 : -1
      g[y][x] |= d > 0 ? DOWN : UP
      y += d
      g[y][x] |= d > 0 ? UP : DOWN
    }
    if (x < W - 1) {
      g[y][x] |= RIGHT
      g[y][x + 1] |= LEFT
    } else g[y][x] |= RIGHT
  }
  // empty tiles: decoys (a straight or a corner)
  for (const row of g) for (let x = 0; x < W; x++) if (!row[x]) row[x] = r() < 0.5 ? UP | DOWN : UP | RIGHT
  const solved = g.map((row) => [...row])
  const grid = g.map((row) => row.map((t) => {
    let v = t
    for (let k = Math.floor(r() * 4); k > 0; k--) v = rot(v)
    return v
  }))
  if (flow(grid, inRow, outRow).through) grid[inRow][0] = rot(grid[inRow][0])
  return { grid, solved }
}

// ── Power Relay: the ring lock, a mechanical box. Three geared rings; turning one drags its neighbour.
export const RING_STEPS = 6
/** Turning ring i one step: the outer (0) drags the middle back a step; the middle drags the inner forward. */
export const RING_LINKS: [number, number][][] = [[[1, -1]], [[2, 1]], []]
export function turnRing(a: number[], i: number): number[] {
  const out = [...a]
  out[i] = (out[i] + 1) % RING_STEPS
  for (const [j, d] of RING_LINKS[i]) out[j] = (out[j] + d + RING_STEPS) % RING_STEPS
  return out
}
export const ringsSolved = (a: number[]) => a.every((v) => v === 0)

// ── Habitat Uplink: the circuit panels. Draw one line along the grid from the start to the exit, never crossing
// itself, through every node marked with a dot and never along a cut.
export type Node = [number, number]
export interface CircuitPanel {
  n: number // nodes a side
  start: Node
  exit: Node
  dots: Node[]
  /** Edges that are cut ("x,y-x,y", either order). */
  cuts: string[]
}
const nk = (p: Node) => `${p[0]},${p[1]}`
const ek = (a: Node, b: Node) => [nk(a), nk(b)].sort().join('-')
export const CIRCUITS: CircuitPanel[] = [
  { n: 4, start: [0, 3], exit: [3, 0], dots: [[3, 3], [0, 0]], cuts: [] },
  { n: 5, start: [0, 4], exit: [4, 0], dots: [[0, 0], [4, 4], [2, 2]], cuts: ['1,0-2,0', '2,4-3,4'] },
  { n: 5, start: [2, 4], exit: [2, 0], dots: [[0, 0], [4, 0], [0, 4], [4, 4], [2, 2]], cuts: ['1,2-2,2', '2,1-2,2'] },
]
/** Whether the line may go from a to b (next to it, not along a cut). */
export function canStep(panel: CircuitPanel, a: Node, b: Node) {
  if (b[0] < 0 || b[1] < 0 || b[0] >= panel.n || b[1] >= panel.n) return false
  if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return false
  return !panel.cuts.includes(ek(a, b))
}
/** The line after touching node p: back a step if it's the one before the end, on if it's free and next to the end. */
export function extendPath(panel: CircuitPanel, path: Node[], p: Node): Node[] {
  if (!path.length) return nk(p) === nk(panel.start) ? [p] : path
  const prev = path[path.length - 2]
  if (prev && nk(prev) === nk(p)) return path.slice(0, -1)
  if (path.some((q) => nk(q) === nk(p))) return path
  return canStep(panel, path[path.length - 1], p) ? [...path, p] : path
}
export function circuitSolved(panel: CircuitPanel, path: Node[]) {
  if (!path.length || nk(path[path.length - 1]) !== nk(panel.exit)) return false
  const on = new Set(path.map(nk))
  return panel.dots.every((d) => on.has(nk(d)))
}
/** Is there any solution (for the tests): a search over every line from the start. */
export function circuitSolvable(panel: CircuitPanel) {
  const seen = new Set<string>()
  const path: Node[] = [panel.start]
  seen.add(nk(panel.start))
  const go = (): boolean => {
    if (circuitSolved(panel, path)) return true
    const [x, y] = path[path.length - 1]
    for (const q of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Node[]) {
      if (seen.has(nk(q)) || !canStep(panel, [x, y], q)) continue
      seen.add(nk(q))
      path.push(q)
      if (go()) return true
      path.pop()
      seen.delete(nk(q))
    }
    return false
  }
  return go()
}

// ── Signal Decoder: the codebook. The relay's script writes words in its own order (the verb last), so each
// transmission only says which words are in it: work out which glyph is which word.
export const WORDS = ['EARTH', 'CALLING', 'WE', 'HEAR', 'MOON'] as const
export type Word = (typeof WORDS)[number]
/** The answer: glyph index → word. */
export const GLYPH_KEY: Word[] = ['EARTH', 'CALLING', 'WE', 'HEAR', 'MOON']
export const TRANSMISSIONS: { glyphs: number[]; text: string }[] = [
  { glyphs: [0, 1], text: 'Earth calling' },
  { glyphs: [2, 0, 3], text: 'We hear Earth' },
  { glyphs: [2, 4, 3], text: 'We hear Moon' },
  { glyphs: [4, 3], text: 'Hear Moon' },
]
/** The incoming message, decoded as the codebook fills in. */
export const INCOMING = [2, 4, 1]
/** Whether a codebook agrees with every transmission (each one's glyphs give exactly its words). */
export function codebookFits(book: (Word | null)[]) {
  return TRANSMISSIONS.every((t) => {
    const words = t.text.toUpperCase().split(' ').sort().join(' ')
    const got = t.glyphs.map((g) => book[g] ?? '?').sort().join(' ')
    return words === got
  })
}

// ── Relay Tower: the beam. A laser enters on the left; mirrors turn (/ or \), a fixed half-mirror splits it;
// both receivers lit to pass.
export type BeamCell = '.' | '#' | '/' | '\\' | 'S' | 'R'
export const BEAM_EMIT = { y: 2 } // (enters from the left, travelling right)
export const BEAM_SOLUTION: BeamCell[][] = [
  ['.', '/', '.', '.', '\\', 'R'],
  ['.', '.', '#', '.', '.', '.'],
  ['.', 'S', '.', '.', '.', '/'],
  ['.', 'R', '.', '.', '/', '.'],
  ['.', '.', '.', '#', '.', '.'],
]
/** The mirrors the player turns (the rest are fixed). */
export const BEAM_TURN: [number, number][] = [
  [1, 0],
  [4, 0],
  [5, 2],
  [4, 3],
]
/** The start: every turnable mirror the wrong way. */
export function beamStart(): BeamCell[][] {
  return BEAM_SOLUTION.map((r, y) => r.map((c, x) => (BEAM_TURN.some(([a, b]) => a === x && b === y) ? (c === '/' ? '\\' : '/') : c)))
}
export const flipMirror = (g: BeamCell[][], x: number, y: number) => g.map((r, yy) => r.map((c, xx) => (xx === x && yy === y ? (c === '/' ? '\\' : c === '\\' ? '/' : c) : c)))
const DIRS: Record<string, [number, number]> = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] }
const SLASH: Record<string, string> = { r: 'u', u: 'r', l: 'd', d: 'l' }
const BACK: Record<string, string> = { r: 'd', d: 'r', l: 'u', u: 'l' }
/** The beam's path: its segments (cell to cell, in cell coordinates; the entry from x = −1) and the receivers it reaches. */
export function traceBeam(g: BeamCell[][]) {
  const H = g.length
  const W = g[0].length
  const segs: [number, number, number, number][] = []
  const hit = new Set<string>()
  const seen = new Set<string>()
  const q: [number, number, string][] = [[-1, BEAM_EMIT.y, 'r']]
  while (q.length) {
    const [x, y, d] = q.shift()!
    const [dx, dy] = DIRS[d]
    const nx = x + dx
    const ny = y + dy
    const key = `${nx},${ny},${d}`
    if (seen.has(key)) continue
    seen.add(key)
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) {
      segs.push([x, y, x + dx * 0.5, y + dy * 0.5])
      continue
    }
    segs.push([x, y, nx, ny])
    const c = g[ny][nx]
    if (c === '#') continue
    if (c === 'R') {
      hit.add(`${nx},${ny}`)
      continue
    }
    if (c === '/') q.push([nx, ny, SLASH[d]])
    else if (c === '\\') q.push([nx, ny, BACK[d]])
    else if (c === 'S') q.push([nx, ny, d], [nx, ny, SLASH[d]])
    else q.push([nx, ny, d])
  }
  const receivers = g.flatMap((r, y) => r.flatMap((c, x) => (c === 'R' ? [`${x},${y}`] : [])))
  return { segs, hit, done: receivers.every((k) => hit.has(k)) }
}
