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
