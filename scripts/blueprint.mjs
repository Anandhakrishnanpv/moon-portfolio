/**
 * THE HOLLOW MOON: the blueprint set of the nest.
 *
 *   npx vite-node scripts/blueprint.mjs
 *
 * Writes docs/hollow-moon/blueprint.html: one self-contained page of inline SVG sheets. Nothing is placed by hand:
 * the outlines are traced from the rock the game carves (inner/nest.ts `rock`), the tunnels, gates, lights and what
 * stands in the nest come from the same code the game builds from, and the plan (inner/plan.ts) names the rooms.
 * It also checks the nest and lists what it finds on the last sheet and the console.
 *
 * Two projections, both azimuthal-equidistant (true distance and bearing from the middle): the near side about the
 * Well (rho to 225 m), and the deep about the far pole. Far from its middle a map stretches across; the scale bar
 * holds along the radius.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import * as P from '../src/experience/inner/plan.ts'
import { CENTRE } from '../src/experience/world/planet.ts'
import { at, glows, nestEdges, nodes, primsNear, rock, SEAL_RHO } from '../src/experience/inner/nest.ts'
import { fieldSpots } from '../src/experience/inner/fieldSpots.ts'
import { paletteAt } from '../src/experience/inner/surface.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'docs/hollow-moon/blueprint.html')
const src = (f) => fs.readFileSync(path.join(ROOT, 'src/experience/inner', f), 'utf8')
const { R_IN, R_CEIL, R_SURF, R_HEART, RHO_MAX, CHAMBERS, GATES, THROAT } = P
const E = nestEdges()
const TODAY = new Date().toISOString().slice(0, 10)
const V3 = THREE.Vector3
const C = { bg: '#0b1524', panel: '#0e1b2e', grid: '#1a2d48', line: '#9fd8ff', white: '#e8f4ff', dim: '#6d8fb5', faint: '#3c5a80', red: '#ff5a5a', amber: '#ffb347', green: '#6fe39a', violet: '#c9b8ff', cave: '#1d3654' }
const FONT = `ui-monospace, 'Cascadia Mono', Consolas, Menlo, monospace`
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const f1 = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '')
const f0 = (n) => String(Math.round(n))
const rgb = (c) => `rgb(${c.map((x) => Math.round(255 * Math.min(1, Math.pow(Math.min(1, x), 0.45)))).join(',')})`
const distOf = (c) => P.DISTRICTS.find((d) => d.id === c.district)
const short = (n) => n.split(' — ')[0]
const nodeName = (n) => n.name ?? (n.chamber ? `Mouth of ${n.chamber.n}` : `Junction ${+n.id.slice(3) + 1}`)
const nodeById = (id) => nodes.find((n) => n.id === id)
const idOf = (id) => {
  const n = nodeById(id)
  return n.chamber ? String(n.chamber.n) : n.kind === 'hub' ? 'J' + (+id.slice(3) + 1) : { plaza: 'W', forest: 'CC', fallen: 'FG', observatory: 'LC', lake: 'BP', brood: 'BG', larder: 'LA', heart: 'LC20', testing: 'HT' }[id]
}
const GATE_COL = { 'command-seal': C.amber, military: C.red, 'rift-bridges': C.violet, undercroft: '#e08cff', 'last-descent': '#ff2a3c' }
const GATE_NO = Object.fromEntries(GATES.map((g, i) => [g.id, 'G' + (i + 1)]))

// ── Gates as the code has them: which chamber doors, which tunnels ──
const doorGates = { command: 'command-seal', alientech: 'military', weapons: 'military', shield: 'military', heart: 'last-descent' }
{
  // (checked against Gates.tsx, so this can't drift)
  const s = src('Gates.tsx')
  for (const [k, re] of [['command', /gate: 'command-seal'/], ['alientech', /key === 'alientech'/], ['weapons', /\['weapons', 'shield'\]/], ['heart', /open\.includes\('last-descent'\)/]]) if (!re.test(s)) throw new Error(`blueprint: Gates.tsx changed (${k}): update doorGates`)
}
const MACHINES = [...src('machines.ts').matchAll(/^ {2}(\w+): \{\s*\n\s*label: '([^']+)', verb: \['([^']+)'/gm)].map((m) => ({ key: m[1], label: m[2], verb: m[3] }))
const SENTINELS = [...(src('FieldTech.tsx').match(/const sentinels = \[([^\]]+)\]/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1])
const SPOTS = fieldSpots()
const STONES = [...(src('glyphs.ts').match(/export const STONES[^=]*= \[([\s\S]*?)\n\]/)?.[1] ?? '').matchAll(/['"]([^'"\n]+)['"]/g)].map((m) => m[1])

// ── Projections ──
const FAR = new V3(...P.POLE).negate()
function near(cx, cy, S) {
  const pr = (rho, th) => [cx + rho * S * Math.sin((th * Math.PI) / 180), cy - rho * S * Math.cos((th * Math.PI) / 180)]
  return Object.assign(pr, { inv: (x, y) => [Math.hypot(x - cx, y - cy) / S, (Math.atan2(x - cx, cy - y) * 180) / Math.PI], S, cx, cy })
}
function deep(cx, cy, S) {
  const pr = (rho, th) => [cx - (RHO_MAX - rho) * S * Math.sin((th * Math.PI) / 180), cy - (RHO_MAX - rho) * S * Math.cos((th * Math.PI) / 180)]
  return Object.assign(pr, { inv: (x, y) => [RHO_MAX - Math.hypot(x - cx, y - cy) / S, (Math.atan2(cx - x, cy - y) * 180) / Math.PI], S, cx, cy })
}
void FAR
// ── Tracing the rock ──
const airAt = (p, list) => rock(p, list) < 0
/** How high the nest's floor is (above R_IN) is followed: the cut is taken 1.3 m over the nearest way's floor. */
const allPts = E.flatMap((e) => e.pts)
const pGrid = new Map()
const gk = (p) => `${Math.round(p.x / 12)},${Math.round(p.y / 12)},${Math.round(p.z / 12)}`
for (const q of allPts) {
  const k = gk(q.p)
  if (!pGrid.has(k)) pGrid.set(k, [])
  pGrid.get(k).push(q)
}
const level = [...CHAMBERS.map((c) => [at(c.rho, c.theta), c.r + 12]), ...nodes.map((n) => [at(n.rho, n.th), n.r])]
function floorLift(p) {
  if (level.some(([o, r]) => o.distanceTo(p) < r)) return 0
  let best = null,
    bd = 110
  const [x, y, z] = gk(p).split(',').map(Number)
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++)
    for (const q of pGrid.get(`${x + a},${y + b},${z + c}`) ?? []) {
      const d = q.p.distanceToSquared(p)
      if (d < bd) {
        bd = d
        best = q
      }
    }
  return best ? best.lift : 0
}
/** The open rock over a map window, as an SVG path of merged runs (marching squares, linear). */
function trace(W, H, step, inside, project) {
  const nx = Math.ceil(W / step) + 1,
    ny = Math.ceil(H / step) + 1
  const f = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[j * nx + i] = i && j && i < nx - 1 && j < ny - 1 ? inside(i * step, j * step, project) : 1 // (closed at the edge)
  const segs = []
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = f[j * nx + i], b = f[j * nx + i + 1], c = f[(j + 1) * nx + i + 1], d = f[(j + 1) * nx + i]
      const k = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0)
      if (!k || k === 15) continue
      const x = i * step, y = j * step
      const T = () => [x + (step * a) / (a - b), y], R = () => [x + step, y + (step * b) / (b - c)], B = () => [x + (step * d) / (d - c), y + step], L = () => [x, y + (step * a) / (a - d)]
      const add = (p, q) => segs.push([p, q])
      if (k === 1 || k === 14) add(L(), T())
      else if (k === 2 || k === 13) add(T(), R())
      else if (k === 4 || k === 11) add(R(), B())
      else if (k === 8 || k === 7) add(B(), L())
      else if (k === 3 || k === 12) add(L(), R())
      else if (k === 6 || k === 9) add(T(), B())
      else if (k === 5) (add(L(), T()), add(R(), B()))
      else (add(T(), R()), add(B(), L()))
    }
  // chained into loops, so it can be filled
  const key = (p) => `${Math.round(p[0] * 50)},${Math.round(p[1] * 50)}`
  const map = new Map()
  segs.forEach((s, i) => { for (const e of s) { const k = key(e); if (!map.has(k)) map.set(k, []); map.get(k).push(i) } })
  const used = new Uint8Array(segs.length)
  let d = ''
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue
    used[i] = 1
    const loop = [segs[i][0], segs[i][1]]
    for (;;) {
      const end = key(loop[loop.length - 1])
      const n = (map.get(end) ?? []).find((s) => !used[s])
      if (n === undefined) break
      used[n] = 1
      loop.push(key(segs[n][0]) === end ? segs[n][1] : segs[n][0])
    }
    d += loop.map((p, j) => (j ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('') + (key(loop[0]) === key(loop[loop.length - 1]) ? 'Z' : '')
  }
  return d
}
const insideChart = (rhoOk) => (x, y, pr) => {
  const [rho, th] = pr.inv(x, y)
  if (!rhoOk(rho)) return 1
  const p0 = at(rho, th, 1.3)
  const l = floorLift(p0)
  const p = at(rho, th, l + 1.3)
  const list = primsNear(p, 1)
  return list.length ? rock(p, list) : 6
}

// ── Small drawing ──
const svgOpen = (W, H, extra = '') => `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}" ${extra}>`
const txt = (x, y, s, o = {}) => `<text x="${f1(x)}" y="${f1(y)}" font-size="${o.size ?? 11}" fill="${o.color ?? C.white}" text-anchor="${o.anchor ?? 'middle'}" ${o.bold ? 'font-weight="700"' : ''} paint-order="stroke" stroke="${C.bg}" stroke-width="3" stroke-linejoin="round">${esc(s)}</text>`
const taken = []
/** A label that keeps out of the others' way: tries places round (x, y). */
function label(x, y, s, o = {}) {
  const w = s.length * (o.size ?? 11) * 0.61,
    h = (o.size ?? 11) * 1.15
  for (const r of [o.r ?? 0, (o.r ?? 0) + 12, (o.r ?? 0) + 24, (o.r ?? 0) + 38, (o.r ?? 0) + 54])
    for (const a of [-90, 90, 0, 180, -45, 45, -135, 135]) {
      const cx = x + Math.cos((a * Math.PI) / 180) * (r + (Math.abs(Math.cos((a * Math.PI) / 180)) * w) / 2),
        cy = y + Math.sin((a * Math.PI) / 180) * (r + h / 2)
      const b = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]
      if (taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) continue
      taken.push(b)
      return (r > (o.r ?? 0) + 11 ? `<path d="M${f1(x)} ${f1(y)}L${f1(cx)} ${f1(cy)}" stroke="${o.color ?? C.dim}" stroke-width=".6"/>` : '') + txt(cx, cy + h * 0.32, s, o)
    }
  return txt(x, y, s, o)
}
const block = (x, y, r) => taken.push([x - r, y - r, x + r, y + r])
const disc = (x, y, r, s, col) => {
  block(x, y, r)
  return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="${C.bg}" stroke="${col}" stroke-width="1.6"/><text x="${f1(x)}" y="${f1(y + 4)}" font-size="${s.length > 2 ? 8.5 : 11}" font-weight="700" fill="${col}" text-anchor="middle">${esc(s)}</text>`
}
const bar = (x, y, S, m = 50) => `<path d="M${x} ${y}h${f1(m * S)}m0 -5v10m${f1(-m * S)} 0v-10" stroke="${C.line}" fill="none"/>${txt(x + (m * S) / 2, y - 8, `${m} m along the radius`, { size: 10, color: C.line })}`
const north = (x, y) => `<path d="M${x} ${y - 24}L${x + 8} ${y + 8}L${x} ${y}L${x - 8} ${y + 8}Z" fill="${C.line}"/>${txt(x, y - 30, 'θ 0', { size: 10, color: C.line })}`
const rowsHtml = (head, rows) => `<table class="key"><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`
const tb = (no, title, scale, source) => `<div class="tb"><div><span>PROJECT</span><b>THE HOLLOW MOON</b><i>Blueprint set of the nest</i></div><div class="g"><span>SHEET TITLE</span><b>${esc(title)}</b></div><div><span>SCALE</span><b>${esc(scale)}</b></div><div><span>SOURCE</span><b>${esc(source)}</b><i>generated ${TODAY}</i></div><div><span>SHEET</span><b class="no">${no}</b></div></div>`
const sheet = (id, body) => `<section class="sheet" id="sheet-${id}">${body}</section>`
const edgePath = (e, pr, ok = () => true) => {
  let d = '',
    pen = false
  for (const p of e.pts) {
    if (!ok(p.rho)) {
      pen = false
      continue
    }
    const [x, y] = pr(p.rho, p.th)
    d += (pen ? 'L' : 'M') + f1(x) + ' ' + f1(y)
    pen = true
  }
  return d
}
const heat = (t) => {
  const s = [[70, 120, 255], [80, 220, 220], [230, 240, 160], [255, 170, 70], [255, 80, 70]]
  const x = Math.min(0.999, Math.max(0, t)) * 4,
    i = Math.floor(x)
  return `rgb(${s[i].map((v, k) => Math.round(v + (s[Math.min(4, i + 1)][k] - v) * (x - i))).join(',')})`
}

// ── The two base maps, traced once ──
const W = 1010,
  H = 1010
const NEAR = near(W / 2, H / 2, 2.16),
  DEEP = deep(W / 2, H / 2, 4.0)
const okNear = (r) => r < 230,
  okDeep = (r) => r > 218
console.log('tracing the rock…')
const NEAR_D = trace(W, H, 3, insideChart(okNear), NEAR)
const DEEP_D = trace(W, H, 4, insideChart(okDeep), DEEP)
const base = (pr, d, ok) => {
  const rings = []
  for (let r = 50; r <= 345; r += 50) if (ok(r)) rings.push(r)
  const rr = (r) => (pr === NEAR ? r : RHO_MAX - r) * pr.S
  return `<rect width="${W}" height="${H}" fill="#101f35"/><path d="${d}" fill="${C.cave}" stroke="${C.line}" stroke-width="1" fill-rule="evenodd"/>` + rings.map((r) => `<circle cx="${pr.cx}" cy="${pr.cy}" r="${f1(rr(r))}" fill="none" stroke="${C.faint}" stroke-width=".5" stroke-dasharray="2 5"/>${txt(pr.cx + rr(r) * 0.707, pr.cy + rr(r) * 0.707, 'ρ' + r, { size: 8.5, color: C.faint })}`).join('')
}
function places(pr, ok, o = {}) {
  let s = ''
  taken.length = 0
  for (const c of CHAMBERS) {
    if (!ok(c.rho)) continue
    const [x, y] = pr(c.rho, c.theta)
    s += disc(x, y, 12, String(c.n), distOf(c).light)
  }
  for (const n of nodes) {
    if (n.kind === 'mouth' || n.kind === 'heart' || !ok(n.rho)) continue
    const [x, y] = pr(n.rho, n.th)
    s += disc(x, y, 11, idOf(n.id), n.kind === 'plaza' ? C.white : n.kind === 'hub' ? C.line : C.green)
  }
  if (o.names !== false) {
    for (const c of CHAMBERS) if (ok(c.rho)) { const [x, y] = pr(c.rho, c.theta); s += label(x, y, short(c.name).replace('Main ', '').replace(' Control Room', '').replace(' Centre', ''), { r: 14, size: 10, color: distOf(c).light }) }
    for (const n of nodes) if (n.name && n.kind !== 'heart' && ok(n.rho)) { const [x, y] = pr(n.rho, n.th); s += label(x, y, n.name, { r: 14, size: 10.5, color: C.green }) }
  }
  return s
}
const sealMark = (pr, e) => {
  const p = e.pts[e.seal]
  const [x, y] = pr(p.rho, p.th)
  block(x, y, 9)
  return `<rect x="${f1(x - 8)}" y="${f1(y - 8)}" width="16" height="16" transform="rotate(45 ${f1(x)} ${f1(y)})" fill="${C.bg}" stroke="${GATE_COL[e.gate]}" stroke-width="2"/><text x="${f1(x)}" y="${f1(y + 3.5)}" font-size="9" text-anchor="middle" fill="${GATE_COL[e.gate]}" font-weight="700">${GATE_NO[e.gate]}</text>`
}
const doorMarks = (pr, ok) => Object.entries(doorGates).map(([k, g]) => {
  const c = CHAMBERS.find((x) => x.key === k)
  if (!ok(c.rho)) return ''
  const [x, y] = pr(Math.max(0, c.rho - c.r - 2), c.theta)
  return `<rect x="${f1(x - 7)}" y="${f1(y - 7)}" width="14" height="14" transform="rotate(45 ${f1(x)} ${f1(y)})" fill="${C.bg}" stroke="${GATE_COL[g]}" stroke-width="2"/><text x="${f1(x)}" y="${f1(y + 3.5)}" font-size="8.5" text-anchor="middle" fill="${GATE_COL[g]}" font-weight="700">${GATE_NO[g]}</text>`
}).join('')
const gateKey = () => rowsHtml(['', 'Gate', 'Opens', 'What it takes'], GATES.map((g) => [`<b style="color:${GATE_COL[g.id]}">${GATE_NO[g.id]}</b>`, esc(g.name), g.id === 'rift-bridges' ? 'the four sealed deep tunnels' : g.id === 'undercroft' ? 'the hidden tunnel, Fallen Gallery to the Black Pool' : g.id === 'military' ? 'Weapons, Shield, Alien Technology' : esc(g.opens), esc(g.requires)]))

// ── Sheets ──
const total = E.reduce((a, e) => a + e.len, 0)
function sheetA() {
  const side = `<h3>CHAMBERS</h3>${rowsHtml(['', 'Chamber', 'r', 'h'], CHAMBERS.map((c) => [`<b style="color:${distOf(c).light}">${c.n}</b>`, esc(short(c.name)), f0(c.r) + ' m', f0(c.h) + ' m']))}<h3>JUNCTIONS AND CAVERNS</h3>${rowsHtml(['', 'Place', 'r', 'h'], nodes.filter((n) => n.kind !== 'mouth').map((n) => [idOf(n.id), esc(nodeName(n)), f1(n.r) + ' m', n.kind === 'plaza' ? 'to the crust' : f1(n.h) + ' m']))}<p class="muted">The pale ground is open: traced from the rock field 1.3 m above the floor. Everything else is solid.</p>`
  const svg = svgOpen(W, H) + base(NEAR, NEAR_D, okNear) + places(NEAR, okNear) + E.filter((e) => e.seal !== undefined).map((e) => sealMark(NEAR, e)).join('') + doorMarks(NEAR, okNear) + bar(30, H - 24, NEAR.S) + north(W - 40, 60) + '</svg>'
  return sheet('a', `<div class="two">${svg}<aside>${side}</aside></div>` + tb('A-01', 'THE NEST: NEAR SIDE', 'radial 1 px = ' + f1(1 / NEAR.S) + ' m', 'nest.ts (traced)'))
}
function sheetB() {
  const svg = svgOpen(W, H) + base(DEEP, DEEP_D, okDeep) + places(DEEP, okDeep) + E.filter((e) => e.seal !== undefined).map((e) => sealMark(DEEP, e)).join('') + doorMarks(DEEP, okDeep) + bar(30, H - 24, DEEP.S, 25) + '</svg>'
  const deepE = E.filter((e) => e.gate || nodeById(e.a).rho > SEAL_RHO)
  return sheet('b', `<div class="two">${svg}<aside><h3>THE DEEP</h3><p>Seen looking down on the far pole. θ 0 is up; bearings run anticlockwise here, because you are looking from the other side. Reached only past the seals at ρ ${SEAL_RHO}.</p>${rowsHtml(['Tunnel', 'Length', 'Shut by'], deepE.map((e) => [esc(`${idOf(e.a)} – ${idOf(e.b)}`), f0(e.len) + ' m', e.gate ? `<b style="color:${GATE_COL[e.gate]}">${GATE_NO[e.gate]}</b>` : '']))}<h3>GATES</h3>${gateKey()}</aside></div>` + tb('B-01', 'THE NEST: THE DEEP', 'radial 1 px = ' + f1(1 / DEEP.S) + ' m', 'nest.ts (traced)'))
}
function sheetC() {
  // a cut through the axis of the Well and the far pole, at two bearings
  const w = 1560,
    h = 880,
    cx = w / 2,
    cy = 452,
    S = 2.1
  const A = 12
  const toP = (x, y) => {
    const X = (x - cx) / S,
      Y = (cy - y) / S
    const r = Math.hypot(X, Y)
    const rho = Math.acos(Math.max(-1, Math.min(1, Y / (r || 1)))) * R_IN
    return { r, rho, th: X >= 0 ? A : A + 180 }
  }
  const d = trace(w, h, 2.5, (x, y) => {
    const q = toP(x, y)
    if (q.r > R_CEIL + 1 || q.r < R_IN - 12) return 6
    const p = new V3(...P.chartToDir(q.rho, q.th)).multiplyScalar(q.r).add(CENTRE)
    const l = primsNear(p, 1)
    return l.length ? rock(p, l) : 6
  })
  const ring = (r, col, dash, lab) => `<circle cx="${cx}" cy="${cy}" r="${f1(r * S)}" fill="none" stroke="${col}" stroke-width="1" stroke-dasharray="${dash}"/>${txt(cx + r * S * Math.cos(-0.5), cy + r * S * Math.sin(0.5) , lab, { size: 10, color: col, anchor: 'start' })}`
  let s = svgOpen(w, h) + `<circle cx="${cx}" cy="${cy}" r="${f1(R_SURF * S)}" fill="#101f35" stroke="${C.white}" stroke-width="1.4"/><path d="${d}" fill="${C.cave}" stroke="${C.line}" stroke-width="1" fill-rule="evenodd"/>`
  // the shaft through the crust, the Throat's road, the Heart's pit
  const hx = (r) => 25.5 * S
  s += `<path d="M${cx - hx()} ${cy - R_CEIL * S}V${f1(cy - (R_SURF - 3) * S)}M${cx + hx()} ${cy - R_CEIL * S}V${f1(cy - (R_SURF - 3) * S)}" stroke="${C.line}" stroke-dasharray="4 3" fill="none"/>`
  s += `<rect x="${f1(cx - THROAT.pillarR * S)}" y="${f1(cy - (R_SURF - 14) * S)}" width="${f1(THROAT.pillarR * 2 * S)}" height="${f1((R_SURF - 14 - R_IN) * S)}" fill="${C.panel}" stroke="${C.dim}"/>`
  let hel = ''
  for (let r = R_SURF - 14, a = 0; r > R_IN; r -= 0.25, a += 0.25 / THROAT.grade / THROAT.helixR) hel += (hel ? 'L' : 'M') + f1(cx + Math.sin(a) * THROAT.helixR * S) + ' ' + f1(cy - r * S)
  s += `<path d="${hel}" fill="none" stroke="${C.amber}" stroke-width="1.2" stroke-opacity=".8"/>`
  s += `<path d="M${cx - 20 * S} ${cy + R_IN * S}V${cy + R_HEART * S + 0}H${cx + 20 * S}V${cy + R_IN * S}" fill="#2a0d16" stroke="#ff2a3c" stroke-width="1.2"/>` + txt(cx, cy + (R_HEART + 22) * S, 'THE HEART', { size: 12, color: '#ff7a86', bold: true })
  s += ring(R_IN, C.green, '3 4', `r ${R_IN}: the nest's level`) + ring(R_CEIL, C.dim, '6 4', `r ${f0(R_CEIL)}: underside of the crust`)
  s += txt(cx, 22, 'SURFACE', { size: 12, color: C.white }) + txt(cx + 34 * S, cy - 138 * S, 'THE WELL', { size: 12, color: C.line, anchor: 'start' }) + txt(cx + 34 * S, cy - 172 * S, 'THE THROAT (spiral road)', { size: 11, color: C.amber, anchor: 'start' })
  s += txt(90, 40, `Cut at bearing ${A}° (right) and ${A + 180}° (left)`, { anchor: 'start', size: 12, color: C.line })
  s += txt(90, 60, 'Rooms are cut where this plane meets them.', { anchor: 'start', size: 10.5, color: C.dim })
  s += `<path d="M90 ${h - 40}h${50 * S}m0 -5v10m${-50 * S} 0v-10" stroke="${C.line}" fill="none"/>` + txt(90 + 25 * S, h - 48, '50 m', { size: 10, color: C.line }) + '</svg>'
  return sheet('c', s + tb('C-01', 'SECTION THROUGH THE MOON', '1 px = ' + f1(1 / S) + ' m, true', 'nest.ts (traced), plan.ts'))
}
function sheetD() {
  const cards = E.map((e) => {
    const w = 372,
      h = 120,
      x = (i) => 34 + (i / (e.pts.length - 1)) * (w - 46),
      y = (v) => 74 - v * 3.1
    const n = e.pts.length
    const fl = e.pts.map((p, i) => (i ? 'L' : 'M') + f1(x(i)) + ' ' + f1(y(p.lift))).join('')
    const roof = [...e.pts].reverse().map((p, i) => 'L' + f1(x(n - 1 - i)) + ' ' + f1(y(p.lift + p.h))).join('')
    const g = Math.max(...e.pts.map((p, i) => (i ? Math.abs(p.lift - e.pts[i - 1].lift) / 2.4 : 0)))
    const ws = e.pts.map((p) => p.w * 2)
    const s = svgOpen(w, h) + `<path d="${fl}${roof}Z" fill="${C.cave}" stroke="${C.line}" stroke-width=".9"/><path d="M34 ${y(0)}H${w - 12}" stroke="${C.green}" stroke-width=".6" stroke-dasharray="3 4"/>` + (e.seal !== undefined ? `<path d="M${f1(x(e.seal))} ${f1(y(e.pts[e.seal].lift))}V${f1(y(e.pts[e.seal].lift + e.pts[e.seal].h))}" stroke="${GATE_COL[e.gate]}" stroke-width="3"/>` : '') + txt(30, y(0) + 3, '0', { size: 9, color: C.green, anchor: 'end' }) + txt(34, 16, `${idOf(e.a)} – ${idOf(e.b)}`, { size: 12, bold: true, anchor: 'start' }) + txt(w - 12, 16, f0(e.len) + ' m', { size: 11, anchor: 'end', color: C.line }) + txt(34, h - 6, `wide ${f1(Math.min(...ws))}–${f1(Math.max(...ws))}   floor ${f1(Math.min(...e.pts.map((p) => p.lift)))} to ${f1(Math.max(...e.pts.map((p) => p.lift)))}   grade ${f0(g * 100)}%`, { size: 9.5, color: C.dim, anchor: 'start' }) + '</svg>'
    return `<div class="card" style="--c:${e.gate ? GATE_COL[e.gate] : C.faint}">${s}</div>`
  }).join('')
  return sheet('d', `<div class="cards">${cards}</div><p class="muted pad">Every tunnel unrolled along its own length (heights three times life against the others' lengths; all metres). The dashed line is the nest's level, r ${R_IN}. ${E.length} tunnels, ${f0(total)} m.</p>` + tb('D-01', 'TUNNEL SCHEDULE: LONG SECTIONS', 'not to scale along; heights 3.1 px/m', 'nest.ts routes'))
}
/** A room's own plan: the rock traced in its frame, 1.3 m over its floor. */
function roomPlan(o, x, z, up, half, lift = 1.3, w = 250) {
  const S = w / (2 * half)
  const d = trace(w, w, 2.5, (px, py) => {
    const p = o.clone().addScaledVector(x, (px - w / 2) / S).addScaledVector(z, (py - w / 2) / S)
    p.sub(CENTRE).normalize().multiplyScalar(R_IN + lift).add(CENTRE)
    const l = primsNear(p, 1)
    return l.length ? rock(p, l) : 6
  })
  void up
  return { d, S }
}
function roomSection(o, h, up, half, height, w = 250, hh = 190) {
  const S = w / (2 * half)
  const d = trace(w, hh, 2, (px, py) => {
    const p = o.clone().addScaledVector(h, (px - w / 2) / S).addScaledVector(up, (hh - 22 - py) / S)
    const l = primsNear(p, 1)
    return l.length ? rock(p, l) : 6
  })
  void height
  return { d, S }
}
function frameOf(rho, th) {
  const up = new V3(...P.chartToDir(rho, th))
  const z = new V3(...P.chartToDir(Math.max(0, rho - 1), th)).sub(up)
  z.addScaledVector(up, -z.dot(up)).normalize()
  return { up, z, x: new V3().crossVectors(up, z), o: up.clone().multiplyScalar(R_IN).add(CENTRE) }
}
function roomCard(rho, th, r, h, col, head, rows, text) {
  const f = frameOf(rho, th)
  const half = r + 12
  const a = roomPlan(f.o, f.x, f.z, f.up, half)
  const b = roomSection(f.o, f.z, f.up, half, h)
  return `<div class="card" style="--c:${col}"><div class="chead">${head}</div><div class="rp">${svgOpen(250, 250)}<rect width="250" height="250" fill="#101f35"/><path d="${a.d}" fill="${C.cave}" stroke="${C.line}" stroke-width="1" fill-rule="evenodd"/><path d="M12 238h${f1(10 * a.S)}" stroke="${C.line}" stroke-width="2"/>${txt(12 + 5 * a.S, 232, '10 m', { size: 9, color: C.line })}</svg>${svgOpen(250, 190)}<rect width="250" height="190" fill="#101f35"/><path d="${b.d}" fill="${C.cave}" stroke="${C.line}" stroke-width="1" fill-rule="evenodd"/></svg></div>${rowsHtml(['', ''], rows)}<p class="purpose">${esc(text)}</p></div>`
}
function sheetE() {
  const cards = CHAMBERS.filter((c) => c.key !== 'heart').map((c) => {
    const m = MACHINES.find((x) => x.key === c.key)
    const ways = E.filter((e) => e.a === c.key || e.b === c.key)
    return roomCard(c.rho, c.theta, c.r, c.h, distOf(c).light, `<b class="cno">${c.n}</b><span><b>${esc(short(c.name))}</b><i>${esc(distOf(c).name)}</i></span>`, [['At', `ρ ${f0(c.rho)}  θ ${f0(c.theta)}°`], ['Tunnels', ways.map((e) => esc(idOf(e.a === c.key ? e.b : e.a))).join(', ')], ['Machine', m ? `${esc(m.label)} (E: ${esc(m.verb)})` : ''], ['Door', doorGates[c.key] ? `<b style="color:${GATE_COL[doorGates[c.key]]}">${GATE_NO[doorGates[c.key]]}</b>` : 'open']], c.purpose)
  }).join('')
  return sheet('e', `<div class="cards c5">${cards}</div><p class="muted pad">Plans 1.3 m over the floor, door to the bottom; sections through the door, door to the right. Traced from the rock; equipment is not drawn. Chamber 20, the Heart, is a built pit: see C-01.</p>` + tb('E-01', 'CHAMBERS', 'each to its bar', 'nest.ts (traced), machines.ts'))
}
function sheetF() {
  const cards = nodes.filter((n) => n.kind === 'hub' || n.kind === 'cavern' || n.kind === 'heart').map((n) => {
    const ways = E.filter((e) => e.a === n.id || e.b === n.id)
    const near = (list) => list.filter((s) => at(s.rho, s.th).distanceTo(at(n.rho, n.th)) < n.r + 6)
    const has = [...near(SPOTS.rings).map((r) => `Transit Ring (${r.name})`), ...near(SPOTS.wells).map(() => 'Gravity Well'), ...near(SPOTS.stones).map((s) => `stone ${s.i + 1}`)]
    return roomCard(n.rho, n.th, n.r, n.h, n.kind === 'hub' ? C.line : C.green, `<b class="cno">${idOf(n.id)}</b><span><b>${esc(nodeName(n))}</b><i>${n.kind}</i></span>`, [['At', `ρ ${f0(n.rho)}  θ ${f0(n.th)}°`], ['Tunnels', ways.map((e) => esc(idOf(e.a === n.id ? e.b : e.a))).join(', ')], ['Holds', esc(has.join(', ') || 'nothing')]], '')
  }).join('')
  return sheet('f', `<div class="cards c5">${cards}</div>` + tb('F-01', 'JUNCTIONS AND CAVERNS', 'each to its bar', 'nest.ts (traced), fieldSpots.ts'))
}
// the way to play it: the shortest way, in the order the gates ask
const G = new Map()
for (const e of E) for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) { if (!G.has(a)) G.set(a, []); G.get(a).push({ to: b, e }) }
function way(a, b, open) {
  const d = new Map([[a, 0]]),
    from = new Map(),
    done = new Set()
  for (;;) {
    let i = null
    for (const [k, v] of d) if (!done.has(k) && (i === null || v < d.get(i))) i = k
    if (i === null) return null
    if (i === b) break
    done.add(i)
    for (const { to, e } of G.get(i) ?? []) {
      if (e.gate && !open.has(e.gate)) continue
      const v = d.get(i) + e.len
      if (v < (d.get(to) ?? 1e9)) {
        d.set(to, v)
        from.set(to, { i, e })
      }
    }
  }
  const out = []
  for (let k = b; k !== a; ) {
    const s = from.get(k)
    out.unshift(s.e)
    k = s.i
  }
  return { edges: out, len: d.get(b) }
}
const STEPS = [['plaza', 'dormitories', null], ['dormitories', 'surveillance', null], ['surveillance', 'ai', 'command-seal'], ['ai', 'command', 'military'], ['command', 'hangar', 'rift-bridges'], ['hangar', 'engine', null], ['engine', 'core', 'last-descent'], ['core', 'heart', null]]
const open = new Set()
const route = STEPS.map(([a, b, then]) => {
  const w = way(a, b, open)
  if (then) open.add(then)
  return { a, b, then, ...(w ?? { edges: [], len: NaN }) }
})
function sheetG() {
  const draw = (pr, ok, d) => {
    let s = svgOpen(W, H) + base(pr, d, ok)
    route.forEach((r, i) => { for (const e of r.edges) s += `<path d="${edgePath(e, pr, ok)}" fill="none" stroke="${heat(i / (route.length - 1))}" stroke-width="4" stroke-opacity=".85" stroke-linecap="round"/>` })
    s += places(pr, ok, { names: false }) + E.filter((e) => e.seal !== undefined).map((e) => sealMark(pr, e)).join('') + doorMarks(pr, ok)
    route.forEach((r, i) => { const n = nodeById(r.b); if (ok(n.rho)) { const [x, y] = pr(n.rho, n.th); s += label(x, y, `${i + 1}`, { r: 10, size: 15, bold: true, color: heat(i / (route.length - 1)) }) } })
    return s + '</svg>'
  }
  const rows = route.map((r, i) => [`<b style="color:${heat(i / (route.length - 1))}">${i + 1}</b>`, esc(`${idOf(r.a)} to ${idOf(r.b)}: ${nodeById(r.b).chamber ? short(nodeById(r.b).chamber.name) : nodeName(nodeById(r.b))}`), f0(r.len) + ' m', r.then ? `<b style="color:${GATE_COL[r.then]}">opens ${GATE_NO[r.then]}</b>` : ''])
  return sheet('g', `<div class="duo">${draw(NEAR, okNear, NEAR_D)}${draw(DEEP, okDeep, DEEP_D)}</div><div class="pad two2"><div><h3>THE WAY THROUGH (shortest, in the gates' order)</h3>${rowsHtml(['', 'Leg', 'Length', ''], rows)}<p class="muted">${f0(route.reduce((a, r) => a + r.len, 0))} m of tunnel from the Well to the Last Cavern.</p></div><div><h3>GATES</h3>${gateKey()}<p class="muted">Diamonds: where each gate stands. The hidden tunnel (${GATE_NO.undercroft}) is an optional way into the deep.</p></div></div>` + tb('G-01', 'GATES AND THE WAY THROUGH', 'as A-01 and B-01', 'nest.ts, plan.ts, Gates.tsx'))
}
function pipeMap(no, title, val, lo, hi, unit, note) {
  const draw = (pr, ok, d) => {
    let s = svgOpen(W, H) + base(pr, d, ok)
    for (const e of E)
      for (let i = 0; i < e.pts.length - 1; i++) {
        const a = e.pts[i],
          b = e.pts[i + 1]
        if (!ok(a.rho) || !ok(b.rho)) continue
        const [x0, y0] = pr(a.rho, a.th),
          [x1, y1] = pr(b.rho, b.th)
        s += `<path d="M${f1(x0)} ${f1(y0)}L${f1(x1)} ${f1(y1)}" stroke="${heat((val(a, b) - lo) / (hi - lo))}" stroke-width="5" stroke-linecap="round"/>`
      }
    return s + places(pr, ok, { names: false }) + '</svg>'
  }
  const key = svgOpen(420, 40) + Array.from({ length: 60 }, (_, i) => `<rect x="${i * 6}" y="4" width="6.5" height="14" fill="${heat(i / 59)}"/>`).join('') + txt(0, 33, `${lo} ${unit}`, { anchor: 'start', size: 11 }) + txt(360, 33, `${hi} ${unit}`, { anchor: 'end', size: 11 }) + '</svg>'
  return sheet(no[0].toLowerCase(), `<div class="duo">${draw(NEAR, okNear, NEAR_D)}${draw(DEEP, okDeep, DEEP_D)}</div><div class="pad">${key}<p class="muted">${esc(note)}</p></div>` + tb(no, title, 'as A-01 and B-01', 'nest.ts'))
}
const sheetH = () => pipeMap('H-01', 'UP AND DOWN: FLOOR HEIGHT', (a) => a.lift, -5, 5, 'm', 'The floor against the nest’s level. Tunnels are level at places, at the seals and where they meet or cross.')
const sheetI = () => pipeMap('I-01', 'TIGHT AND WIDE: WHAT THE DRAUGHT SOUNDS LIKE', (a) => (a.w + a.h) / 2, 9.2, 5.2, 'm', 'Mean of half-width and height. Below about 5.2 m the draught whistles at its highest; above 9.2 m it only booms (sound.ts). Red is tight. In the Brood Gallery, the Larder and the Fallen Gallery, within 45 m, the young are heard.')
function sheetJ() {
  const L = glows()
  const draw = (pr, ok, d) => {
    let s = svgOpen(W, H) + base(pr, d, ok)
    for (const g of L) {
      const v = g.p.clone().sub(CENTRE).normalize()
      const [rho, th] = P.dirToChart([v.x, v.y, v.z])
      if (!ok(rho)) continue
      const [x, y] = pr(rho, th)
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(g.r * pr.S * 0.55)}" fill="${rgb(g.c)}" fill-opacity=".1"/><circle cx="${f1(x)}" cy="${f1(y)}" r="2.2" fill="${rgb(g.c)}"/>`
    }
    return s + places(pr, ok, { names: false }) + '</svg>'
  }
  const pal = [...new Set(CHAMBERS.map((c) => c.district))].map((id) => { const c = CHAMBERS.find((x) => x.district === id); const p = paletteAt(c.rho, c.theta); return [`<i class="sw" style="background:${rgb(p[2])}"></i>`, esc(distOf(c).name), `<i class="sw" style="background:${rgb(p[0])}"></i>`] })
  return sheet('j', `<div class="duo">${draw(NEAR, okNear, NEAR_D)}${draw(DEEP, okDeep, DEEP_D)}</div><div class="pad two2"><div><h3>LIGHT</h3><p>${L.length} clusters of pods in the walls, and six lamps in every chamber. No real lights: what they light is baked into the rock.</p></div><div>${rowsHtml(['Light', 'District', 'Paint'], pal)}</div></div>` + tb('J-01', 'LIGHT', 'as A-01 and B-01', 'nest.ts glows, surface.ts'))
}
function sheetK() {
  const mark = (pr, ok) => {
    let s = ''
    const put = (rho, th, col, sym) => { if (!ok(rho)) return; const [x, y] = pr(rho, th); s += sym === 'o' ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="6" fill="none" stroke="${col}" stroke-width="2.4"/>` : sym === '^' ? `<path d="M${f1(x)} ${f1(y - 7)}l7 12h-14z" fill="none" stroke="${col}" stroke-width="2"/>` : `<rect x="${f1(x - 3)}" y="${f1(y - 6)}" width="6" height="12" fill="${col}"/>` }
    for (const id of SENTINELS) { const e = E.find((x) => x.id === id); s += `<path d="${edgePath(e, pr, ok)}" fill="none" stroke="${C.red}" stroke-width="2.4" stroke-dasharray="6 5"/>` }
    for (const r of SPOTS.rings) put(r.rho, r.th, C.line, 'o')
    for (const r of SPOTS.wells) put(r.rho, r.th, C.green, '^')
    for (const r of SPOTS.stones) put(r.rho, r.th, C.amber, 'i')
    return s
  }
  const draw = (pr, ok, d) => svgOpen(W, H) + base(pr, d, ok) + places(pr, ok, { names: false }) + mark(pr, ok) + '</svg>'
  return sheet('k', `<div class="duo">${draw(NEAR, okNear, NEAR_D)}${draw(DEEP, okDeep, DEEP_D)}</div><div class="pad two2"><div><h3>WORKING MACHINES (E)</h3>${rowsHtml(['', 'Machine', 'E'], MACHINES.map((m) => [String(CHAMBERS.find((c) => c.key === m.key).n), esc(m.label), esc(m.verb)]))}</div><div><h3>IN THE NEST</h3><p><b style="color:${C.line}">○</b> Transit Rings (${SPOTS.rings.length}): ${esc(SPOTS.rings.map((r) => r.name).join(' → '))}. <b style="color:${C.green}">△</b> Gravity Wells (${SPOTS.wells.length}). <b style="color:${C.amber}">▮</b> standing stones (${SPOTS.stones.length}). <b style="color:${C.red}">– –</b> Sentinel rounds (${SENTINELS.length}).</p><h3>WHAT THE STONES SAY</h3>${rowsHtml(['', ''], SPOTS.stones.map((s) => [String(s.i + 1), esc(STONES[s.i] ?? '')]))}</div></div>` + tb('K-01', 'TECHNOLOGY AND WRITING', 'as A-01 and B-01', 'machines.ts, FieldTech.tsx, fieldSpots.ts'))
}
// ── Checks ──
function check() {
  const out = []
  const add = (sev, t) => out.push({ sev, t })
  const reach = (gates) => {
    const s = new Set(['plaza'])
    for (let k = 0; k < 60; k++) for (const e of E) if (!e.gate || gates) { if (s.has(e.a)) s.add(e.b); else if (s.has(e.b)) s.add(e.a) }
    return s
  }
  const never = nodes.filter((n) => !reach(true).has(n.id))
  if (never.length) add('conflict', `never reached: ${never.map((n) => n.id).join(', ')}`)
  for (const n of nodes) if (n.rho > SEAL_RHO && reach(false).has(n.id)) add('conflict', `${nodeName(n)} can be reached without a gate`)
  for (const e of E) {
    let bad = 0,
      g = 0
    e.pts.forEach((p, i) => {
      const l = primsNear(p.p, 8)
      if (rock(p.p.clone().addScaledVector(p.up, 1.2), l) > -0.5) bad++
      if (i) g = Math.max(g, Math.abs(p.lift - e.pts[i - 1].lift) / 2.4)
    })
    if (bad) add('conflict', `${e.id}: ${bad} points blocked by rock`)
    if (g > 0.25) add('warning', `${e.id}: grade ${f0(g * 100)}%`)
    // through a chamber it doesn't lead to
    for (const c of CHAMBERS) if (c.key !== 'heart' && c.key !== e.a && c.key !== e.b) { const o = at(c.rho, c.theta); if (e.pts.some((p) => p.p.distanceTo(o) < c.r)) add('conflict', `${e.id} runs through chamber ${c.n}`) }
  }
  for (const r of route) if (!(r.len > 0)) add('conflict', `the way through: no way ${r.a} to ${r.b} with the gates open by then`)
  for (const s of [...SPOTS.rings, ...SPOTS.wells, ...SPOTS.stones]) { const p = at(s.rho, s.th, 1.5); if (!airAt(p, primsNear(p, 3))) add('conflict', `something stands in the rock at ρ ${f0(s.rho)} θ ${f0(s.th)}`) }
  if (MACHINES.length !== CHAMBERS.length) add('conflict', `${MACHINES.length} machines for ${CHAMBERS.length} chambers`)
  if (SENTINELS.some((id) => !E.find((e) => e.id === id))) add('conflict', 'a Sentinel walks a tunnel that is not there')
  add('note', `${E.length} tunnels, ${f0(total)} m; steepest ${f0(Math.max(...E.flatMap((e) => e.pts.map((p, i) => (i ? Math.abs(p.lift - e.pts[i - 1].lift) / 2.4 : 0)))) * 100)}%`)
  add('note', `${glows().length} lights in the rock; ${SPOTS.rings.length} rings, ${SPOTS.wells.length} wells, ${SPOTS.stones.length} stones, ${SENTINELS.length} sentinels`)
  return out
}
const checks = check()
const list = [['a', 'A-01', 'The nest: near side'], ['b', 'B-01', 'The nest: the deep'], ['c', 'C-01', 'Section through the moon'], ['d', 'D-01', 'Tunnel schedule: long sections'], ['e', 'E-01', 'Chambers'], ['f', 'F-01', 'Junctions and caverns'], ['g', 'G-01', 'Gates and the way through'], ['h', 'H-01', 'Up and down: floor height'], ['i', 'I-01', 'Tight and wide: the draught'], ['j', 'J-01', 'Light'], ['k', 'K-01', 'Technology and writing'], ['z', 'Z-01', 'Checks']]
const cover = () => sheet('cover', `<div class="pad cov"><p class="k">BLUEPRINT SET</p><h1>THE HOLLOW MOON</h1><h2>THE NEST</h2><p>Solid rock, and what was dug in it: ${E.length} tunnels (${f0(total)} m), ${CHAMBERS.length} chambers, ${nodes.filter((n) => n.kind === 'cavern' || n.kind === 'hub').length} junctions and caverns.</p><ol>${list.map(([i, n, t]) => `<li><a href="#sheet-${i}"><b>${n}</b> ${esc(t)}</a></li>`).join('')}</ol><p class="muted">Conflicts found: ${checks.filter((c) => c.sev === 'conflict').length}. Generated ${TODAY} by scripts/blueprint.mjs from the code the game builds from.</p></div>`)
const sheetZ = () => sheet('z', `<div class="pad"><h3>CHECKS</h3>${['conflict', 'warning', 'note'].map((s) => `<h3 class="${s}">${s}s (${checks.filter((c) => c.sev === s).length})</h3><ul>${checks.filter((c) => c.sev === s).map((c) => `<li>${esc(c.t)}</li>`).join('')}</ul>`).join('')}</div>` + tb('Z-01', 'CHECKS', '', 'scripts/blueprint.mjs'))
const CSS = `*{box-sizing:border-box}html,body{margin:0;background:${C.bg};color:${C.white};font:12px/1.45 ${FONT}}body{padding:24px 12px}.sheet{width:1600px;max-width:100%;margin:0 auto 36px;border:1px solid ${C.line};outline:4px double rgba(159,216,255,.35);outline-offset:5px;background:${C.bg};overflow-x:auto}svg{max-width:100%;height:auto;display:block}.two{display:grid;grid-template-columns:minmax(0,1010px) minmax(0,1fr);gap:20px;padding:20px}.duo{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:20px 20px 0}.two2{display:grid;grid-template-columns:1fr 1fr;gap:30px}.pad{padding:14px 20px}h1{font-size:54px;letter-spacing:8px;margin:0}h2{font-size:22px;letter-spacing:8px;color:${C.line};font-weight:400;margin:0 0 20px}h3{font-size:11px;letter-spacing:2px;color:${C.line};margin:14px 0 6px;border-bottom:1px solid ${C.faint};text-transform:uppercase}.k{letter-spacing:4px;color:${C.dim}}a{color:${C.line};text-decoration:none}.cov li{margin:4px 0}.muted{color:${C.dim};font-size:11px}table.key{width:100%;border-collapse:collapse;font-size:10.5px}.key th{text-align:left;color:${C.dim};font-weight:400}.key td{padding:1.5px 5px 1.5px 0;border-bottom:1px solid ${C.grid};vertical-align:top}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:20px}.c5{grid-template-columns:repeat(5,1fr)}.card{border:1px solid ${C.faint};border-top:3px solid var(--c);padding:6px;background:${C.panel}}.chead{display:flex;gap:8px;align-items:center;min-height:38px}.cno{font-size:18px;color:var(--c);border:1.5px solid var(--c);padding:0 6px}.chead span b{display:block}.chead i{font-style:normal;color:${C.dim};font-size:10px}.rp svg{margin-top:4px;width:100%}.purpose{font-size:10.5px;color:#cfe3f7;margin:6px 0 0}.sw{display:inline-block;width:26px;height:12px}.tb{display:flex;border-top:1px solid ${C.line}}.tb>div{padding:8px 14px;border-right:1px solid ${C.faint}}.tb .g{flex:1}.tb span{display:block;font-size:9px;letter-spacing:2px;color:${C.dim}}.tb b{display:block}.tb i{font-style:normal;color:${C.dim};font-size:10px}.tb .no{font-size:20px;color:${C.line}}.conflict{color:${C.red}}.warning{color:${C.amber}}body.only .sheet{display:none}body.only .sheet.show{display:block}`
const ONLY = `<script>(function(){var m=location.hash.match(/^#only-(\\w+)/);if(!m)return;document.body.classList.add('only');var s=document.getElementById('sheet-'+m[1]);if(s)s.classList.add('show')})()</script>`
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The Hollow Moon: blueprint set of the nest</title><style>${CSS}</style></head><body>${cover()}${sheetA()}${sheetB()}${sheetC()}${sheetD()}${sheetE()}${sheetF()}${sheetG()}${sheetH()}${sheetI()}${sheetJ()}${sheetK()}${sheetZ()}${ONLY}</body></html>`
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, html)
console.log(`wrote ${path.relative(ROOT, OUT)} (${(html.length / 1024).toFixed(0)} kB)`)
for (const g of ['conflict', 'warning', 'note']) {
  const l = checks.filter((c) => c.sev === g)
  console.log(`\n${g.toUpperCase()}S (${l.length})`)
  for (const c of l) console.log('  ' + c.t)
}
