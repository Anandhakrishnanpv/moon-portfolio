/**
 * THE HOLLOW MOON — the master blueprint set.
 *
 *   npx vite-node scripts/blueprint.mjs
 *
 * Writes docs/hollow-moon/blueprint.html: one self-contained page of inline SVG sheets, every line of it
 * drawn from src/experience/inner/plan.ts (and, for the outer crust's profile and the cave, from the same
 * terrain/heightfield.ts and world/cavePlace.ts the game shapes the ground with). Nothing here places a
 * thing by hand: positions, sizes, widths and gates all come from the plan, so the sheets cannot disagree
 * with each other or with the game. The only choices made here are drawing choices (scales, styles, where
 * a label sits) and the gameplay route's way-points (ROUTE below), which name plan entries by key.
 *
 * Every top-down sheet uses one projection, `projector()`: azimuthal-equidistant about the Arrival Plaza
 * (plot radius ∝ rho, angle = theta clockwise from up). Footprints and road bands are drawn true: each is
 * built on the sphere (points at the true geodesic distance) and then projected, so the far side's
 * stretching shows as it is.
 *
 * It also checks the plan (overlapping footprints, roads through chambers, …) and lists what it finds on
 * the last sheet and on the console.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as P from '../src/experience/inner/plan.ts'
import { heightAtDir, caveBase } from '../src/experience/terrain/heightfield.ts'
import { TUBE, HALL, CRATER, CAVE_UP, dirOfLocal } from '../src/experience/world/cavePlace.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'docs/hollow-moon/blueprint.html')

const { R_SURF, R_CEIL, R_IN, R_HEART, RHO_MAX, RINGS, DISTRICTS, CHAMBERS, LANDMARKS, ROADS, SKYHOOKS, GATES, PROGRESSION, THROAT } = P
const DEG = Math.PI / 180

// ───────────────────────────── sphere maths (chart ↔ unit directions, via the plan's own functions) ─────
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const dirOf = (c) => P.chartToDir(c[0], c[1])
/** Geodesic distance (m, over the inner ground) between two chart points. */
const geo = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(dirOf(a), dirOf(b))))) * R_IN
const geoDir = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * R_IN
const wrap = (t) => ((t % 360) + 360) % 360
const dTheta = (a, b) => ((b - a + 540) % 360) - 180 // shortest signed turn a→b

/** A circle of true radius r (m) round chart point c, as chart points. */
function footprint(c, r, n = 120) {
  const d = dirOf(c)
  let u = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
  u = norm(cross(d, u))
  const v = cross(d, u)
  const a = r / R_IN
  const out = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI
    const w = [0, 1, 2].map((k) => d[k] * Math.cos(a) + (u[k] * Math.cos(t) + v[k] * Math.sin(t)) * Math.sin(a))
    out.push(P.dirToChart(w))
  }
  return out
}
/** Chart-space sampling of a road's centre line: rings at constant rho, paths linear in (rho, theta). */
function roadSamples(road, step = 1) {
  if (road.ring != null) {
    const n = Math.max(90, Math.ceil((2 * Math.PI * R_IN * Math.sin(road.ring / R_IN)) / step))
    return Array.from({ length: n + 1 }, (_, i) => [road.ring, (i / n) * 360])
  }
  return polySamples(road.path, step)
}
function polySamples(pts, step = 1) {
  const out = []
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1]
    const dt = dTheta(a[1], b[1])
    const n = Math.max(2, Math.ceil(geo(a, b) / step))
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, wrap(a[1] + (dt * k) / n)])
  }
  if (pts.length) out.push(pts[pts.length - 1])
  return out
}
/** The two edges of a band of true width w along chart samples (offset on the sphere, then charted). */
function bandEdges(samples, w) {
  const half = w / 2 / R_IN
  const L = [],
    R = []
  const dirs = samples.map(dirOf)
  for (let i = 0; i < dirs.length; i++) {
    const d = dirs[i]
    const a = dirs[Math.max(0, i - 1)],
      b = dirs[Math.min(dirs.length - 1, i + 1)]
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const k = dot(t, d)
    t = norm([t[0] - k * d[0], t[1] - k * d[1], t[2] - k * d[2]])
    const n = cross(d, t)
    L.push(P.dirToChart(d.map((x, j) => x * Math.cos(half) + n[j] * Math.sin(half))))
    R.push(P.dirToChart(d.map((x, j) => x * Math.cos(half) - n[j] * Math.sin(half))))
  }
  return [L, R]
}
const roadLength = (road) => {
  const s = roadSamples(road, 0.5)
  let L = 0
  for (let i = 1; i < s.length; i++) L += geo(s[i - 1], s[i])
  return L
}
const districtOf = (id) => DISTRICTS.find((d) => d.id === id)
const sectorSpan = ([a, b]) => (a === 0 && b === 360 ? 360 : (b - a + 360) % 360 || 360)
const sectorMid = ([a, b]) => wrap(a + sectorSpan([a, b]) / 2)
const inSector = (theta, [a, b]) => {
  if (a === 0 && b === 360) return true
  const t = wrap(theta)
  return a < b ? t >= a && t <= b : t >= a || t <= b
}
const inDistrict = (c, d) => c[0] >= d.rho[0] && c[0] <= d.rho[1] && inSector(c[1], d.theta)
/** The most specific district at a chart point (the narrower sector wins: F inside I). */
function districtAt(c) {
  const hits = DISTRICTS.filter((d) => inDistrict(c, d))
  const span = (d) => (d.theta[1] - d.theta[0] + 360) % 360 || 360
  hits.sort((a, b) => span(a) * (a.rho[1] - a.rho[0]) - span(b) * (b.rho[1] - b.rho[0]))
  return hits[0]
}

// ───────────────────────────── the one projection used by every top-down sheet ─────────────────────────
/** Azimuthal-equidistant about the plaza: (rho, theta) → screen (x, y). S = px per metre of rho. */
function projector(cx, cy, S) {
  const f = (c) => {
    const t = c[1] * DEG
    return [cx + c[0] * S * Math.sin(t), cy - c[0] * S * Math.cos(t)]
  }
  f.cx = cx
  f.cy = cy
  f.S = S
  return f
}

// ───────────────────────────── svg helpers ─────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const f1 = (n) => (Math.round(n * 10) / 10).toString()
const f0 = (n) => Math.round(n).toString()
const pts2d = (arr) => arr.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('')
const chartD = (pr, chart, close = false) => pts2d(chart.map(pr)) + (close ? 'Z' : '')
const pad3 = (n) => String(Math.round(n)).padStart(3, '0')

const C = {
  bg: '#0b1524',
  panel: '#0e1b2e',
  grid: '#1a2d48',
  grid2: '#22395a',
  line: '#9fd8ff',
  white: '#e8f4ff',
  dim: '#6d8fb5',
  faint: '#3c5a80',
  red: '#ff5a5a',
  amber: '#ffb347',
  green: '#6fe39a',
  violet: '#c9b8ff',
  magenta: '#e08cff',
}
const FONT = `ui-monospace, 'Cascadia Mono', 'Consolas', 'SFMono-Regular', Menlo, monospace`

/** How each kind of road is drawn. band: drivable (true-width band); cl: centre-line dash. */
const ROAD_STYLE = {
  boulevard: { color: C.white, cl: '', clw: 2, label: 'Boulevard' },
  ring: { color: C.line, cl: '', clw: 1.4, label: 'Ring road' },
  research: { color: '#7fd6ff', cl: '9 4', clw: 1.2, label: 'Research spoke' },
  residential: { color: '#ffcf8a', cl: '9 4', clw: 1.2, label: 'Residential spoke' },
  industrial: { color: C.amber, cl: '12 3 2 3', clw: 1.2, label: 'Industrial road' },
  military: { color: C.red, cl: '7 4', clw: 1.4, label: 'Military road' },
  bridge: { color: C.white, cl: '', clw: 1.6, ticks: true, label: 'Rift bridge' },
  evacuation: { color: C.green, cl: '3 3', clw: 1.2, label: 'Evacuation route' },
  hidden: { color: C.magenta, cl: '1 4', clw: 1.6, label: 'Hidden passage' },
  transit: { color: C.violet, double: true, clw: 1, label: 'Maglev transit' },
  walkway: { color: '#bfe9ff', cl: '0.1 4', clw: 2, cap: 'round', label: 'Skywalk' },
  freight: { color: '#8aa4c0', cl: '14 3 3 3', clw: 2, label: 'Freight tunnel' },
  cargo: { color: '#d8b27a', cl: '6 2 1 2', clw: 1.3, label: 'Cargo conveyor' },
  maintenance: { color: '#7fbfa4', cl: '3 2', clw: 1.5, label: 'Maintenance tunnel' },
  shaft: { color: C.line, label: 'Skyhook shaft' },
}

// ───────────────────────────── label placement (no overlaps where avoidable) ───────────────────────────
function placer(W, H, margin = 4) {
  const boxes = []
  const discs = []
  const hit = (b) => {
    if (b.x < margin || b.y < margin || b.x + b.w > W - margin || b.y + b.h > H - margin) return true
    for (const o of boxes) if (b.x < o.x + o.w + 2 && b.x + b.w + 2 > o.x && b.y < o.y + o.h + 1 && b.y + b.h + 1 > o.y) return true
    for (const c of discs) {
      const nx = Math.max(b.x, Math.min(c.x, b.x + b.w)),
        ny = Math.max(b.y, Math.min(c.y, b.y + b.h))
      if ((nx - c.x) ** 2 + (ny - c.y) ** 2 < c.r * c.r) return true
    }
    return false
  }
  const api = {
    box(x, y, w, h) {
      boxes.push({ x, y, w, h })
    },
    disc(x, y, r) {
      discs.push({ x, y, r })
    },
    textW: (text, size) => text.length * size * 0.61 + 2,
    /** Put `text` near (ax, ay), outside radius ar, preferring direction `pref` (deg, screen, 0 = right). */
    place(ax, ay, text, o = {}) {
      const size = o.size || 11
      const ar = o.ar || 0
      const w = api.textW(text, size),
        h = size + 2
      const dists = o.dists || [3, 9, 17, 28, 42, 60, 82, 110, 140]
      const pref = o.pref ?? -45
      let best = null
      outer: for (const dd of dists)
        for (let k = 0; k < 24; k++) {
          const ang = (pref + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 15) * DEG
          const d = ar + dd
          const lx = ax + Math.cos(ang) * d,
            ly = ay + Math.sin(ang) * d
          const ca = Math.cos(ang),
            sa = Math.sin(ang)
          const anchor = ca > 0.35 ? 'start' : ca < -0.35 ? 'end' : 'middle'
          const bx = anchor === 'start' ? lx : anchor === 'end' ? lx - w : lx - w / 2
          const by = sa > 0.35 ? ly : sa < -0.35 ? ly - h : ly - h / 2
          const b = { x: bx, y: by, w, h }
          if (!hit(b)) {
            best = { b, anchor, lx, ly, ang, d }
            break outer
          }
        }
      if (!best) {
        const ang = pref * DEG
        const lx = ax + Math.cos(ang) * (ar + 6),
          ly = ay + Math.sin(ang) * (ar + 6)
        best = { b: { x: lx, y: ly - h / 2, w, h }, anchor: 'start', lx, ly, ang, d: ar + 6 }
      }
      boxes.push(best.b)
      const ty = best.b.y + h / 2 + size * 0.34
      const tx = best.anchor === 'start' ? best.b.x : best.anchor === 'end' ? best.b.x + w : best.b.x + w / 2
      let s = ''
      if (best.d > ar + 12) {
        const sx = ax + Math.cos(best.ang) * (ar + 1),
          sy = ay + Math.sin(best.ang) * (ar + 1)
        const ex = best.anchor === 'start' ? best.b.x - 1 : best.anchor === 'end' ? best.b.x + w + 1 : tx
        const ey = best.anchor === 'middle' ? (best.ang > 0 ? best.b.y : best.b.y + h) : best.b.y + h / 2
        s += `<path d="M${f1(sx)} ${f1(sy)}L${f1(ex)} ${f1(ey)}" class="leader" stroke="${o.leader || C.dim}"/>`
      }
      s += `<text x="${f1(tx)}" y="${f1(ty)}" text-anchor="${best.anchor}" font-size="${size}" fill="${o.color || C.white}"${o.weight ? ` font-weight="${o.weight}"` : ''}${o.halo === false ? '' : ' class="halo"'}>${esc(text)}</text>`
      return s
    },
  }
  return api
}

// ───────────────────────────── shared plan drawing (top-down) ───────────────────────────────────────────
function sectorChart(d, n = 2) {
  const [a, b0] = d.theta
  const full = a === 0 && b0 === 360
  if (full) return null
  const b = b0 <= a ? b0 + 360 : b0
  const outer = [],
    inner = []
  for (let t = a; t <= b + 1e-9; t += n) outer.push([d.rho[1], wrap(t)])
  outer.push([d.rho[1], wrap(b)])
  for (let t = b; t >= a - 1e-9; t -= n) inner.push([d.rho[0], wrap(t)])
  inner.push([d.rho[0], wrap(a)])
  return outer.concat(inner)
}
function annulusD(pr, r0, r1) {
  const S = pr.S
  const c = (r) => (r <= 0 ? '' : `M${f1(pr.cx - r * S)} ${f1(pr.cy)}a${f1(r * S)} ${f1(r * S)} 0 1 0 ${f1(2 * r * S)} 0a${f1(r * S)} ${f1(r * S)} 0 1 0 ${f1(-2 * r * S)} 0Z`)
  return c(r1) + c(r0)
}
function circleD(pr, r) {
  return annulusD(pr, 0, r)
}
function districtShape(pr, d, attrs) {
  const sc = sectorChart(d)
  if (!sc) return `<path d="${annulusD(pr, d.rho[0], d.rho[1])}" fill-rule="evenodd" ${attrs}/>`
  return `<path d="${chartD(pr, sc, true)}" ${attrs}/>`
}
/** A footprint as an svg path: true geodesic circle; one that holds the far pole is a band at the rim. */
function footprintD(pr, c, r) {
  if (c[0] + r >= RHO_MAX - 1e-6) return { d: annulusD(pr, RHO_MAX - r - (RHO_MAX - c[0]), RHO_MAX), ring: true }
  return { d: chartD(pr, footprint(c, r), true), ring: false }
}
function roadBand(pr, road, opacity = 0.16) {
  const s = roadSamples(road, 2)
  if (road.ring != null) return `<path d="${annulusD(pr, road.ring - road.w / 2, road.ring + road.w / 2)}" fill-rule="evenodd" fill="${ROAD_STYLE[road.kind].color}" fill-opacity="${opacity}" stroke="${ROAD_STYLE[road.kind].color}" stroke-opacity="0.55" stroke-width="0.6"/>`
  const [L, R] = bandEdges(s, road.w)
  const poly = L.concat(R.reverse())
  return `<path d="${chartD(pr, poly, true)}" fill="${ROAD_STYLE[road.kind].color}" fill-opacity="${opacity}" stroke="${ROAD_STYLE[road.kind].color}" stroke-opacity="0.55" stroke-width="0.6"/>`
}
function roadLine(pr, road, scale = 1) {
  const st = ROAD_STYLE[road.kind]
  if (!road.path?.length && road.ring == null) return ''
  const s = roadSamples(road, 2)
  if (st.double) {
    // two parallel rails, ~3 px apart on paper
    const gap = (2.2 / pr.S) * R_IN / R_IN
    const [L, R] = bandEdges(s, Math.max(road.w, gap * 2))
    return `<path d="${chartD(pr, L)}" fill="none" stroke="${st.color}" stroke-width="${st.clw * scale}"/><path d="${chartD(pr, R)}" fill="none" stroke="${st.color}" stroke-width="${st.clw * scale}"/>`
  }
  let out = `<path d="${chartD(pr, s, false)}" fill="none" stroke="${st.color}" stroke-width="${f1(st.clw * scale)}"${st.cl ? ` stroke-dasharray="${st.cl}"` : ''}${st.cap ? ` stroke-linecap="${st.cap}"` : ''}/>`
  if (st.ticks && road.path) {
    // bridge abutments: ticks across each end, true width
    for (const end of [road.path[0], road.path[road.path.length - 1]]) {
      const other = end === road.path[0] ? road.path[1] : road.path[road.path.length - 2]
      const [L, R] = bandEdges([end, other], road.w + 4)
      out += `<path d="M${pr(L[0]).map(f1).join(' ')}L${pr(R[0]).map(f1).join(' ')}" stroke="${st.color}" stroke-width="${2 * scale}"/>`
    }
  }
  return out
}
function lockIcon(x, y, color = C.amber, k = 1) {
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${k})"><path d="M-3.5 -1.5v-2.5a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="${color}" stroke-width="1.4"/><rect x="-5" y="-1.5" width="10" height="8" rx="1" fill="${C.bg}" stroke="${color}" stroke-width="1.4"/><circle cx="0" cy="2.5" r="1.2" fill="${color}"/></g>`
}
const diamond = (x, y, s, color) => `<path d="M${f1(x)} ${f1(y - s)}L${f1(x + s)} ${f1(y)}L${f1(x)} ${f1(y + s)}L${f1(x - s)} ${f1(y)}Z" fill="${C.bg}" stroke="${color}" stroke-width="1.4"/>`
const skyhookIcon = (x, y, color = C.line) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="5" fill="${C.bg}" stroke="${color}" stroke-width="1.3"/><path d="M${f1(x - 3.5)} ${f1(y - 3.5)}L${f1(x + 3.5)} ${f1(y + 3.5)}M${f1(x + 3.5)} ${f1(y - 3.5)}L${f1(x - 3.5)} ${f1(y + 3.5)}" stroke="${color}" stroke-width="1"/>`

/** The Throat seen from above: the hall and passage on the surface (projected), the helix, the pillar. */
const THROAT_CHART = (() => {
  const tube = TUBE.map((p) => P.dirToChart(dirOfLocal(p[0], p[1])))
  const door = P.dirToChart(dirOfLocal(THROAT.door[0], THROAT.door[1]))
  // the helix's footprint on the inner ground: helixR true metres round the axis, at the plaza (R_IN)
  return { tube, door, helixRho: THROAT.helixR, pillarRho: THROAT.pillarR }
})()
const SKYHOOK_LIST = SKYHOOKS.map((c, i) => ({ id: 'SH' + (i + 1), c }))
const GATE_NO = Object.fromEntries(GATES.map((g, i) => [g.id, i + 1]))
const ROAD_NO = Object.fromEntries(ROADS.map((r, i) => [r.key, 'T' + String(i + 1).padStart(2, '0')]))

/** Things labels must avoid on a plan: chamber outlines (sampled), icons. */
function blockPlan(pl, pr, opts = {}) {
  for (const ch of CHAMBERS) {
    const [x, y] = pr([ch.rho, ch.theta])
    pl.disc(x, y, 9)
    if (opts.outlines !== false && ch.rho + ch.r < RHO_MAX) for (const p of footprint([ch.rho, ch.theta], ch.r, 36)) pl.disc(...pr(p), 2.5)
  }
}

/**
 * The plan layers, in the given projection. o: which layers, highlight district, label density.
 * Returns { svg, pl } — pl is the label placer (bounds W×H) with the drawn things blocked.
 */
function drawPlan(pr, W, H, o = {}) {
  const S = pr.S
  const pl = placer(W, H)
  const L = { tint: '', grid: '', rift: '', bands: '', lines: '', fp: '', icons: '', labels: '', top: '' }
  const show = { districts: true, roads: true, chambers: true, landmarks: true, gates: true, skyhooks: true, throat: true, grid: true, ...o.show }
  // districts
  if (show.districts)
    for (const d of DISTRICTS) {
      const hi = o.highlight ? d.id === o.highlight : true
      const fo = o.highlight ? (hi ? 0.16 : 0.03) : o.tint ?? 0.075
      L.tint += districtShape(pr, d, `fill="${d.light}" fill-opacity="${fo}" stroke="${d.light}" stroke-opacity="${hi ? 0.65 : 0.2}" stroke-width="${hi && o.highlight ? 1.6 : 0.8}" stroke-dasharray="${d.id === 'F' ? '5 3' : '2 3'}"`)
    }
  // chart grid
  if (show.grid) {
    for (let r = 50; r < RHO_MAX; r += 50) L.grid += `<circle cx="${f1(pr.cx)}" cy="${f1(pr.cy)}" r="${f1(r * S)}" class="grid"/>`
    for (let t = 0; t < 360; t += 30) {
      const [x, y] = pr([RHO_MAX, t])
      L.grid += `<path d="M${f1(pr.cx)} ${f1(pr.cy)}L${f1(x)} ${f1(y)}" class="grid"/>`
    }
    L.grid += `<circle cx="${f1(pr.cx)}" cy="${f1(pr.cy)}" r="${f1(RHO_MAX * S)}" fill="none" stroke="${C.line}" stroke-width="1.6"/>`
  }
  // the Great Rift
  L.rift += `<path d="${annulusD(pr, RINGS.rift[0], RINGS.rift[1])}" fill-rule="evenodd" fill="url(#hatch)" stroke="${C.line}" stroke-width="1"/>`
  // roads
  if (show.roads) {
    for (const r of ROADS) if (r.drivable && (r.path?.length || r.ring != null)) L.bands += roadBand(pr, r, o.bandOpacity ?? 0.14)
    for (const r of ROADS) L.lines += roadLine(pr, r, o.lineScale || 1)
  }
  // chambers
  if (show.chambers)
    for (const ch of CHAMBERS) {
      const hi = !o.highlight || ch.district === o.highlight
      const { d, ring } = footprintD(pr, [ch.rho, ch.theta], ch.r)
      const col = districtOf(ch.district).light
      L.fp += `<path d="${d}" fill-rule="evenodd" fill="${ring ? 'url(#hatchRed)' : C.bg}" fill-opacity="${ring ? 1 : 0.72}" stroke="${hi ? col : C.faint}" stroke-width="${hi ? 1.5 : 0.8}"/>`
      if (!ring || o.heartBadgeAt != null) {
        const at = ring ? [RHO_MAX - ch.r / 2, o.heartBadgeAt] : [ch.rho, ch.theta]
        const [x, y] = pr(at)
        L.top += `<circle cx="${f1(x)}" cy="${f1(y)}" r="8.5" fill="${C.bg}" stroke="${hi ? col : C.faint}" stroke-width="1.2"/><text x="${f1(x)}" y="${f1(y + 3.6)}" text-anchor="middle" font-size="10" font-weight="700" fill="${hi ? C.white : C.dim}">${ch.n}</text>`
        pl.disc(x, y, 10)
      }
      if (!ring) for (const p of footprint([ch.rho, ch.theta], ch.r, 40)) pl.disc(...pr(p), 2)
    }
  // landmarks (ground ones: footprints dashed; the void and the suspended city noted differently)
  if (show.landmarks)
    for (const lm of LANDMARKS) {
      if (lm.key === 'void' || lm.key === 'pillar' || lm.key === 'heart') continue
      const [x, y] = pr([lm.rho, lm.theta])
      if (lm.r > 0 && lm.rho + lm.r < RHO_MAX) L.fp += `<path d="${chartD(pr, footprint([lm.rho, lm.theta], lm.r), true)}" fill="none" stroke="${lm.key === 'suspended' ? C.violet : C.white}" stroke-opacity="0.6" stroke-width="0.9" stroke-dasharray="${lm.key === 'suspended' ? '6 3 1 3' : '3 3'}"/>`
      L.icons += diamond(x, y, 5, lm.key === 'suspended' ? C.violet : C.white)
      pl.disc(x, y, 7)
    }
  // skyhooks
  if (show.skyhooks)
    for (const s of SKYHOOK_LIST) {
      const [x, y] = pr(s.c)
      L.icons += skyhookIcon(x, y)
      pl.disc(x, y, 7)
    }
  // the Throat (from above) and the Axis Pillar
  if (show.throat) {
    const [x0, y0] = pr([0, 0])
    L.icons += `<path d="${chartD(pr, THROAT_CHART.tube)}" fill="none" stroke="${C.dim}" stroke-width="1.2" stroke-dasharray="4 3"/>`
    L.icons += `<path d="M${pr(THROAT_CHART.tube[THROAT_CHART.tube.length - 1]).map(f1).join(' ')}L${pr([THROAT_CHART.helixRho, THROAT_CHART.door[1]]).map(f1).join(' ')}" stroke="${C.dim}" stroke-width="1.2" stroke-dasharray="4 3"/>`
    L.icons += `<circle cx="${f1(x0)}" cy="${f1(y0)}" r="${f1(THROAT_CHART.helixRho * S)}" fill="none" stroke="${C.white}" stroke-width="1.2" stroke-dasharray="5 2"/>`
    L.icons += `<circle cx="${f1(x0)}" cy="${f1(y0)}" r="${f1(Math.max(3, THROAT_CHART.pillarRho * S))}" fill="${C.white}" fill-opacity="0.25" stroke="${C.white}" stroke-width="1.6"/>`
    L.icons += `<circle cx="${f1(x0)}" cy="${f1(y0)}" r="1.6" fill="${C.white}"/>`
    pl.disc(x0, y0, Math.max(9, THROAT_CHART.pillarRho * S + 3))
  }
  // gates
  if (show.gates)
    for (const g of GATES) {
      if (!g.trigger) continue
      const [x, y] = pr([g.trigger.rho, g.trigger.theta])
      L.fp += `<path d="${chartD(pr, footprint([g.trigger.rho, g.trigger.theta], g.trigger.r), true)}" fill="none" stroke="${C.amber}" stroke-width="0.9" stroke-dasharray="2 2"/>`
      L.top += lockIcon(x + 11, y - 11)
      pl.disc(x + 11, y - 9, 8)
    }
  return { L, pl }
}
const joinLayers = (L) => L.tint + L.grid + L.rift + L.bands + L.lines + L.fp + L.icons + L.labels + L.top

/** Chart ticks for a full top-down map: theta at the rim, rho along one free spoke. */
function chartTicks(pr, pl, rhoAt = 255) {
  let s = ''
  for (let t = 0; t < 360; t += 30) {
    const [x, y] = pr([RHO_MAX + 12 / pr.S, t])
    s += `<text x="${f1(x)}" y="${f1(y + 4)}" text-anchor="middle" font-size="10" fill="${C.dim}">${pad3(t)}°</text>`
    pl.box(x - 15, y - 6, 30, 12)
    const [a, b] = pr([RHO_MAX, t])
    const [c, d] = pr([RHO_MAX + 5 / pr.S, t])
    s += `<path d="M${f1(a)} ${f1(b)}L${f1(c)} ${f1(d)}" stroke="${C.dim}"/>`
  }
  for (let t = 0; t < 360; t += 10) {
    if (t % 30 === 0) continue
    const [a, b] = pr([RHO_MAX, t]),
      [c, d] = pr([RHO_MAX + 3 / pr.S, t])
    s += `<path d="M${f1(a)} ${f1(b)}L${f1(c)} ${f1(d)}" stroke="${C.faint}"/>`
  }
  for (let r = 50; r < RHO_MAX; r += 50) {
    const [x, y] = pr([r, rhoAt])
    s += `<text x="${f1(x)}" y="${f1(y)}" text-anchor="middle" font-size="9" fill="${C.dim}" class="halo">ρ${r}</text>`
    pl.box(x - 14, y - 9, 28, 11)
  }
  return s
}
/** Free bearing (deg) at rho within a sector: the one farthest from chambers, landmarks, spokes, skyhooks. */
function freestTheta(rho, [a, b] = [0, 360], avoid = []) {
  const span = a === 0 && b === 360 ? 360 : (b - a + 360) % 360
  const obs = [...CHAMBERS.map((c) => [[c.rho, c.theta], c.r]), ...LANDMARKS.filter((l) => l.r > 0 && l.key !== 'void').map((l) => [[l.rho, l.theta], l.r]), ...SKYHOOKS.map((s) => [s, 4]), ...avoid]
  const spokes = ROADS.filter((r) => r.path?.length).flatMap((r) => roadSamples(r, 6).map((p) => [p, r.w / 2]))
  let best = a,
    bestD = -1
  for (let k = 0.15; k <= 0.85; k += 0.01) {
    const t = wrap(a + span * k)
    const c = [rho, t]
    let dmin = Infinity
    for (const [p, r] of obs.concat(spokes)) dmin = Math.min(dmin, geo(c, p) - r)
    const centred = 1 - Math.abs(k - 0.5) * 0.6
    if (dmin * centred > bestD) {
      bestD = dmin * centred
      best = t
    }
  }
  return best
}

// ───────────────────────────── plan checks ─────────────────────────────────────────────────────────────
function checkPlan() {
  const out = [] // {sev: 'conflict'|'warning'|'note', area, text}
  const add = (sev, area, text) => out.push({ sev, area, text })
  const ground = LANDMARKS.filter((l) => !['void', 'pillar', 'suspended'].includes(l.key))
  const alias = (l) => CHAMBERS.find((c) => c.rho === l.rho && c.theta === l.theta)
  // chambers vs chambers
  for (let i = 0; i < CHAMBERS.length; i++)
    for (let j = i + 1; j < CHAMBERS.length; j++) {
      const a = CHAMBERS[i],
        b = CHAMBERS[j]
      const d = geo([a.rho, a.theta], [b.rho, b.theta])
      const gap = d - a.r - b.r
      if (gap < 0) add('conflict', 'footprints', `Chambers ${a.n} (${a.name}) and ${b.n} (${b.name}) overlap by ${f1(-gap)} m (centres ${f1(d)} m apart, radii ${a.r} + ${b.r}).`)
      else if (gap < 6) add('warning', 'footprints', `Chambers ${a.n} and ${b.n} are only ${f1(gap)} m apart wall to wall.`)
    }
  // chambers vs landmarks
  for (const l of ground) {
    const al = alias(l)
    for (const c of CHAMBERS) {
      if (al && al.n === c.n) continue
      const d = geo([l.rho, l.theta], [c.rho, c.theta])
      const gap = d - l.r - c.r
      if (gap < 0) add(l.key === 'forbidden' && c.key === 'heart' ? 'note' : 'conflict', 'footprints', `Landmark “${l.name}” (ρ${f1(l.rho)} θ${l.theta}, r ${l.r}) overlaps chamber ${c.n} (${c.name}) by ${f1(-gap)} m.`)
      else if (gap < 6) add('warning', 'footprints', `Landmark “${l.name}” is ${f1(gap)} m from chamber ${c.n}'s wall.`)
    }
    if (al && al.r !== l.r) add('warning', 'naming', `Landmark “${l.name}” sits on chamber ${al.n} but with r ${l.r} vs the chamber's ${al.r}.`)
  }
  for (let i = 0; i < ground.length; i++)
    for (let j = i + 1; j < ground.length; j++) {
      const a = ground[i],
        b = ground[j]
      if (alias(a) && alias(b)) continue
      const gap = geo([a.rho, a.theta], [b.rho, b.theta]) - a.r - b.r
      if (gap < 0 && !(alias(a)?.key === 'heart' || alias(b)?.key === 'heart')) add('conflict', 'footprints', `Landmarks “${a.name}” and “${b.name}” overlap by ${f1(-gap)} m.`)
    }
  // roads vs chambers, landmarks, skyhooks, the Rift
  for (const road of ROADS) {
    if (!road.path?.length && road.ring == null) continue
    const smp = roadSamples(road, 1)
    const sd = smp.map(dirOf)
    const verts = road.path || []
    const minD = (c) => {
      if (road.ring != null) return Math.abs(c[0] - road.ring)
      const cd = dirOf(c)
      let m = Infinity
      for (const d of sd) m = Math.min(m, geoDir(cd, d))
      return m
    }
    // the band itself (flat ends): centre line, both edges and lines across the ends, on the sphere
    const bandPts = (() => {
      if (road.ring != null) return null
      const [Lp, Rp] = bandEdges(smp, road.w)
      const ends = []
      for (const i of [0, smp.length - 1]) for (let k = 1; k < 8; k++) ends.push(Lp[i].map((x, j) => x + ((Rp[i][j] - x) * k) / 8))
      return smp.concat(Lp, Rp).map(dirOf).concat(ends.map((e) => dirOf([e[0], e[1]])))
    })()
    /** How far the road's band reaches into a disc of radius r round c (> 0 = overlap). */
    const intrude = (c, r) => {
      if (road.ring != null) return r + road.w / 2 - Math.abs(c[0] - road.ring)
      const cd = dirOf(c)
      let m = Infinity
      for (const d of bandPts) m = Math.min(m, geoDir(cd, d))
      // inside the band: measure from the centre line instead
      return Math.max(r - m, r + road.w / 2 - minD(c) > 0 && m < 1 ? r + road.w / 2 - minD(c) : -Infinity)
    }
    const under = ['freight', 'maintenance', 'hidden'].includes(road.kind)
    const label = `${ROAD_NO[road.key]} ${road.name}`
    for (const c of CHAMBERS) {
      const d = minD([c.rho, c.theta])
      const clear = -intrude([c.rho, c.theta], c.r)
      if (clear < -0.25) {
        const serves = verts.some((v) => geo(v, [c.rho, c.theta]) <= c.r)
        if (serves) add('note', 'roads', `${label} ends/turns inside chamber ${c.n} (${c.name}) — read as serving it.`)
        else add(under ? 'warning' : 'conflict', 'roads', `${label} (w ${road.w}) ${under ? 'runs under' : 'cuts'} chamber ${c.n} (${c.name}): centre line ${f1(d)} m from its centre, footprint r ${c.r} → overlap ${f1(-clear)} m${under ? ' (a tunnel: depth not in the plan)' : ''}.`)
      } else if (clear < 0.25) add('warning', 'roads', `${label} touches chamber ${c.n} (${c.name}): 0 m between the road's edge and the wall.`)
      else if (clear < 3) add('warning', 'roads', `${label} passes ${f1(clear)} m from chamber ${c.n}'s wall.`)
    }
    for (const l of ground) {
      if (alias(l)) continue
      const clear = -intrude([l.rho, l.theta], l.r)
      if (clear < 0) {
        const serves = verts.some((v) => geo(v, [l.rho, l.theta]) <= l.r)
        add(serves || road.kind === 'hidden' ? 'note' : 'conflict', 'roads', `${label} ${serves ? 'starts/turns inside' : 'crosses'} landmark “${l.name}” (overlap ${f1(-clear)} m).`)
      }
    }
    for (const s of SKYHOOK_LIST) {
      const d = minD(s.c)
      if (d < road.w / 2 + 3) add(road.kind === 'transit' || road.kind === 'walkway' ? 'warning' : 'conflict', 'roads', `${label} runs ${f1(d)} m from skyhook ${s.id} (ρ${s.c[0]} θ${s.c[1]}) — through its base (skyhook radius is not in the plan).`)
    }
    if (road.kind !== 'bridge') {
      const inRift = smp.filter((p) => p[0] > RINGS.rift[0] && p[0] < RINGS.rift[1])
      if (inRift.length) add(road.kind === 'hidden' || road.kind === 'freight' ? 'note' : 'conflict', 'rift', `${label} (${road.kind}${road.drivable ? ', drivable' : ''}) crosses the Great Rift (ρ${RINGS.rift[0]}–${RINGS.rift[1]}) at θ≈${f0(inRift[0][1])}°${road.kind === 'hidden' ? ' — under it, as intended' : road.kind === 'freight' ? ' — underground, presumably under it (depth not in the plan)' : ' without a bridge'}.`)
    }
    if (road.kind === 'transit' && road.drivable) add('warning', 'roads', `${label}: transit marked drivable.`)
  }
  // chambers inside their districts
  for (const c of CHAMBERS) {
    const d = districtOf(c.district)
    if (c.rho + c.r >= RHO_MAX) continue
    const fp = footprint([c.rho, c.theta], c.r, 72)
    const outside = fp.filter((p) => !inDistrict(p, d))
    if (outside.length) {
      const into = [...new Set(outside.map((p) => districtAt(p)?.id).filter(Boolean))].filter((x) => x !== d.id)
      const rmin = Math.min(...fp.map((p) => p[0]))
      add('warning', 'districts', `Chamber ${c.n} (${c.name}, ${d.id}) spills out of its district${into.length ? ' into ' + into.map((x) => x + ' ' + districtOf(x).name).join(', ') : ''}${rmin < d.rho[0] ? ` (wall reaches ρ${f1(rmin)} < ${d.rho[0]})` : ''}.`)
    }
    const at = districtAt([c.rho, c.theta])
    if (at && at.id !== d.id && inDistrict([c.rho, c.theta], d)) add('warning', 'districts', `Chamber ${c.n} (${c.name}) is listed in ${d.id} ${d.name} but stands inside ${at.id} ${at.name} (nested within ${d.id}).`)
    else if (at && at.id !== d.id) add('conflict', 'districts', `Chamber ${c.n} (${c.name}) stands in ${at.id} ${at.name} (θ ${at.theta.join('–')}°), not its listed ${d.id} ${d.name} (θ ${d.theta.join('–')}°).`)
  }
  // overlapping districts
  for (let i = 0; i < DISTRICTS.length; i++)
    for (let j = i + 1; j < DISTRICTS.length; j++) {
      const a = DISTRICTS[i],
        b = DISTRICTS[j]
      if (a.rho[1] <= b.rho[0] || b.rho[1] <= a.rho[0]) continue
      let ov = false
      for (let t = 0; t < 360; t += 1) if (inSector(t + 0.5, a.theta) && inSector(t + 0.5, b.theta)) ov = true
      if (ov) add('warning', 'districts', `Districts ${a.id} ${a.name} and ${b.id} ${b.name} overlap (ρ${Math.max(a.rho[0], b.rho[0])}–${Math.min(a.rho[1], b.rho[1])}, θ ${b.theta[0]}–${b.theta[1]}°).`)
    }
  // gaps between sector districts
  const sectorDs = DISTRICTS.filter((d) => !(d.theta[0] === 0 && d.theta[1] === 360) && d.rho[0] === 110)
  for (let t = 0; t < 360; t += 0.5) if (!sectorDs.some((d) => inSector(t, d.theta))) {
    add('warning', 'districts', `No sector district covers θ ${t}° in the ρ110–210 band.`)
    break
  }
  if (!DISTRICTS.some((d) => d.rho[0] <= 210 && d.rho[1] >= RINGS.rift[0] && d.rho[0] < RINGS.rift[0])) add('note', 'districts', `ρ210–${RINGS.rift[1]} (the band holding the Great Rift) belongs to no district.`)
  // gates
  for (const g of GATES) {
    if (!g.trigger) continue
    const c = [g.trigger.rho, g.trigger.theta]
    const inside = CHAMBERS.filter((ch) => geo(c, [ch.rho, ch.theta]) + g.trigger.r <= ch.r).map((ch) => `chamber ${ch.n}`)
    const insideL = ground.filter((l) => !alias(l) && geo(c, [l.rho, l.theta]) + g.trigger.r <= l.r).map((l) => `“${l.name}”`)
    add('note', 'gates', `Gate ${GATE_NO[g.id]} ${g.name}: trigger ρ${f1(c[0])} θ${c[1]} r ${g.trigger.r} lies within ${inside.concat(insideL).join(', ') || 'no chamber or landmark'}.`)
  }
  // heights vs the Void
  for (const c of CHAMBERS) {
    const base = c.key === 'heart' ? R_HEART : R_IN
    const roof = c.key === 'heart' ? R_IN : R_CEIL
    const clear = roof - base - c.h
    if (clear < 6) add(clear < 0 ? 'conflict' : 'warning', 'heights', `Chamber ${c.n} (${c.name}) is ${c.h} m high: ${f1(clear)} m under ${c.key === 'heart' ? 'the inner ground' : 'the crust (R_CEIL ' + f1(R_CEIL) + ')'}.`)
  }
  // the deep end: where the Last Descent opens vs the road that reaches the far pole
  const pil = ROADS.find((r) => r.key === 'deep-in')
  const fd = LANDMARKS.find((l) => l.key === 'forbidden')
  if (pil && fd) {
    const end = pil.path[pil.path.length - 1]
    const d = geo(end, [fd.rho, fd.theta])
    if (d > fd.r) add('warning', 'progression', `${ROAD_NO[pil.key]} ${pil.name} ends at ρ${f1(end[0])} θ${end[1]}, ${f1(d)} m from the Forbidden Depths' centre (ρ${f1(fd.rho)} θ${fd.theta}, r ${fd.r}) where “the Last Descent opens” — the road never reaches it.`)
    if (pil.kind === 'military') add('note', 'naming', `${ROAD_NO[pil.key]} ${pil.name} is of kind 'military' (drawn as a military road).`)
  }
  const hid = ROADS.find((r) => r.kind === 'hidden')
  if (hid) {
    const deep = ROADS.find((r) => r.key === 'ring-deep')
    add('warning', 'progression', `${ROAD_NO[hid.key]} ${hid.name} (gate '${hid.gate}') reaches ρ${hid.path[hid.path.length - 1][0]} — the Deep Ring (gate '${deep.gate}'): finding the Undercroft gets you past the Rift without the Rift Bridges gate.`)
  }
  const evac = ROADS.find((r) => r.kind === 'evacuation')
  if (evac) {
    const H = districtOf('H')
    const through = roadSamples(evac, 2).filter((p) => inDistrict(p, H))
    if (through.length && !evac.gate) add('warning', 'progression', `${ROAD_NO[evac.key]} ${evac.name} (drivable, ungated) crosses ${H.id} ${H.name} (θ${H.theta[0]}–${H.theta[1]}), which the Military Clearance gate is meant to restrict.`)
  }
  const shaft = ROADS.find((r) => r.kind === 'shaft')
  if (shaft && !shaft.path?.length) add('note', 'roads', `${ROAD_NO[shaft.key]} ${shaft.name} has an empty path; drawn from SKYHOOKS.`)
  const susp = LANDMARKS.find((l) => l.key === 'suspended')
  if (susp) add('note', 'heights', `The Suspended City's depth below the ceiling is not in the plan (drawn schematically on sheet B).`)
  add('note', 'throat', `The Throat's helix: ${f1((R_SURF + caveBase() + TUBE[TUBE.length - 1][2] - R_IN) / (THROAT.grade * 2 * Math.PI * THROAT.helixR))} turns of radius ${THROAT.helixR} m at grade ${THROAT.grade} from the hall floor (r ${f1(R_SURF + caveBase() + TUBE[TUBE.length - 1][2])}) to the plaza (r ${R_IN}); its turning sense and landing bearing are not in the plan.`)
  return out
}

// ───────────────────────────── sheet chrome: title block, north arrow, scale bar ───────────────────────
const TODAY = new Date().toISOString().slice(0, 10)
const scaleRatio = (S) => Math.round(1000 / (S * 0.2645833) / 10) * 10 // 1 px = 0.2646 mm at 96 dpi
function northArrow(size = 44, note = true) {
  const h = size
  return `<svg width="${h}" height="${h + (note ? 0 : 0)}" viewBox="-22 -24 44 46"><circle r="17" fill="none" stroke="${C.dim}" stroke-width="0.8"/><path d="M0 -20L6 10L0 5L-6 10Z" fill="${C.white}" stroke="${C.white}" stroke-width="0.8"/><path d="M0 -20L-6 10L0 5Z" fill="${C.bg}" stroke="${C.white}" stroke-width="0.8"/><text y="21" text-anchor="middle" font-size="8" fill="${C.white}" font-family="${FONT}">θ0</text></svg>`
}
function scaleBar(x, y, S, metres = 50, label = 'm (ρ)') {
  let s = `<g transform="translate(${f1(x)} ${f1(y)})">`
  const step = metres / 5
  for (let i = 0; i < 5; i++) s += `<rect x="${f1(i * step * S)}" y="0" width="${f1(step * S)}" height="5" fill="${i % 2 ? C.bg : C.line}" stroke="${C.line}" stroke-width="0.7"/>`
  s += `<text x="0" y="17" font-size="9" fill="${C.dim}">0</text><text x="${f1(metres * S)}" y="17" font-size="9" text-anchor="middle" fill="${C.dim}">${metres} ${label}</text></g>`
  return s
}
function titleBlock(no, title, scale, extra = '', north = true) {
  return `<div class="tb">
  <div class="tb-c tb-proj"><span>PROJECT</span><b>THE HOLLOW MOON</b><i>Master Blueprint Set · moon_poto</i></div>
  <div class="tb-c tb-title"><span>SHEET TITLE</span><b>${esc(title)}</b>${extra ? `<i>${extra}</i>` : ''}</div>
  <div class="tb-c"><span>SCALE</span><b class="sm">${scale}</b></div>
  <div class="tb-c"><span>SOURCE</span><b class="sm">src/experience/inner/plan.ts</b><i>generated ${TODAY} · scripts/blueprint.mjs</i></div>
  <div class="tb-c tb-no"><span>SHEET</span><b>${no}</b></div>
  ${north ? `<div class="tb-c tb-n">${northArrow()}</div>` : ''}
</div>`
}
const sheet = (id, body) => `<section class="sheet" id="sheet-${id}">${body}</section>`
const svgOpen = (W, H, extra = '') => `<svg class="map" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}" ${extra}>`
const DEFS = `<defs>
<pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="${C.bg}"/><path d="M0 0V7" stroke="${C.line}" stroke-width="0.9" stroke-opacity="0.75"/></pattern>
<pattern id="hatchRed" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="6" height="6" fill="${C.bg}"/><path d="M0 0V6" stroke="#ff2a3c" stroke-width="0.9" stroke-opacity="0.8"/></pattern>
<pattern id="rock" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="8" height="8" fill="#13253d"/><path d="M0 0V8" stroke="#33557f" stroke-width="0.8"/></pattern>
<pattern id="rock2" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)"><rect width="12" height="12" fill="#112035"/><path d="M0 0V12M6 0V5" stroke="#2c4a70" stroke-width="0.8"/></pattern>
<marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${C.amber}"/></marker>
<marker id="arrowW" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${C.white}"/></marker>
<marker id="dim" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 2L10 5L0 8Z" fill="${C.line}"/></marker>
</defs>`

// ───────────────────────────── legend (shared) ─────────────────────────────────────────────────────────
function legendSvg(kinds = Object.keys(ROAD_STYLE), cols = 1, extraSymbols = true) {
  const rowH = 20,
    colW = cols > 1 ? 245 : 300
  const items = []
  const used = new Set(ROADS.map((r) => r.kind))
  for (const k of kinds) {
    if (!used.has(k) || k === 'shaft') continue
    const st = ROAD_STYLE[k]
    const drv = ROADS.filter((r) => r.kind === k).some((r) => r.drivable)
    items.push({ k, label: st.label + (drv ? '' : ' · no veh.'), draw: (x, y) => {
      let s = ''
      if (drv) s += `<rect x="${x}" y="${y - 5}" width="44" height="10" fill="${st.color}" fill-opacity="0.16" stroke="${st.color}" stroke-opacity="0.55" stroke-width="0.6"/>`
      if (st.double) s += `<path d="M${x} ${y - 2}h44M${x} ${y + 2}h44" stroke="${st.color}" stroke-width="1"/>`
      else s += `<path d="M${x} ${y}h44" stroke="${st.color}" stroke-width="${st.clw}"${st.cl ? ` stroke-dasharray="${st.cl}"` : ''}${st.cap ? ` stroke-linecap="${st.cap}"` : ''}/>`
      if (st.ticks) s += `<path d="M${x} ${y - 7}v14M${x + 44} ${y - 7}v14" stroke="${st.color}" stroke-width="2"/>`
      return s
    } })
  }
  if (extraSymbols) {
    items.push({ label: 'Drivable: band = true width', draw: (x, y) => `<rect x="${x}" y="${y - 5}" width="44" height="10" fill="${C.line}" fill-opacity="0.16" stroke="${C.line}" stroke-opacity="0.55" stroke-width="0.6"/>` })
    items.push({ label: 'Chamber footprint (true), no.', draw: (x, y) => `<circle cx="${x + 22}" cy="${y}" r="9" fill="${C.bg}" stroke="${C.line}" stroke-width="1.4"/><text x="${x + 22}" y="${y + 3.5}" font-size="9" text-anchor="middle" fill="${C.white}" font-weight="700">7</text>` })
    items.push({ label: 'Landmark (footprint dashed)', draw: (x, y) => diamond(x + 22, y, 5, C.white) + `<circle cx="${x + 22}" cy="${y}" r="10" fill="none" stroke="${C.white}" stroke-opacity="0.6" stroke-dasharray="3 3"/>` })
    items.push({ label: 'Ceiling feature (hangs above)', draw: (x, y) => diamond(x + 22, y, 5, C.violet) })
    items.push({ label: 'Skyhook (lift to ceiling)', draw: (x, y) => skyhookIcon(x + 22, y) })
    items.push({ label: 'Gate trigger (lock)', draw: (x, y) => `<circle cx="${x + 14}" cy="${y}" r="8" fill="none" stroke="${C.amber}" stroke-dasharray="2 2"/>` + lockIcon(x + 32, y) })
    items.push({ label: 'Great Rift (chasm)', draw: (x, y) => `<rect x="${x}" y="${y - 6}" width="44" height="12" fill="url(#hatch)" stroke="${C.line}" stroke-width="0.8"/>` })
    items.push({ label: 'Heart = far pole (rim)', draw: (x, y) => `<rect x="${x}" y="${y - 6}" width="44" height="12" fill="url(#hatchRed)" stroke="#ff2a3c" stroke-width="0.8"/>` })
    items.push({ label: 'Axis Pillar · Throat helix', draw: (x, y) => `<circle cx="${x + 22}" cy="${y}" r="9" fill="none" stroke="${C.white}" stroke-dasharray="5 2"/><circle cx="${x + 22}" cy="${y}" r="3.5" fill="${C.white}" fill-opacity="0.25" stroke="${C.white}" stroke-width="1.4"/>` })
    items.push({ label: 'Cave/hall (surface, above)', draw: (x, y) => `<path d="M${x} ${y}h44" stroke="${C.dim}" stroke-width="1.2" stroke-dasharray="4 3"/>` })
    items.push({ label: 'District (its light colour)', draw: (x, y) => `<rect x="${x}" y="${y - 6}" width="44" height="12" fill="${C.line}" fill-opacity="0.08" stroke="${C.line}" stroke-opacity="0.65" stroke-dasharray="2 3"/>` })
  }
  const rows = Math.ceil(items.length / cols)
  const W = cols * colW,
    H = rows * rowH + 6
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">`
  items.forEach((it, i) => {
    const x = Math.floor(i / rows) * colW + 4,
      y = (i % rows) * rowH + 13
    s += it.draw(x, y) + `<text x="${x + 52}" y="${y + 3.5}" font-size="${cols > 1 ? 9.5 : 10.5}" fill="${C.white}">${esc(it.label)}</text>`
  })
  return s + '</svg>'
}

// ───────────────────────────── sheet A: master plan ────────────────────────────────────────────────────
const MAP = 1040
const MAP_R = 462
const prMaster = projector(MAP / 2, MAP / 2, MAP_R / RHO_MAX)
/** District tags (letter squares) at a free bearing in each district, and its name along an arc where it fits. */
function districtTags(pr, pl, o = {}) {
  let s = ''
  const size = o.size || 9.5
  for (const d of DISTRICTS) {
    if (o.only && d.id !== o.only) continue
    const full = d.theta[0] === 0 && d.theta[1] === 360
    const nested = !full && DISTRICTS.some((e) => e !== d && !(e.theta[0] === 0 && e.theta[1] === 360) && e.rho[0] <= d.rho[0] && e.rho[1] >= d.rho[1] && inSector(d.theta[0], e.theta) && inSector(d.theta[1], e.theta) && sectorSpan(e.theta) > sectorSpan(d.theta))
    // name band: just inside the outer edge (sectors), or a free band (rings)
    const nameRho = { A: null, B: (RINGS.transit - 7 + SKYHOOKS[0][0]) / 2 + 2.5, G: RINGS.tier3 + 24, K: (RINGS.forbidden + RHO_MAX - CHAMBERS.find((c) => c.key === 'heart').r) / 2 }[d.id] ?? (nested ? null : d.rho[1] - 3.5)
    const t = full ? freestTheta(nameRho ?? 14, [0, 360]) : nested ? sectorMid(d.theta) : freestTheta(d.rho[1] - 21, d.theta)
    const tagRho = d.id === 'A' ? RINGS.plaza * 0.7 : nested ? (d.rho[0] + d.rho[1]) / 2 + 10 : full ? null : d.rho[1] - 21
    if (tagRho != null) {
      const tt = d.id === 'A' ? 135 : t
      const [x, y] = pr([tagRho, tt])
      s += `<rect x="${f1(x - 8)}" y="${f1(y - 8)}" width="16" height="16" fill="${C.bg}" stroke="${d.light}" stroke-width="1.3"/><text x="${f1(x)}" y="${f1(y + 4)}" text-anchor="middle" font-size="11" font-weight="700" fill="${d.light}">${d.id}</text>`
      pl.box(x - 9, y - 9, 18, 18)
    }
    if (nameRho == null) continue
    const mid = full ? t : sectorMid(d.theta)
    const span = full ? 300 : sectorSpan(d.theta) - 3
    const avail = span * DEG * nameRho * pr.S
    const names = [`${d.id} · ${d.name.toUpperCase()}`, `${d.id} · ${d.name.toUpperCase().replace(/ DISTRICT$/, '')}`]
    const fit = names.find((n) => n.length * size * 0.62 * 1.15 + n.length * 1.2 < avail)
    if (!fit) continue
    s += arcText(pr, nameRho, mid, fit, size, d.light)
    const len = fit.length * (size * 0.62 + 1.2)
    const spanDeg = (len / (nameRho * pr.S)) / DEG
    for (let k = -0.5; k <= 0.5; k += 0.05) {
      const [x, y] = pr([nameRho, mid + k * spanDeg])
      pl.disc(x, y, size * 0.7)
    }
  }
  return s
}
function sheetA() {
  const W = MAP,
    H = MAP
  const pr = prMaster
  const { L, pl } = drawPlan(pr, W, H, { heartBadgeAt: 0 })
  let lab = chartTicks(pr, pl, 255)
  lab += districtTags(pr, pl)
  lab += riftLabel(pr, pl)
  for (const lm of LANDMARKS) {
    if (['void', 'pillar', 'heart'].includes(lm.key)) continue
    const [x, y] = pr([lm.rho, lm.theta])
    L.labels += pl.place(x, y, lm.name, { ar: 6, size: 10, color: lm.key === 'suspended' ? C.violet : C.white, pref: Math.atan2(y - pr.cy, x - pr.cx) / DEG })
  }
  for (const s of SKYHOOK_LIST) {
    const [x, y] = pr(s.c)
    L.labels += pl.place(x, y, s.id, { ar: 6, size: 9, color: C.dim, pref: Math.atan2(y - pr.cy, x - pr.cx) / DEG, dists: [2, 6, 12] })
  }
  for (const g of GATES) {
    if (!g.trigger) continue
    const [x, y] = pr([g.trigger.rho, g.trigger.theta])
    L.labels += pl.place(x + 11, y - 11, `G${GATE_NO[g.id]}`, { ar: 7, size: 9.5, color: C.amber, weight: 700, pref: Math.atan2(y - pr.cy, x - pr.cx) / DEG, dists: [2, 6, 12, 20] })
  }
  {
    const [x, y] = pr([0, 0])
    L.labels += pl.place(x, y, 'ARRIVAL PLAZA · AXIS PILLAR', { ar: 12, size: 10, color: C.white, weight: 700, pref: 160 })
    const tc = THROAT_CHART.tube[Math.round((HALL.i0 + HALL.i1) / 2)]
    const [hx, hy] = pr(tc)
    L.labels += pl.place(hx, hy, 'research hall (surface, above)', { ar: 3, size: 9, color: C.dim, pref: 200 })
    const [rx, ry] = pr([RHO_MAX - 12, 180])
    L.labels += `<text x="${f1(rx)}" y="${f1(ry + 3)}" text-anchor="middle" font-size="9" fill="#ff6b78" class="halo">20 · HEART — FAR POLE (rim = one point)</text>`
  }
  let svg = svgOpen(W, H) + joinLayers(L) + lab
  svg += scaleBar(24, H - 40, pr.S, 50)
  svg += `<text x="24" y="${H - 52}" font-size="9" fill="${C.dim}">SCALE ALONG ρ (TRUE ON MERIDIANS)</text>`
  svg += `<text x="${W - 24}" y="${H - 34}" text-anchor="end" font-size="9" fill="${C.dim}">AZIMUTHAL-EQUIDISTANT ABOUT THE PLAZA · RIM = FAR POLE (ρ ${f1(RHO_MAX)})</text>`
  svg += `<text x="${W - 24}" y="${H - 22}" text-anchor="end" font-size="9" fill="${C.dim}">TANGENTIAL STRETCH ×${f1((RINGS.tier3 / R_IN) / Math.sin(RINGS.tier3 / R_IN))} AT ρ${RINGS.tier3}, ×${f1((RINGS.tier1 / R_IN) / Math.sin(RINGS.tier1 / R_IN))} AT ρ${RINGS.tier1} — FOOTPRINTS DRAWN TRUE</text>`
  svg += '</svg>'
  const key = chamberKeyHtml()
  return sheet(
    'a',
    `<div class="sheet-body two">${svg}<aside class="side"><h3>DISTRICTS</h3>${districtKeyHtml()}<h3>CHAMBERS</h3>${key}<h3>GATES</h3>${gateKeyHtml()}<h3>LEGEND</h3>${legendSvg(undefined, 2)}</aside></div>` +
      titleBlock('A-01', 'MASTER PLAN — THE INNER WORLD FROM ABOVE', `1 : ${scaleRatio(pr.S).toLocaleString('en')} along ρ<br>(96 dpi)`, 'chart grid: ρ every 50 m, θ every 30°')
  )
}
function riftLabel(pr, pl) {
  const rho = (RINGS.rift[0] + RINGS.rift[1]) / 2
  const t = freestTheta(rho, [120, 250])
  const text = 'THE GREAT RIFT · FLOOR r 96'
  const len = text.length * (9.5 * 0.62 + 1.5)
  const spanDeg = (len / (rho * pr.S)) / DEG
  for (let k = -0.55; k <= 0.55; k += 0.05) pl.disc(...pr([rho, t + k * spanDeg]), 8)
  return `<g>${arcText(pr, rho, t, text, 9.5, C.white)}</g>`
}
function arcText(pr, rho, thetaMid, text, size, color, spanDeg) {
  const len = text.length * (size * 0.62 + 1.5)
  const span = Math.min(330, spanDeg || ((len / (rho * pr.S)) / DEG) * 1.8)
  const bottom = Math.cos(thetaMid * DEG) < 0
  const id = 'arc' + Math.random().toString(36).slice(2, 8)
  const r = rho * pr.S + (bottom ? size * 0.35 : -size * 0.35)
  const a0 = (thetaMid - span / 2) * DEG,
    a1 = (thetaMid + span / 2) * DEG
  const p = (a) => [pr.cx + r * Math.sin(a), pr.cy - r * Math.cos(a)]
  const [x0, y0] = p(a0),
    [x1, y1] = p(a1)
  const large = span > 180 ? 1 : 0
  const d = bottom ? `M${f1(x1)} ${f1(y1)}A${f1(r)} ${f1(r)} 0 ${large} 0 ${f1(x0)} ${f1(y0)}` : `M${f1(x0)} ${f1(y0)}A${f1(r)} ${f1(r)} 0 ${large} 1 ${f1(x1)} ${f1(y1)}`
  return `<path id="${id}" d="${d}" fill="none"/><text font-size="${size}" fill="${color}" letter-spacing="1.5" class="halo"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${esc(text)}</textPath></text>`
}
function chamberKeyHtml(filter) {
  const rows = CHAMBERS.filter((c) => !filter || filter(c))
    .map((c) => {
      const d = districtOf(c.district)
      return `<tr><td class="n" style="border-color:${d.light}">${c.n}</td><td>${esc(c.name)}</td><td style="color:${d.light}">${d.id}</td><td class="r">${f0(c.rho)}/${pad3(c.theta)}</td><td class="r">${c.r}</td><td class="r">${c.h}</td><td>${c.gate ? 'G' + GATE_NO[c.gate] : ''}</td></tr>`
    })
    .join('')
  return `<table class="key"><thead><tr><th>#</th><th>chamber</th><th>dist</th><th class="r">ρ/θ</th><th class="r">r</th><th class="r">h</th><th>gate</th></tr></thead><tbody>${rows}</tbody></table>`
}
function districtKeyHtml() {
  return `<table class="key"><thead><tr><th></th><th>district</th><th></th><th class="r">ρ</th><th class="r">θ</th></tr></thead><tbody>${DISTRICTS.map((d) => `<tr><td class="n" style="color:${d.light};border-color:${d.light}">${d.id}</td><td>${esc(d.name)}</td><td><span class="sw" style="background:${d.light}"></span></td><td class="r">${f0(d.rho[0])}–${f0(d.rho[1])}</td><td class="r">${d.theta[0] === 0 && d.theta[1] === 360 ? 'all' : pad3(d.theta[0]) + '–' + pad3(d.theta[1] % 360)}</td></tr>`).join('')}</tbody></table>`
}
function gateKeyHtml() {
  return `<table class="key"><tbody>${GATES.map((g) => `<tr><td class="n gate">G${GATE_NO[g.id]}</td><td><b>${esc(g.name)}</b> — opens ${esc(g.opens)}.<br><span class="muted">Requires: ${esc(g.requires)}</span></td></tr>`).join('')}</tbody></table>`
}

// ───────────────────────────── sheet B: vertical cross-section ─────────────────────────────────────────
/** Section mapping: plot radius = k·(R_IN + 2·(r − R_IN)) — radial scale 2× the tangential scale at R_IN. */
const VEX = 2
function sectionProj(cx, cy, k) {
  const p = (r) => k * (R_IN + VEX * (r - R_IN))
  const f = (r, phi) => [cx + p(r) * Math.sin(phi), cy - p(r) * Math.cos(phi)]
  f.p = p
  f.cx = cx
  f.cy = cy
  f.k = k
  return f
}
/** Section angle (rad) of a unit direction: 0 at the plaza, + toward θ0, − toward θ180; off = metres off-plane. */
const secPhi = (d) => Math.atan2(dot(d, P.NORTH), dot(d, P.POLE))
const secOff = (d) => dot(d, P.EAST)
const phiOfChart = (c) => secPhi(dirOf(c))
function ringPath(sp, r0, r1, phi0, phi1, n = 60) {
  const a = [],
    b = []
  for (let i = 0; i <= n; i++) {
    const t = phi0 + ((phi1 - phi0) * i) / n
    a.push(sp(r1, t))
    b.push(sp(r0, t))
  }
  return pts2d(a.concat(b.reverse())) + 'Z'
}
const SURFACE = (() => {
  const n = 2880
  return Array.from({ length: n + 1 }, (_, i) => {
    const phi = -Math.PI + (2 * Math.PI * i) / n
    const d = [0, 1, 2].map((k) => P.POLE[k] * Math.cos(phi) + P.NORTH[k] * Math.sin(phi))
    return [phi, R_SURF + heightAtDir(d[0], d[1], d[2], 0.5, false)]
  })
})()
const HALL_FLOOR = R_SURF + caveBase() + TUBE[TUBE.length - 1][2]
function throatHelix() {
  // the spiral: from the hall's floor at the door side, down at `grade` round the axis to the plaza
  const drop = THROAT.grade * 2 * Math.PI * THROAT.helixR // per turn
  const turns = (HALL_FLOOR - R_IN) / drop
  const doorSide = Math.sign(secPhi(dirOfLocal(THROAT.door[0], THROAT.door[1]))) || -1
  const pts = []
  const N = Math.ceil(turns * 72)
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * turns * 2 * Math.PI
    const r = HALL_FLOOR - (a / (2 * Math.PI)) * drop
    const x = doorSide * THROAT.helixR * Math.cos(a) // in-plane offset (m), true
    const z = THROAT.helixR * Math.sin(a) // depth toward the viewer
    pts.push({ r, x, front: z >= 0 })
  }
  return { pts, turns, drop, doorSide }
}
function sheetB() {
  const W = 1560,
    H = 1180
  const cx = 560,
    cy = 600
  const k = 535 / (R_IN + VEX * (R_SURF + 9 - R_IN))
  const sp = sectionProj(cx, cy, k)
  const pl = placer(W, H)
  pl.box(1100, 0, 460, H) // the details column
  let s = svgOpen(W, H)
  const at = (r, phi) => sp(r, phi)
  // bodies: crust (rock), void, inner world (rock2)
  const surf = SURFACE.map(([phi, r]) => sp(r, phi))
  const ceilD = (() => {
    const pts = []
    for (let i = 0; i <= 720; i++) pts.push(sp(R_CEIL, -Math.PI + (2 * Math.PI * i) / 720))
    return pts
  })()
  s += `<path d="${pts2d(surf)}Z${pts2d(ceilD.slice().reverse())}Z" fill="url(#rock)" fill-rule="evenodd" stroke="none"/>`
  s += `<path d="${pts2d(surf)}Z" fill="none" stroke="${C.white}" stroke-width="1.4"/>`
  s += `<circle cx="${cx}" cy="${cy}" r="${f1(sp.p(R_CEIL))}" fill="#060c16" stroke="${C.line}" stroke-width="1.2"/>`
  // inner world body, with the Rift notched out on both sides
  const rift0 = RINGS.rift[0] / R_IN,
    rift1 = RINGS.rift[1] / R_IN
  const RIFT_FLOOR = 96
  {
    const pts = []
    const N = 1440
    for (let i = 0; i <= N; i++) {
      const phi = -Math.PI + (2 * Math.PI * i) / N
      const a = Math.abs(phi)
      const r = a > rift0 && a < rift1 ? RIFT_FLOOR : R_IN
      pts.push(sp(r, phi))
    }
    s += `<path d="${pts2d(pts)}Z" fill="url(#rock2)" stroke="${C.line}" stroke-width="1.4"/>`
  }
  // radius guides
  const radii = [
    [R_SURF, 'R_SURF', 'outer surface'],
    [HALL_FLOOR, '', 'research hall floor'],
    [R_CEIL, 'R_CEIL', 'crust underside — the ceiling'],
    [R_IN, 'R_IN', 'inner ground — the city'],
    [RIFT_FLOOR, '', 'the Rift floor'],
    [R_HEART, 'R_HEART', 'the Heart'],
  ]
  for (const [r] of radii) s += `<circle cx="${cx}" cy="${cy}" r="${f1(sp.p(r))}" fill="none" stroke="${C.line}" stroke-opacity="0.25" stroke-dasharray="2 4"/>`
  // radius scale on the left, at phi = −90°... drawn as ticks at the 9 o'clock line with labels outside
  {
    const yAxis = cy
    let lx = cx - sp.p(R_SURF + 9) - 14
    s += `<path d="M${f1(cx - sp.p(R_HEART))} ${yAxis}L${f1(cx - sp.p(R_SURF))} ${yAxis}" stroke="${C.dim}" stroke-width="0.8"/>`
    radii.forEach(([r, name, what], i) => {
      const x = cx - sp.p(r)
      s += `<path d="M${f1(x)} ${yAxis - 5}V${yAxis + 5}" stroke="${C.white}"/>`
      const ty = yAxis + 22 + (i % 2) * 13
      s += `<text x="${f1(x)}" y="${ty}" text-anchor="middle" font-size="9.5" fill="${C.white}" class="halo">${f1(r)}</text>`
    })
  }
  // the Great Rift: label each side; bridges at θ0 (in plane) and the south bridge projected
  for (const side of [1, -1]) {
    const mid = side * (rift0 + rift1) / 2
    const [x, y] = at(RIFT_FLOOR, mid)
    pl.disc(x, y, 6)
  }
  // grid of the section: phi ticks every 50 m of rho on both sides
  for (let rho = 50; rho < RHO_MAX; rho += 50)
    for (const side of [1, -1]) {
      const phi = (side * rho) / R_IN
      const [a, b] = at(R_IN, phi),
        [c, d] = at(R_IN - 4, phi)
      s += `<path d="M${f1(a)} ${f1(b)}L${f1(c)} ${f1(d)}" stroke="${C.line}" stroke-width="1"/>`
      const [tx, ty] = at(R_IN - 15, phi)
      s += `<text x="${f1(tx)}" y="${f1(ty + 3)}" text-anchor="middle" font-size="8.5" fill="${C.dim}">ρ${rho}</text>`
    }
  // Axis Pillar and the plaza
  s += `<path d="${ringPath(sp, R_IN, R_CEIL, -THROAT.pillarR / R_IN, THROAT.pillarR / R_IN, 4)}" fill="${C.white}" fill-opacity="0.18" stroke="${C.white}" stroke-width="1.2"/>`
  // the helix
  const hx = throatHelix()
  {
    const toS = (q) => {
      const phi = Math.atan2(q.x, q.r)
      return sp(Math.hypot(q.x, q.r), phi)
    }
    let back = '',
      front = ''
    for (let i = 1; i < hx.pts.length; i++) {
      const a = toS(hx.pts[i - 1]),
        b = toS(hx.pts[i])
      const seg = `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}`
      if (hx.pts[i].front) front += seg
      else back += seg
    }
    s += `<path d="${back}" stroke="${C.line}" stroke-width="1" stroke-dasharray="2 2" fill="none"/>`
    s += `<path d="${front}" stroke="${C.white}" stroke-width="1.8" fill="none"/>`
  }
  // the cave passage and hall (projected on the section), and the corridor from the door to the helix
  {
    const fl = [],
      cl = []
    for (const p of TUBE) {
      const d = dirOfLocal(p[0], p[1])
      const phi = secPhi(d)
      const r = R_SURF + caveBase() + p[2]
      fl.push(sp(r, phi))
      cl.push(sp(r + p[4], phi))
    }
    s += `<path d="${pts2d(cl.concat(fl.slice().reverse()))}Z" fill="#08111e" stroke="${C.white}" stroke-width="1"/>`
    const door = dirOfLocal(THROAT.door[0], THROAT.door[1])
    const a = sp(HALL_FLOOR, secPhi(door)),
      b = sp(HALL_FLOOR, hx.doorSide * THROAT.helixR / HALL_FLOOR)
    s += `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${C.white}" stroke-width="1.8"/>`
  }
  // chambers along the section (in plane: θ0/θ180; projected within ±30°, dashed)
  const TOL = 30
  const secItems = []
  for (const ch of CHAMBERS) {
    const off0 = Math.abs(dTheta(0, ch.theta)),
      off180 = Math.abs(dTheta(180, ch.theta))
    const off = Math.min(off0, off180)
    if (ch.key === 'heart') {
      // under the far pole, from R_HEART up h
      const half = ch.r / R_HEART
      s += `<path d="${ringPath(sp, R_HEART, R_HEART + ch.h, Math.PI - half, Math.PI + half, 30)}" fill="url(#hatchRed)" stroke="#ff2a3c" stroke-width="1.4"/>`
      continue
    }
    if (off > TOL) continue
    const phi = phiOfChart([ch.rho, ch.theta])
    const half = ch.r / R_IN
    const inPlane = off < 0.5
    s += `<path d="${ringPath(sp, R_IN, R_IN + ch.h, phi - half, phi + half, 20)}" fill="${districtOf(ch.district).light}" fill-opacity="${inPlane ? 0.16 : 0.05}" stroke="${districtOf(ch.district).light}" stroke-width="${inPlane ? 1.4 : 1}"${inPlane ? '' : ' stroke-dasharray="4 3"'}/>`
    secItems.push({ ch, phi, rTop: R_IN + ch.h, inPlane, off })
  }
  // landmarks near the plane (ground ones), the Suspended City from the ceiling
  for (const lm of LANDMARKS) {
    const off = Math.min(Math.abs(dTheta(0, lm.theta)), Math.abs(dTheta(180, lm.theta)))
    if (lm.key === 'suspended' && off <= TOL) {
      const phi = phiOfChart([lm.rho, lm.theta])
      const half = lm.r / R_IN
      const depth = (R_CEIL - R_IN) / 3 // not in the plan: schematic
      // an inverted skyline: towers of varied depth under a deck at the ceiling
      let d = ''
      const n = 9
      for (let i = 0; i < n; i++) {
        const a0 = phi - half + (2 * half * i) / n,
          a1 = a0 + (2 * half) / n * 0.8
        const dep = depth * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + 0.6)))
        d += ringPath(sp, R_CEIL - dep, R_CEIL, a0, a1, 3)
      }
      s += `<path d="${d}" fill="${C.violet}" fill-opacity="0.12" stroke="${C.violet}" stroke-width="1" stroke-dasharray="4 2"/>`
      secItems.push({ lm, phi, rTop: R_CEIL - depth, ceiling: true, off })
    }
  }
  // skyhooks within tolerance (ground to ceiling)
  for (const sh of SKYHOOK_LIST) {
    const off = Math.min(Math.abs(dTheta(0, sh.c[1])), Math.abs(dTheta(180, sh.c[1])))
    if (off > TOL) continue
    const phi = phiOfChart(sh.c)
    const a = sp(R_IN, phi),
      b = sp(R_CEIL, phi)
    s += `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${C.line}" stroke-width="2" stroke-dasharray="6 3"/>`
    secItems.push({ sh, phi, rTop: R_CEIL - 10, off })
  }
  // the bridges in/near the plane
  for (const road of ROADS.filter((r) => r.kind === 'bridge')) {
    const off = Math.min(Math.abs(dTheta(0, road.path[0][1])), Math.abs(dTheta(180, road.path[0][1])))
    if (off > TOL) continue
    const a = sp(R_IN, phiOfChart(road.path[0])),
      b = sp(R_IN, phiOfChart(road.path[1]))
    s += `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${C.white}" stroke-width="2.2"${off > 0.5 ? ' stroke-dasharray="5 3"' : ''}/>`
  }
  // the Last Descent: from the inner ground at the far pole down to the Heart's roof (width schematic)
  {
    const heart = CHAMBERS.find((c) => c.key === 'heart')
    const w = (ROADS.find((r) => r.key === 'deep-in')?.w || 10) / 2 / R_IN
    s += `<path d="${ringPath(sp, R_HEART + heart.h, R_IN, Math.PI - w, Math.PI + w, 4)}" fill="#08111e" stroke="#ff2a3c" stroke-width="1.2" stroke-dasharray="4 2"/>`
  }
  // the deep ring & other roads crossing the plane: small ticks at the ground
  for (const road of ROADS.filter((r) => r.ring != null)) {
    for (const side of [1, -1]) {
      const phi = (side * road.ring) / R_IN
      const [x, y] = at(R_IN + 1.5, phi)
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="2.4" fill="${ROAD_STYLE[road.kind].color}"/>`
      pl.disc(x, y, 4)
    }
  }
  // ── labels ──
  let lab = ''
  // radii labels on the left axis
  lab += `<text x="${f1(cx - sp.p(R_SURF) - 6)}" y="${cy - 10}" text-anchor="end" font-size="9" fill="${C.dim}">r (m) ←</text>`
  // section items
  for (const it of secItems) {
    const [x, y] = at(it.rTop + 2, it.phi)
    const pref = Math.atan2(y - cy, x - cx) / DEG
    if (it.ch) lab += pl.place(x, y, `${it.ch.n} ${short(it.ch.name)} · h${it.ch.h}${it.inPlane ? '' : ` (proj. ${f0(it.off)}°)`}`, { ar: 3, size: 9.5, color: districtOf(it.ch.district).light, pref })
    else if (it.lm) lab += pl.place(x, y, `${it.lm.name} (hangs from the ceiling; depth schematic)`, { ar: 3, size: 9.5, color: C.violet, pref: pref + 180 })
    else if (it.sh) lab += pl.place(x, y, `${it.sh.id} (proj. ${f0(it.off)}°)`, { ar: 3, size: 9, color: C.line, pref })
  }
  // named zones along the inner ground: one walk round the whole great circle, names as arcs in the rock
  {
    const zoneAt = (phi) => {
      const rho = Math.min(Math.abs(phi) * R_IN, RHO_MAX)
      const c = [rho, phi >= 0 ? 0 : 180]
      if (rho > RINGS.rift[0] && rho < RINGS.rift[1]) return 'RIFT'
      return districtAt(c)?.id || '-'
    }
    const segs = []
    const N = 1440
    for (let i = 0; i <= N; i++) {
      const phi = -Math.PI + (2 * Math.PI * i) / N
      const z = zoneAt(phi)
      if (!segs.length || segs[segs.length - 1].z !== z) segs.push({ z, a: phi, b: phi })
      else segs[segs.length - 1].b = phi
    }
    // the far pole's district wraps round ±π: join its two ends
    if (segs.length > 1 && segs[0].z === segs[segs.length - 1].z) {
      segs[0].a = segs[segs.length - 1].a - 2 * Math.PI
      segs.pop()
    }
    const pseudo = { cx, cy, S: 1 }
    const rText = R_IN - 6
    for (const g of segs) {
      if (g.z === '-') continue
      const name = g.z === 'RIFT' ? ['GREAT RIFT', 'RIFT'] : (() => {
        const d = districtOf(g.z)
        return [d.name.toUpperCase(), d.name.toUpperCase().replace(/ DISTRICT$/, ''), d.id]
      })()
      const col = g.z === 'RIFT' ? C.white : districtOf(g.z).light
      const avail = (g.b - g.a) * sp.p(rText) - 6
      const fit = name.find((n) => n.length * (9 * 0.62 + 1.5) < avail)
      if (!fit) continue
      lab += arcText(pseudo, sp.p(rText), ((g.a + g.b) / 2) / DEG, fit, 9, col)
      {
        const half = (fit.length * (9 * 0.62 + 1.5)) / 2 / sp.p(rText)
        const m = (g.a + g.b) / 2
        for (let q = -half; q <= half; q += 0.02) pl.disc(...at(rText, m + q), 6)
      }
      // boundary ticks between zones
      for (const e of [g.a, g.b]) {
        const [x1, y1] = at(R_IN, e),
          [x2, y2] = at(R_IN - 10, e)
        lab += `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${col}" stroke-opacity="0.6" stroke-width="0.8"/>`
      }
    }
  }
  const named = [
    [R_SURF + 4, 0.9, 'OUTER SURFACE (heightfield, carved)'],
    [(R_SURF + R_CEIL) / 2, -1.4, 'THE CRUST'],
    [(R_CEIL + R_IN) / 2, 2.05, 'THE VOID — the Infinite Cavern'],
    [(R_CEIL + R_IN) / 2, -2.05, 'THE VOID'],
    [R_IN - 44, 0.35, 'INNER WORLD (rock)'],
  ]
  for (const [r, phi, t] of named) {
    const [x, y] = at(r, phi)
    lab += pl.place(x, y, t, { ar: 0, size: 10, color: C.white, weight: 700, pref: 0, dists: [0, 8, 16] })
  }
  for (const side of [1, -1]) {
    const [x, y] = at(R_IN + 2, (side * (rift0 + rift1)) / 2)
    lab += pl.place(x, y, `GREAT RIFT · floor r ${RIFT_FLOOR}`, { ar: 4, size: 9.5, color: C.white, pref: side > 0 ? -20 : 200 })
  }
  // the Throat, cave & crater callouts
  {
    const craterPhi = secPhi(CAVE_UP)
    const [x, y] = at(R_SURF + 2, craterPhi)
    lab += pl.place(x, y, 'the crater & cave mouth', { ar: 4, size: 9.5, color: C.white, pref: -120 })
    const hall = TUBE[Math.round((HALL.i0 + HALL.i1) / 2)]
    const [hx2, hy2] = at(R_SURF + caveBase() + hall[2] + 3, secPhi(dirOfLocal(hall[0], hall[1])))
    lab += pl.place(hx2, hy2, `research hall (floor r ${f1(HALL_FLOOR)})`, { ar: 3, size: 9.5, color: C.white, pref: -150 })
    const [tx, ty] = at((R_CEIL + HALL_FLOOR) / 2, 0.06)
    lab += pl.place(tx, ty, `THE THROAT — ${f1(hx.turns)} turns, r ${THROAT.helixR} m, grade ${THROAT.grade}`, { ar: 4, size: 9.5, color: C.white, pref: -20 })
    const [px, py] = at((R_CEIL + R_IN) / 2, 0.02)
    lab += pl.place(px, py, `Axis Pillar r ${THROAT.pillarR}`, { ar: 4, size: 9.5, color: C.white, pref: 20 })
    const [ax2, ay2] = at(R_IN, 0)
    lab += pl.place(ax2, ay2, 'ARRIVAL PLAZA', { ar: 4, size: 9.5, color: C.white, weight: 700, pref: 160 })
    const [lx, ly] = at((R_IN + R_HEART + 30) / 2, Math.PI)
    lab += pl.place(lx, ly, 'THE LAST DESCENT (width schematic)', { ar: 6, size: 9.5, color: '#ff6b78', pref: 0 })
    const [hx3, hy3] = at(R_HEART + 4, Math.PI)
    lab += pl.place(hx3, hy3, `20 THE HEART · r ${R_HEART}, h ${CHAMBERS.find((c) => c.key === 'heart').h}`, { ar: 6, size: 9.5, color: '#ff6b78', weight: 700, pref: 180 })
    const [fx, fy] = at(R_IN + 3, Math.PI - 0.12)
    lab += pl.place(fx, fy, 'FAR POLE ρ ' + f1(RHO_MAX), { ar: 3, size: 9.5, color: C.white, pref: 30 })
  }
  // side labels: θ0 / θ180 directions, in the top corners
  lab += `<text x="${cx + 500}" y="40" text-anchor="end" font-size="12" font-weight="700" fill="${C.white}">θ 000° →</text><text x="${cx + 500}" y="54" text-anchor="end" font-size="9" fill="${C.dim}">toward the Command District</text>`
  lab += `<text x="${cx - 500}" y="40" font-size="12" font-weight="700" fill="${C.white}">← θ 180°</text><text x="${cx - 500}" y="54" font-size="9" fill="${C.dim}">toward the cave</text>`
  s += lab
  // ── detail 1: the Throat, true scale ──
  s += throatDetail(1110, 40, 420, 330)
  s += heartDetail(1110, 430, 420, 300)
  s += sectionNotes(1110, 780, 420)
  s += '</svg>'
  return sheet(
    'b',
    `<div class="sheet-body">${s}</div>` +
      titleBlock('B-01', 'VERTICAL CROSS-SECTION — THE θ 000°/180° GREAT CIRCLE', `radial ×${VEX} (vs. tangential at R_IN)<br>details: true scale`, `projected items within ±${TOL}° of the plane shown dashed`, false)
  )
}
const short = (name) => name.split(' — ')[0]
/** True-scale detail of the Throat (Cartesian in the section plane: x along θ0, y = radius). */
function throatDetail(X, Y, W, H) {
  const hx = throatHelix()
  const xs = [-150, 45],
    ys = [R_IN - 14, R_SURF + 12]
  const k = Math.min(W / (xs[1] - xs[0]), (H - 30) / (ys[1] - ys[0]))
  const ox = X + (W - (xs[1] - xs[0]) * k) / 2
  const T = (x, y) => [ox + (x - xs[0]) * k, Y + 26 + (ys[1] - y) * k]
  const fromPolar = (r, phi) => T(r * Math.sin(phi), r * Math.cos(phi))
  let s = `<g><rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="${C.bg}" stroke="${C.line}" stroke-width="1"/>`
  s += `<text x="${X + 10}" y="${Y + 16}" font-size="11" font-weight="700" fill="${C.white}">DETAIL 1 · THE THROAT — TRUE SCALE</text>`
  s += `<clipPath id="clipT"><rect x="${X + 1}" y="${Y + 22}" width="${W - 2}" height="${H - 23}"/></clipPath><g clip-path="url(#clipT)">`
  // crust
  const phiMin = Math.asin(xs[0] / R_SURF) - 0.05,
    phiMax = Math.asin(xs[1] / R_SURF) + 0.05
  const surf = SURFACE.filter(([p]) => p > phiMin && p < phiMax).map(([p, r]) => fromPolar(r, p))
  const ceil = []
  for (let p = phiMax; p >= phiMin; p -= 0.002) ceil.push(fromPolar(R_CEIL, p))
  s += `<path d="${pts2d(surf.concat(ceil))}Z" fill="url(#rock)" stroke="none"/><path d="${pts2d(surf)}" fill="none" stroke="${C.white}" stroke-width="1.2"/><path d="${pts2d(ceil)}" fill="none" stroke="${C.line}" stroke-width="1"/>`
  const ground = []
  for (let p = phiMin; p <= phiMax; p += 0.002) ground.push(fromPolar(R_IN, p))
  const below = []
  for (let p = phiMax; p >= phiMin; p -= 0.01) below.push(fromPolar(R_IN - 30, p))
  s += `<path d="${pts2d(ground.concat(below))}Z" fill="url(#rock2)" stroke="${C.line}" stroke-width="1.2"/>`
  // tube
  const fl = [],
    cl = []
  for (const p of TUBE) {
    const d = dirOfLocal(p[0], p[1])
    const phi = secPhi(d)
    const r = R_SURF + caveBase() + p[2]
    fl.push(fromPolar(r, phi))
    cl.push(fromPolar(r + p[4], phi))
  }
  s += `<path d="${pts2d(cl.concat(fl.slice().reverse()))}Z" fill="#08111e" stroke="${C.white}" stroke-width="1"/>`
  // pillar
  s += `<path d="M${T(-THROAT.pillarR, R_CEIL).map(f1).join(' ')}L${T(-THROAT.pillarR, R_IN).map(f1).join(' ')}L${T(THROAT.pillarR, R_IN).map(f1).join(' ')}L${T(THROAT.pillarR, R_CEIL).map(f1).join(' ')}Z" fill="${C.white}" fill-opacity="0.18" stroke="${C.white}"/>`
  // helix (true)
  let back = '',
    front = ''
  for (let i = 1; i < hx.pts.length; i++) {
    const a = T(hx.pts[i - 1].x, hx.pts[i - 1].r),
      b = T(hx.pts[i].x, hx.pts[i].r)
    const seg = `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}`
    if (hx.pts[i].front) front += seg
    else back += seg
  }
  s += `<path d="${back}" stroke="${C.line}" stroke-dasharray="2 2" fill="none"/><path d="${front}" stroke="${C.white}" stroke-width="1.8" fill="none"/>`
  const door = dirOfLocal(THROAT.door[0], THROAT.door[1])
  const dphi = secPhi(door)
  s += `<path d="M${fromPolar(HALL_FLOOR, dphi).map(f1).join(' ')}L${T(hx.doorSide * THROAT.helixR, HALL_FLOOR).map(f1).join(' ')}" stroke="${C.white}" stroke-width="1.8"/>`
  // axis
  s += `<path d="M${T(0, R_SURF + 8).map(f1).join(' ')}L${T(0, R_IN - 6).map(f1).join(' ')}" stroke="${C.amber}" stroke-dasharray="10 3 2 3" stroke-width="0.8"/>`
  s += '</g>'
  // dims & labels
  const lab = (x, y, t, anchor = 'start', col = C.white) => `<text x="${f1(x)}" y="${f1(y)}" font-size="9" fill="${col}" text-anchor="${anchor}" class="halo">${esc(t)}</text>`
  const hallMid = TUBE[Math.round((HALL.i0 + HALL.i1) / 2)]
  const hp = fromPolar(R_SURF + caveBase() + hallMid[2] + hallMid[4] / 2, secPhi(dirOfLocal(hallMid[0], hallMid[1])))
  s += lab(hp[0], hp[1] + 3, 'research hall', 'middle')
  const cp = fromPolar(R_SURF + 3, secPhi(CAVE_UP))
  s += lab(cp[0], cp[1] - 12, `crater (r ${CRATER.r}, ${CRATER.depth} m deep)`, 'middle')
  const ap = T(0, R_SURF + 6)
  s += lab(ap[0] - 4, ap[1], 'Throat axis = chart pole', 'end', C.amber)
  const dp = T(hx.doorSide * THROAT.helixR - 2, HALL_FLOOR + 3)
  s += lab(dp[0], dp[1] - 4, 'door', 'end')
  // dimension: crust thickness and the void
  const dim = (x, r0, r1, t) => {
    const a = fromPolar(r0, Math.asin(x / r0)),
      b = fromPolar(r1, Math.asin(x / r1))
    return `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${C.line}" stroke-width="0.8" marker-start="url(#dim)" marker-end="url(#dim)"/>` + lab(a[0] + 4, (a[1] + b[1]) / 2 + 3, t, 'start', C.line)
  }
  s += dim(30, R_CEIL, R_IN, `void ${f1(R_CEIL - R_IN)} m`)
  s += dim(30, HALL_FLOOR, R_CEIL, `${f1(HALL_FLOOR - R_CEIL)}`)
  const g = fromPolar(R_IN, Math.asin(-45 / R_IN))
  s += lab(g[0], g[1] - 5, `inner ground r ${R_IN}`, 'end', C.line)
  const c2 = fromPolar(R_CEIL, Math.asin(-95 / R_CEIL))
  s += lab(c2[0], c2[1] + 12, `ceiling r ${f1(R_CEIL)}`, 'start', C.line)
  // scale bar
  const sb = T(xs[1] - 60, R_IN - 5)
  s += scaleBar(sb[0], sb[1] - 10, k, 50, 'm')
  s += '</g>'
  return s
}
function heartDetail(X, Y, W, H) {
  const heart = CHAMBERS.find((c) => c.key === 'heart')
  const xs = [-60, 60],
    ys = [R_HEART - 8, R_IN + 14]
  const k = Math.min(W / (xs[1] - xs[0]), (H - 30) / (ys[1] - ys[0]))
  const ox = X + (W - (xs[1] - xs[0]) * k) / 2
  // drawn upright: "up" = toward the far pole's ground (away from the centre)
  const T = (x, y) => [ox + (x - xs[0]) * k, Y + 26 + (ys[1] - y) * k]
  const fromPolar = (r, a) => T(r * Math.sin(a), r * Math.cos(a))
  let s = `<g><rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="${C.bg}" stroke="${C.line}" stroke-width="1"/>`
  s += `<text x="${X + 10}" y="${Y + 16}" font-size="11" font-weight="700" fill="${C.white}">DETAIL 2 · THE LAST DESCENT — TRUE SCALE</text>`
  s += `<clipPath id="clipH"><rect x="${X + 1}" y="${Y + 22}" width="${W - 2}" height="${H - 23}"/></clipPath><g clip-path="url(#clipH)">`
  const ground = [],
    deep = []
  for (let a = -0.7; a <= 0.7; a += 0.005) ground.push(fromPolar(R_IN, a))
  for (let a = 0.7; a >= -0.7; a -= 0.01) deep.push(fromPolar(R_HEART - 30, a))
  s += `<path d="${pts2d(ground.concat(deep))}Z" fill="url(#rock2)" stroke="${C.line}" stroke-width="1.2"/>`
  const half = heart.r / R_HEART
  const ch = []
  for (let a = -half; a <= half + 1e-9; a += half / 20) ch.push(fromPolar(R_HEART + heart.h, a))
  for (let a = half; a >= -half - 1e-9; a -= half / 20) ch.push(fromPolar(R_HEART, a))
  s += `<path d="${pts2d(ch)}Z" fill="url(#hatchRed)" stroke="#ff2a3c" stroke-width="1.4"/>`
  const w = (ROADS.find((r) => r.key === 'deep-in')?.w || 10) / 2
  s += `<path d="M${T(-w, R_IN).map(f1).join(' ')}L${T(-w, R_HEART + heart.h).map(f1).join(' ')}L${T(w, R_HEART + heart.h).map(f1).join(' ')}L${T(w, R_IN).map(f1).join(' ')}" fill="#08111e" stroke="#ff2a3c" stroke-dasharray="4 2"/>`
  s += '</g>'
  const lab = (x, y, t, anchor = 'start', col = C.white) => `<text x="${f1(x)}" y="${f1(y)}" font-size="9" fill="${col}" text-anchor="${anchor}" class="halo">${esc(t)}</text>`
  const a = T(w + 3, (R_IN + R_HEART + heart.h) / 2)
  s += lab(a[0], a[1], `Last Descent: ${f1(R_IN - R_HEART - heart.h)} m (width schematic)`, 'start', '#ff6b78')
  const b = T(0, R_HEART + heart.h / 2)
  s += lab(b[0], b[1] + 3, `20 · THE HEART  r ${heart.r} · h ${heart.h}`, 'middle', C.white)
  const g = T(xs[0] + 3, R_IN + 2)
  s += lab(g[0], g[1] - 2, `inner ground r ${R_IN} at the far pole (ρ ${f1(RHO_MAX)})`, 'start', C.line)
  const hh = T(xs[0] + 3, R_HEART - 2)
  s += lab(hh[0], hh[1] + 9, `R_HEART ${R_HEART}`, 'start', C.line)
  const sb = T(xs[1] - 30, R_HEART - 4)
  s += scaleBar(sb[0] - 10, sb[1] - 12, k, 20, 'm')
  s += '</g>'
  return s
}
function sectionNotes(X, Y, W) {
  const lines = [
    'NOTES',
    `1. Section through the θ 000°/180° great circle; up = the plaza.`,
    `2. Radial scale ×${VEX} the tangential scale at R_IN (${R_IN} m):`,
    `   plot radius = k·(R_IN + ${VEX}·(r − R_IN)). Radii labelled true.`,
    `3. Chambers drawn from the ground up to h, ±r wide;`,
    `   those off the plane (≤30°) dashed, “proj.”.`,
    `4. Surface profile sampled from terrain/heightfield.ts`,
    `   (uncarved) along the same great circle.`,
    `5. Throat helix: ${THROAT.helixR} m radius, grade ${THROAT.grade}; front`,
    `   half solid, back half dashed. Turning sense assumed.`,
    `6. The Suspended City's depth and the Last Descent's`,
    `   width are not in the plan: drawn schematically.`,
  ]
  return lines.map((t, i) => `<text x="${X}" y="${Y + i * 15}" font-size="${i ? 10 : 11}" font-weight="${i ? 400 : 700}" fill="${i ? C.white : C.line}" xml:space="preserve">${esc(t)}</text>`).join('')
}

// ───────────────────────────── sheet C: districts ──────────────────────────────────────────────────────
function districtPanel(d) {
  const W = 470,
    H = 380
  // bounding box of the district at S = 1, centred on the plaza
  const base = projector(0, 0, 1)
  const sc = sectorChart(d, 1)
  let pts
  if (!sc) {
    const r = d.rho[1]
    pts = [[-r, -r], [r, r]]
  } else pts = sc.map(base)
  // include the chambers of the district in the box
  for (const ch of CHAMBERS.filter((c) => c.district === d.id && c.rho + c.r < RHO_MAX)) for (const p of footprint([ch.rho, ch.theta], ch.r, 24)) pts.push(base(p))
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys)
  const S = Math.min((W - 60) / (x1 - x0), (H - 50) / (y1 - y0))
  const pr = projector(W / 2 - ((x0 + x1) / 2) * S, H / 2 - ((y0 + y1) / 2) * S, S)
  const { L, pl } = drawPlan(pr, W, H, { highlight: d.id, heartBadgeAt: d.id === 'K' ? 0 : undefined, bandOpacity: 0.12 })
  let lab = ''
  for (const lm of LANDMARKS) {
    if (['void', 'pillar', 'heart'].includes(lm.key)) continue
    const at = [lm.rho, lm.theta]
    const own = inDistrict(at, d) || (districtAt(at)?.id === d.id)
    if (!own) continue
    const [x, y] = pr(at)
    lab += pl.place(x, y, lm.name, { ar: 6, size: 10, color: lm.key === 'suspended' ? C.violet : C.white, pref: -60 })
  }
  for (const g of GATES) {
    if (!g.trigger) continue
    const at = [g.trigger.rho, g.trigger.theta]
    if (!(inDistrict(at, d) || districtAt(at)?.id === d.id)) continue
    const [x, y] = pr(at)
    if (x < 0 || y < 0 || x > W || y > H) continue
    lab += pl.place(x + 11, y - 11, `G${GATE_NO[g.id]} ${g.name}`, { ar: 7, size: 9.5, color: C.amber, pref: -30 })
  }
  // road names that run in this district (label at the sample nearest the panel centre)
  const seen = new Set()
  for (const road of ROADS) {
    const smp = roadSamples(road, 3).filter((p) => inDistrict(p, d))
    if (!smp.length || seen.has(road.key)) continue
    seen.add(road.key)
    const p = smp[Math.floor(smp.length / 2)]
    const [x, y] = pr(p)
    if (x < 10 || y < 10 || x > W - 10 || y > H - 10) continue
    lab += pl.place(x, y, ROAD_NO[road.key], { ar: 2, size: 8.5, color: ROAD_STYLE[road.kind].color, pref: 20, dists: [2, 6, 12, 20] })
  }
  if (d.id === 'A' || d.id === 'B') {
    const [x, y] = pr([0, 0])
    lab += pl.place(x, y, 'Axis Pillar', { ar: 8, size: 9.5, pref: 160 })
  }
  // chart ticks on the visible part: the district's bounding rho circles labelled
  let tick = ''
  for (const r of [d.rho[0], d.rho[1]]) {
    if (r <= 0) continue
    const t = sc ? d.theta[0] : 45
    const [x, y] = pr([r, t])
    tick += `<text x="${f1(x)}" y="${f1(y - 3)}" font-size="8.5" fill="${C.dim}" class="halo" text-anchor="middle">ρ${f0(r)}</text>`
  }
  if (sc)
    for (const t of d.theta) {
      const [x, y] = pr([d.rho[1] + 8 / S * 2, t])
      tick += `<text x="${f1(x)}" y="${f1(y + 3)}" font-size="8.5" fill="${C.dim}" class="halo" text-anchor="middle">${pad3(t % 360)}°</text>`
    }
  // a north arrow (bearing 0 is always up)
  const svg = svgOpen(W, H, `class="map panel"`) + `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="${C.faint}"/>` + joinLayers(L) + tick + lab + scaleBar(12, H - 26, S, niceLen(80 / S), 'm (ρ)') + `<g transform="translate(${W - 26} 28) scale(0.7)"><path d="M0 -20L6 10L0 5L-6 10Z" fill="${C.white}"/><text y="22" text-anchor="middle" font-size="9" fill="${C.white}">θ0</text></g></svg>`
  const chs = CHAMBERS.filter((c) => c.district === d.id)
  const lms = LANDMARKS.filter((l) => !['void', 'pillar'].includes(l.key) && (districtAt([l.rho, l.theta])?.id === d.id || (l.key === 'void' && d.id === 'A')))
  const roads = [...seen].map((k) => ROADS.find((r) => r.key === k))
  return `<div class="dpanel" style="--dl:${d.light}">
  <div class="dhead"><span class="did">${d.id}</span><div><b>${esc(d.name.toUpperCase())}</b><i>ρ ${f0(d.rho[0])}–${f0(d.rho[1])} m · θ ${d.theta[0] === 0 && d.theta[1] === 360 ? 'all round' : pad3(d.theta[0]) + '°→' + pad3(d.theta[1] % 360) + '°'}</i></div><span class="sw" title="light colour" style="background:${d.light}"></span><code>${d.light}</code></div>
  ${svg}
  <p class="role">${esc(d.role)}</p>
  <div class="dlist">${chs.length ? `<div><span>CHAMBERS</span>${chs.map((c) => `<em>${c.n}</em> ${esc(short(c.name))}${c.gate ? ` <u>G${GATE_NO[c.gate]}</u>` : ''}`).join('<br>')}</div>` : '<div><span>CHAMBERS</span>—</div>'}
  <div><span>LANDMARKS</span>${lms.length ? lms.map((l) => esc(l.name)).join('<br>') : '—'}</div>
  <div><span>ROADS (see E-01)</span>${roads.length ? (roads.length <= 6 ? roads.map((r) => `${ROAD_NO[r.key]} ${esc(short(r.name).replace(/ \(.*\)$/, ''))}`).join('<br>') : roads.map((r) => `<b style="color:${ROAD_STYLE[r.kind].color}">${ROAD_NO[r.key]}</b>`).join(' · ')) : '—'}</div></div>
</div>`
}
const niceLen = (m) => {
  for (const v of [5, 10, 20, 25, 50, 100]) if (v >= m) return v
  return 100
}
function sheetC() {
  const order = ['A', 'B', 'C', 'J', 'D', 'L', 'E', 'H', 'I', 'F', 'G', 'K']
  const panels = order.map((id) => districtPanel(districtOf(id))).join('')
  return sheet('c', `<div class="sheet-body"><div class="dgrid">${panels}</div></div>` + titleBlock('C-01', 'DISTRICT SHEETS — TWELVE DISTRICTS', 'per panel (bar)', 'each panel: the master projection, zoomed to the district; others greyed'))
}

// ───────────────────────────── sheet D: chambers ──────────────────────────────────────────────────────
const CARD_S = 2.4 // px per metre, every card
function chamberCard(ch) {
  const d = districtOf(ch.district)
  const W = 360,
    H = 212
  const maxR = Math.max(...CHAMBERS.map((c) => c.r))
  const pcx = 80,
    pcy = 102
  const R = ch.r * CARD_S
  // door toward the plaza at the bottom of the plan (bearing to the plaza = θ+180 at the chamber)
  const doorW = 10 // m (the brief: ~10 m wide, facing the plaza)
  const gapA = Math.asin(Math.min(1, doorW / 2 / ch.r))
  const doorAt = ch.faces === 'out' ? -Math.PI / 2 : Math.PI / 2 // screen angle (down = toward the plaza)
  const arc = (r, a0, a1) => {
    const p = (a) => [pcx + r * Math.cos(a), pcy + r * Math.sin(a)]
    const [x0, y0] = p(a0),
      [x1, y1] = p(a1)
    return `M${f1(x0)} ${f1(y0)}A${f1(r)} ${f1(r)} 0 1 1 ${f1(x1)} ${f1(y1)}`
  }
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">`
  // plan
  s += `<circle cx="${pcx}" cy="${pcy}" r="${f1(R + 3)}" fill="url(#rock2)" stroke="none"/>`
  s += `<circle cx="${pcx}" cy="${pcy}" r="${f1(R)}" fill="${C.bg}"/>`
  s += `<path d="${arc(R, doorAt + gapA, doorAt - gapA + 2 * Math.PI)}" fill="none" stroke="${d.light}" stroke-width="2.2"/>`
  s += `<path d="${arc(R + 3, doorAt + gapA * 0.97, doorAt - gapA * 0.97 + 2 * Math.PI)}" fill="none" stroke="${d.light}" stroke-width="0.8"/>`
  // inner platform rings (schematic: a gallery ring at 0.72 r, the central platform at 0.38 r)
  s += `<circle cx="${pcx}" cy="${pcy}" r="${f1(R * 0.72)}" fill="none" stroke="${C.line}" stroke-width="0.9" stroke-dasharray="4 2"/>`
  s += `<circle cx="${pcx}" cy="${pcy}" r="${f1(R * 0.38)}" fill="${d.light}" fill-opacity="0.12" stroke="${C.line}" stroke-width="1.1"/>`
  s += `<path d="M${pcx - 4} ${pcy}h8M${pcx} ${pcy - 4}v8" stroke="${C.white}" stroke-width="0.8"/>`
  // the approach: a ramp from the door to the gallery
  const dy = Math.sin(doorAt)
  s += `<path d="M${f1(pcx - (doorW / 2) * CARD_S * 0.8)} ${f1(pcy + dy * R * 0.72)}V${f1(pcy + dy * (R + 14))}M${f1(pcx + (doorW / 2) * CARD_S * 0.8)} ${f1(pcy + dy * R * 0.72)}V${f1(pcy + dy * (R + 14))}" stroke="${C.dim}" stroke-width="0.8"/>`
  s += `<path d="M${pcx} ${f1(pcy + dy * (R + 18))}V${f1(pcy + dy * (R + 5))}" stroke="${C.amber}" stroke-width="1" marker-end="url(#arrow)"/>`
  s += `<text x="4" y="${H - 4}" font-size="8" fill="${C.amber}">▲ door ${doorW} m; plaza at ${pad3(wrap(ch.theta + 180))}°</text>`
  // dimension: diameter
  s += `<path d="M${f1(pcx - R)} ${f1(pcy - R - 8)}H${f1(pcx + R)}" stroke="${C.line}" stroke-width="0.7" marker-start="url(#dim)" marker-end="url(#dim)"/><text x="${pcx}" y="${f1(pcy - R - 11)}" font-size="8.5" text-anchor="middle" fill="${C.line}">Ø ${2 * ch.r} m</text>`
  // section elevation, same scale
  const ex = 178,
    gy = 182
  const hw = R
  const hh = ch.h * CARD_S
  const ecx = ex + 72
  const doorH = Math.min(ch.h * 0.3, 10) * CARD_S
  s += `<path d="M${ex - 6} ${gy}H${W - 4}" stroke="${C.line}" stroke-width="1"/>`
  s += `<rect x="${ex - 6}" y="${gy}" width="${W - ex + 2}" height="8" fill="url(#rock2)"/>`
  s += `<path d="M${f1(ecx - hw)} ${gy}V${f1(gy - hh + Math.min(hw, hh) * 0.25)}Q${f1(ecx - hw)} ${f1(gy - hh)} ${f1(ecx - hw * 0.6)} ${f1(gy - hh)}H${f1(ecx + hw * 0.6)}Q${f1(ecx + hw)} ${f1(gy - hh)} ${f1(ecx + hw)} ${f1(gy - hh + Math.min(hw, hh) * 0.25)}V${f1(gy - doorH)}M${f1(ecx + hw)} ${gy}v-2" fill="none" stroke="${d.light}" stroke-width="2"/>`
  s += `<path d="M${f1(ecx - hw * 0.72)} ${f1(gy - hh * 0.4)}H${f1(ecx + hw * 0.72)}" stroke="${C.line}" stroke-dasharray="4 2" stroke-width="0.9"/>`
  s += `<rect x="${f1(ecx - hw * 0.38)}" y="${f1(gy - hh * 0.12)}" width="${f1(hw * 0.76)}" height="${f1(hh * 0.12)}" fill="${d.light}" fill-opacity="0.15" stroke="${C.line}"/>`
  s += `<path d="M${f1(ecx + hw + 12)} ${gy}V${f1(gy - hh)}" stroke="${C.line}" stroke-width="0.7" marker-start="url(#dim)" marker-end="url(#dim)"/><text x="${f1(ecx + hw + 7)}" y="${f1(gy - hh - 4)}" font-size="9" text-anchor="middle" fill="${C.line}">h ${ch.h}</text>`
  s += `<path d="M${f1(ecx + hw)} ${f1(gy - doorH)}v${f1(doorH)}" stroke="${C.amber}" stroke-width="2"/>`
  s += `<text x="${ex - 6}" y="10" font-size="8" fill="${C.dim}">SECTION A–A (door right)</text><text x="4" y="10" font-size="8" fill="${C.dim}">PLAN (plaza down)</text>`
  // void clearance
  const clearTop = (ch.key === 'heart' ? R_IN - R_HEART : R_CEIL - R_IN) * CARD_S
  if (gy - clearTop > 6) s += `<path d="M${ex - 6} ${f1(gy - clearTop)}H${W - 4}" stroke="${C.faint}" stroke-dasharray="6 3"/><text x="${ex - 4}" y="${f1(gy - clearTop - 3)}" font-size="7.5" fill="${C.dim}">${ch.key === 'heart' ? 'inner ground' : 'ceiling'} +${f1(clearTop / CARD_S)}</text>`
  else s += `<text x="${ex - 8}" y="10" font-size="7.5" fill="${C.dim}">${ch.key === 'heart' ? 'inner ground' : 'ceiling'} +${f1(clearTop / CARD_S)} m (off card)</text>`
  s += '</svg>'
  void maxR
  const g = ch.gate ? GATES.find((x) => x.id === ch.gate) : null
  return `<div class="card" style="--dl:${d.light}">
  <div class="chead"><span class="cno">${String(ch.n).padStart(2, '0')}</span><div><b>${esc(ch.name)}</b><i><span style="color:${d.light}">${d.id} · ${esc(d.name)}</span></i></div></div>
  ${s}
  <table class="spec"><tr><td>chart</td><td>ρ ${f1(ch.rho)} m · θ ${pad3(ch.theta)}°</td><td>footprint</td><td>r ${ch.r} m (Ø ${2 * ch.r})</td></tr>
  <tr><td>height</td><td>${ch.h} m${ch.key === 'heart' ? ` (from r ${R_HEART})` : ''}</td><td>door</td><td>faces ${ch.faces === 'pole' ? 'the plaza' : 'outward'}</td></tr>
  <tr><td>gate</td><td colspan="3">${g ? `<span class="gate">G${GATE_NO[g.id]} ${esc(g.name)}</span> — ${esc(g.requires)}` : 'open'}</td></tr></table>
  <p class="purpose">${esc(ch.purpose)}</p>
</div>`
}
function sheetD() {
  return sheet('d', `<div class="sheet-body"><div class="cgrid">${CHAMBERS.map(chamberCard).join('')}</div><p class="foot">All plans and sections at one scale: ${CARD_S} px = 1 m (1 : ${scaleRatio(CARD_S)} at 96 dpi). Door width (10 m), gallery ring (0.72 r) and central platform (0.38 r) are schematic; footprint r, height h and door orientation are from the plan. The plaza is down in every plan.</p></div>` + titleBlock('D-01', 'CHAMBER BLUEPRINTS — 20 CHAMBERS', `1 : ${scaleRatio(CARD_S)}<br>(${CARD_S} px = 1 m)`, 'plan + section A–A per chamber', false))
}

// ───────────────────────────── sheet E: transport ──────────────────────────────────────────────────────
function sheetE() {
  const W = MAP,
    H = MAP
  const pr = prMaster
  const { L, pl } = drawPlan(pr, W, H, { show: { chambers: false, landmarks: false, gates: false, districts: false }, bandOpacity: 0.2, lineScale: 1.25 })
  // faint chamber outlines for orientation
  let ghosts = ''
  for (const ch of CHAMBERS) {
    const { d } = footprintD(pr, [ch.rho, ch.theta], ch.r)
    ghosts += `<path d="${d}" fill-rule="evenodd" fill="none" stroke="${C.faint}" stroke-width="0.7"/>`
  }
  let lab = chartTicks(pr, pl, 255)
  for (const s of SKYHOOK_LIST) {
    const [x, y] = pr(s.c)
    lab += pl.place(x, y, s.id, { ar: 6, size: 9, color: C.line, pref: Math.atan2(y - pr.cy, x - pr.cx) / DEG, dists: [2, 6, 12] })
  }
  for (const road of ROADS) {
    if (!road.path?.length && road.ring == null) continue
    let at
    if (road.ring != null) at = [road.ring, road.kind === 'transit' ? 165 : { 'ring-inner': 300, 'ring-transit': 215, 'ring-outer': 245, 'ring-deep': 225 }[road.key] ?? freestTheta(road.ring)]
    else {
      const smp = roadSamples(road, 2)
      at = smp[Math.floor(smp.length / 2)]
    }
    const [x, y] = pr(at)
    lab += pl.place(x, y, ROAD_NO[road.key], { ar: 3, size: 9.5, weight: 700, color: ROAD_STYLE[road.kind].color, pref: Math.atan2(y - pr.cy, x - pr.cx) / DEG + 70 })
  }
  {
    const [x, y] = pr([0, 0])
    lab += pl.place(x, y, 'THROAT LANDING', { ar: 12, size: 10, color: C.white, weight: 700, pref: 160 })
  }
  L.tint = ghosts
  const svg = svgOpen(W, H) + joinLayers(L) + lab + scaleBar(24, H - 40, pr.S, 50) + '</svg>'
  const table = `<table class="key tr"><thead><tr><th>no</th><th>network</th><th>kind</th><th class="r">w</th><th class="r">len</th><th>veh.</th><th>gate</th></tr></thead><tbody>${ROADS.map((r) => {
    const st = ROAD_STYLE[r.kind]
    const len = r.path?.length || r.ring != null ? f0(roadLength(r)) : r.kind === 'shaft' ? `${SKYHOOKS.length}×${f0(R_CEIL - R_IN)}` : '—'
    return `<tr><td class="n" style="color:${st.color};border-color:${st.color}">${ROAD_NO[r.key]}</td><td>${esc(r.name)}</td><td style="color:${st.color}">${r.kind}</td><td class="r">${r.w}</td><td class="r">${len}</td><td>${r.drivable ? '<b class="ok">YES</b>' : '<span class="muted">no</span>'}</td><td>${r.gate ? 'G' + GATE_NO[r.gate] : ''}</td></tr>`
  }).join('')}<tr><td class="n">—</td><td>The Throat (helix, hall → plaza)</td><td>throat</td><td class="r">${THROAT.roadW}</td><td class="r">${f0((HALL_FLOOR - R_IN) / THROAT.grade)}</td><td><b class="ok">YES</b></td><td></td></tr></tbody></table>`
  const kinds = [...new Set(ROADS.map((r) => r.kind))]
  return sheet('e', `<div class="sheet-body two">${svg}<aside class="side"><h3>NETWORKS</h3>${table}<p class="muted small">len = centre-line length on the inner ground (m); the Throat's length is along its slope. Skyhook shafts: ${SKYHOOKS.length} lifts, ground (r ${R_IN}) to ceiling (r ${f1(R_CEIL)}).</p><h3>LEGEND</h3>${legendSvg(kinds, 1, false)}<p class="muted small">Band = drivable, drawn at true width. Line only = no vehicles.</p></aside></div>` + titleBlock('E-01', 'TRANSPORTATION MAP — ROADS, TRANSIT, LIFTS', `1 : ${scaleRatio(pr.S).toLocaleString('en')} along ρ`, 'same projection as A-01'))
}

// ───────────────────────────── sheet F: gameplay ──────────────────────────────────────────────────────
/**
 * The route through PROGRESSION. Each step's stop is resolved from a plan key; `via` points (also from the
 * plan: ring radii and road ends) keep the line on the roads. Keys:
 *   hall           the research hall (projected from the surface)      ch:<key>   a chamber's centre
 *   throat         the helix, at the door's bearing                     lm:<key>   a landmark's centre
 *   road:<key>:i   a road's path point i (−1 = last)                     gate:<id>  a gate's trigger
 *   ring:<RINGS key>@<chamber/road key or bearing>   a ring road at a chamber's/road's bearing
 */
const ROUTE = [
  { step: 1, at: 'hall' },
  { step: 2, at: 'throat' },
  { step: 3, at: 'road:meridian:0' },
  { via: 'ring:inner@meridian' },
  { via: 'ring:inner@spoke-res2' },
  { via: 'ring:tier1@spoke-res2' },
  { step: 4, at: 'ch:dormitories', also: ['ch:lifesupport', 'lm:fallen'] },
  { via: 'ring:tier1@spoke-res2' },
  { via: 'ch:lifesupport' },
  { via: 'lm:fallen' },
  { via: 'ring:outer@fallen' },
  { via: 'ring:outer@surveillance' },
  { step: 5, at: 'ch:surveillance' },
  { via: 'ring:outer@surveillance' },
  { via: 'ring:outer@ai' },
  { step: 6, at: 'ch:ai', also: ['ch:command'] },
  { via: 'ring:outer@ai' },
  { via: 'ring:outer@command' },
  { via: 'ch:command' },
  { via: 'ring:outer@command' },
  { via: 'ring:outer@hangar' },
  { step: 7, at: 'gate:rift-bridges' },
  { via: 'ring:outer@hangar' },
  { via: 'ring:outer@bridge-n' },
  { via: 'road:bridge-n:0' },
  { via: 'road:bridge-n:-1' },
  { step: 8, at: 'ch:engine', also: ['ch:cryo', 'lm:lake'] },
  { via: 'ring:deep@engine' },
  { via: 'ring:deep@lake' },
  { via: 'lm:lake' },
  { via: 'ring:deep@lake' },
  { via: 'ring:deep@cryo' },
  { via: 'ch:cryo' },
  { via: 'ring:deep@cryo' },
  { via: 'ring:deep@core' },
  { step: 9, at: 'ch:core' },
  { via: 'ring:deep@core' },
  { via: 'road:deep-in:0' },
  { via: 'road:deep-in:-1' },
  { step: 10, at: 'farpole@deep-in' },
]
function bearingOf(key) {
  const ch = CHAMBERS.find((c) => c.key === key)
  if (ch) return ch.theta
  const lm = LANDMARKS.find((l) => l.key === key)
  if (lm) return lm.theta
  const rd = ROADS.find((r) => r.key === key)
  if (rd?.path?.length) return rd.path[0][1]
  const n = Number(key)
  if (!Number.isNaN(n)) return n
  throw new Error('route: no bearing for ' + key)
}
function resolve(tok) {
  if (tok === 'hall') return THROAT_CHART.tube[Math.round((HALL.i0 + HALL.i1) / 2)]
  if (tok === 'throat') return [THROAT_CHART.helixRho, THROAT_CHART.door[1]]
  const [kind, rest] = [tok.slice(0, tok.indexOf(':')), tok.slice(tok.indexOf(':') + 1)]
  if (tok.startsWith('farpole@')) return [RHO_MAX, bearingOf(tok.slice(8))]
  if (kind === 'ch') {
    const c = CHAMBERS.find((x) => x.key === rest)
    return [c.rho, c.theta]
  }
  if (kind === 'lm') {
    const l = LANDMARKS.find((x) => x.key === rest)
    return [l.rho, l.theta]
  }
  if (kind === 'gate') {
    const g = GATES.find((x) => x.id === rest)
    return [g.trigger.rho, g.trigger.theta]
  }
  if (kind === 'road') {
    const [k, i] = rest.split(':')
    const r = ROADS.find((x) => x.key === k)
    const n = Number(i)
    return r.path[n < 0 ? r.path.length + n : n]
  }
  if (kind === 'ring') {
    const [ring, b] = rest.split('@')
    const rho = Array.isArray(RINGS[ring]) ? RINGS[ring][0] : RINGS[ring]
    return [rho, bearingOf(b)]
  }
  throw new Error('route: bad token ' + tok)
}
function sheetF() {
  const W = MAP,
    H = MAP
  const pr = prMaster
  const { L, pl } = drawPlan(pr, W, H, { tint: 0.05, bandOpacity: 0.07, lineScale: 0.7, show: { skyhooks: false, landmarks: true }, heartBadgeAt: 0 })
  // mute: draw everything at reduced opacity under the route
  const base = `<g opacity="0.55">${L.tint + L.grid + L.rift + L.bands + L.lines + L.fp + L.icons}</g>` + L.top
  // route
  const pts = ROUTE.map((r) => ({ ...r, c: resolve(r.at || r.via) }))
  let route = ''
  const stepPts = pts.filter((p) => p.step)
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i].c,
      b = pts[i + 1].c
    const smp = polySamples([a, b], 2)
    const isLast = pts[i + 1].step
    const d = chartD(pr, smp)
    route += `<path d="${d}" fill="none" stroke="${C.amber}" stroke-width="2.4" stroke-linejoin="round"${isLast ? ' marker-end="url(#arrow)"' : ''}/>`
  }
  // the surface part (steps 1→3) dashed: above the city
  let lab = chartTicks(pr, pl, 255)
  // step markers
  for (const sp of stepPts) {
    const [x, y] = pr(sp.c)
    route += `<circle cx="${f1(x)}" cy="${f1(y)}" r="11" fill="${C.amber}" stroke="${C.bg}" stroke-width="2"/><text x="${f1(x)}" y="${f1(y + 4)}" text-anchor="middle" font-size="11" font-weight="700" fill="${C.bg}">${sp.step}</text>`
    pl.disc(x, y, 13)
    for (const a of sp.also || []) {
      const [ax, ay] = pr(resolve(a))
      route += `<circle cx="${f1(ax)}" cy="${f1(ay)}" r="5.5" fill="${C.bg}" stroke="${C.amber}" stroke-width="2"/>`
      pl.disc(ax, ay, 7)
    }
  }
  // the first three stack up at the plaza: an inset magnified ×6 explains them
  for (const sp of stepPts) {
    const P0 = PROGRESSION.find((p) => p.step === sp.step)
    const [x, y] = pr(sp.c)
    if (sp.step <= 3) continue
    lab += pl.place(x, y, `${sp.step} · ${P0.where.toUpperCase()}`, { ar: 12, size: 10.5, weight: 700, color: C.amber, pref: Math.atan2(y - pr.cy, x - pr.cx) / DEG })
  }
  for (const g of GATES) {
    if (!g.trigger) continue
    const [x, y] = pr([g.trigger.rho, g.trigger.theta])
    lab += pl.place(x + 11, y - 11, `G${GATE_NO[g.id]} ${g.name}`, { ar: 8, size: 9.5, color: C.white, pref: Math.atan2(y - pr.cy, x - pr.cx) / DEG - 40 })
  }
  // inset: the arrival (×6)
  const IX = 18,
    IY = 18,
    IW = 230,
    IH = 230
  const ipr = projector(IX + IW / 2, IY + IH / 2 + 10, (IW / 2 - 18) / (RINGS.plaza + 6))
  let inset = `<rect x="${IX}" y="${IY}" width="${IW}" height="${IH}" fill="${C.bg}" stroke="${C.line}"/><text x="${IX + 8}" y="${IY + 15}" font-size="10" font-weight="700" fill="${C.white}">INSET · THE ARRIVAL (×${f0(ipr.S / pr.S)})</text>`
  inset += `<clipPath id="clipI"><rect x="${IX + 1}" y="${IY + 20}" width="${IW - 2}" height="${IH - 21}"/></clipPath><g clip-path="url(#clipI)">`
  inset += `<circle cx="${f1(ipr.cx)}" cy="${f1(ipr.cy)}" r="${f1(RINGS.plaza * ipr.S)}" fill="${districtOf('A').light}" fill-opacity="0.08" stroke="${districtOf('A').light}" stroke-dasharray="2 3"/>`
  inset += `<path d="${chartD(ipr, THROAT_CHART.tube)}" fill="none" stroke="${C.dim}" stroke-width="1.4" stroke-dasharray="4 3"/>`
  inset += `<circle cx="${f1(ipr.cx)}" cy="${f1(ipr.cy)}" r="${f1(THROAT_CHART.helixRho * ipr.S)}" fill="none" stroke="${C.white}" stroke-dasharray="5 2"/>`
  inset += `<circle cx="${f1(ipr.cx)}" cy="${f1(ipr.cy)}" r="${f1(THROAT.pillarR * ipr.S)}" fill="${C.white}" fill-opacity="0.2" stroke="${C.white}" stroke-width="1.4"/>`
  inset += roadBand(ipr, ROADS.find((r) => r.key === 'meridian'), 0.12)
  // the route's first legs, in the inset
  for (let i = 0; i < 3; i++) {
    const smp = polySamples([pts[i].c, pts[i + 1].c], 1)
    inset += `<path d="${chartD(ipr, smp)}" fill="none" stroke="${C.amber}" stroke-width="2.2" ${i < 1 ? 'stroke-dasharray="5 3"' : ''} marker-end="url(#arrow)"/>`
  }
  for (const sp of stepPts.filter((s) => s.step <= 3)) {
    const [x, y] = ipr(sp.c)
    inset += `<circle cx="${f1(x)}" cy="${f1(y)}" r="10" fill="${C.amber}" stroke="${C.bg}" stroke-width="2"/><text x="${f1(x)}" y="${f1(y + 4)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${C.bg}">${sp.step}</text>`
  }
  const ip = (c, t, dx, dy, anchor = 'start') => {
    const [x, y] = ipr(c)
    return `<text x="${f1(x + dx)}" y="${f1(y + dy)}" font-size="9" fill="${C.amber}" text-anchor="${anchor}" class="halo">${esc(t)}</text>`
  }
  inset += ip(stepPts[0].c, 'hall (surface)', 14, 4)
  inset += ip(stepPts[1].c, 'Throat helix', -14, 4, 'end')
  inset += ip(stepPts[2].c, 'plaza edge', 14, 4)
  inset += '</g>'
  {
    const [x0, y0] = pr([0, 0])
    lab += `<path d="M${IX + IW} ${IY + IH / 2}L${f1(x0 - 12)} ${f1(y0 - 6)}" class="leader" stroke="${C.amber}"/>`
    lab += pl.place(x0, y0, '1–3 START', { ar: 13, size: 10.5, weight: 700, color: C.amber, pref: 200 })
  }
  pl.box(IX, IY, IW, IH)
  const svg = svgOpen(W, H) + base + route + lab + inset + scaleBar(24, H - 40, pr.S, 50) + '</svg>'
  const steps = PROGRESSION.map((p) => {
    const r = ROUTE.find((x) => x.step === p.step)
    const c = resolve(r.at)
    const gs = GATES.filter((g) => g.trigger && geo([g.trigger.rho, g.trigger.theta], c) < 1)
    return `<tr><td class="n step">${p.step}</td><td><b>${esc(p.where)}</b> <span class="muted">· ρ${f0(c[0])} θ${pad3(c[1])}</span><br>${esc(p.what)}${gs.length ? `<br><span class="gate">opens G${GATE_NO[gs[0].id]} ${esc(gs[0].name)}</span>` : ''}</td></tr>`
  }).join('')
  return sheet('f', `<div class="sheet-body two">${svg}<aside class="side"><h3>ORDER OF PLAY</h3><table class="key">${steps}</table><h3>GATES</h3>${gateKeyHtml()}<p class="muted small">Route way-points resolve plan keys (scripts/blueprint.mjs, ROUTE); legs between them are straight in (ρ, θ), so legs along a ring follow it. Small rings mark secondary stops of a step.</p></aside></div>` + titleBlock('F-01', 'GAMEPLAY — PROGRESSION ROUTE AND GATES', `1 : ${scaleRatio(pr.S).toLocaleString('en')} along ρ`, `start: the Throat landing · end: the Heart (far pole)`))
}

// ───────────────────────────── sheet 0 (cover) and Z (checks) ──────────────────────────────────────────
function cover(checks) {
  const radii = [
    ['R_SURF', R_SURF, 'the outer surface (unchanged)'],
    ['hall floor', HALL_FLOOR, 'the research hall (the cave), the Throat’s door'],
    ['R_CEIL', R_CEIL, 'the crust’s underside — the ceiling; the Throat leaves the rock'],
    ['R_IN', R_IN, 'the Inner World’s ground — the city'],
    ['Rift floor', 96, 'the Great Rift’s floor (ρ ' + RINGS.rift.join('–') + ')'],
    ['R_HEART', R_HEART, 'the Heart of the Moon, under the far pole'],
  ]
  const rows = radii.map(([n, r, w]) => `<tr><td><code>${n}</code></td><td class="r">${f1(r)}</td><td>${esc(w)}</td></tr>`).join('')
  const rings = Object.entries(RINGS).map(([k, v]) => `<tr><td><code>${k}</code></td><td class="r">${Array.isArray(v) ? v.join('–') : v}</td></tr>`).join('')
  const nC = checks.filter((c) => c.sev === 'conflict').length,
    nW = checks.filter((c) => c.sev === 'warning').length
  const idx = [
    ['A-01', 'Master plan', 'sheet-a'],
    ['B-01', 'Vertical cross-section', 'sheet-b'],
    ['C-01', 'District sheets (12)', 'sheet-c'],
    ['D-01', 'Chamber blueprints (20)', 'sheet-d'],
    ['E-01', 'Transportation map', 'sheet-e'],
    ['F-01', 'Gameplay / progression', 'sheet-f'],
    ['Z-01', `Plan checks (${nC} conflicts, ${nW} warnings)`, 'sheet-z'],
  ]
  return sheet(
    '0',
    `<div class="sheet-body cover">
  <div class="cover-l">
    <p class="kicker">MOON_POTO · INTERIOR WORLD</p>
    <h1>THE HOLLOW MOON</h1>
    <h2>Master Blueprint Set</h2>
    <p class="lead">Every sheet is drawn by <code>scripts/blueprint.mjs</code> from <code>src/experience/inner/plan.ts</code> — no coordinate is placed by hand. Regenerate with <code>npx vite-node scripts/blueprint.mjs</code>.</p>
    <h3>SHEET INDEX</h3><table class="key idx">${idx.map(([n, t, id]) => `<tr><td class="n">${n}</td><td><a href="#${id}">${esc(t)}</a></td></tr>`).join('')}</table>
    <h3>THE CHART</h3>
    <p>(ρ, θ): ρ = arc metres over the inner ground from the Arrival Plaza (the Axis Pillar, under the Throat), 0 → π·R_IN = ${f1(RHO_MAX)} m at the far pole. θ = bearing in degrees, 000° toward the Command District (onward from the cave), clockwise seen from above. Top-down sheets: azimuthal-equidistant about the plaza (plot radius ∝ ρ); the rim is a single point, the far pole.</p>
    <div class="two-tables"><div><h3>RADII (from the moon’s centre, m)</h3><table class="key">${rows}</table></div><div><h3>RINGS (ρ, m)</h3><table class="key">${rings}</table></div></div>
    <h3>COUNTS</h3><p>${DISTRICTS.length} districts · ${CHAMBERS.length} chambers · ${LANDMARKS.length} landmarks · ${ROADS.length} networks · ${SKYHOOKS.length} skyhooks · ${GATES.length} gates · ${PROGRESSION.length} steps of play</p>
  </div>
  <div class="cover-r"><h3>LEGEND</h3>${legendSvg(undefined, 1)}<h3>DISTRICT LIGHT</h3><div class="dl">${DISTRICTS.map((d) => `<div><span class="sw" style="background:${d.light}"></span><b style="color:${d.light}">${d.id}</b> ${esc(d.name)}</div>`).join('')}</div></div>
</div>` + titleBlock('0-00', 'COVER — INDEX, RADII, LEGEND', '—', '', false)
  )
}
function sheetZ(checks) {
  const groups = ['conflict', 'warning', 'note']
  const body = groups
    .map((g) => {
      const list = checks.filter((c) => c.sev === g)
      if (!list.length) return ''
      return `<h3 class="sev-${g}">${g.toUpperCase()}S (${list.length})</h3><ol class="checks">${list.map((c) => `<li><span class="area">${c.area}</span>${esc(c.text)}</li>`).join('')}</ol>`
    })
    .join('')
  return sheet('z', `<div class="sheet-body text">${body}<p class="muted small">Computed by scripts/blueprint.mjs on the sphere (geodesic distances over the inner ground, R_IN ${R_IN}); paths interpolated linearly in (ρ, θ). Rings: distance = |Δρ|. A road whose end or turn lies inside a footprint is read as serving it.</p></div>` + titleBlock('Z-01', 'PLAN CHECKS — CONFLICTS FOUND IN plan.ts', '—', 'not fixed here: for the plan’s owner', false))
}

// ───────────────────────────── page ───────────────────────────────────────────────────────────────────
const CSS = `
:root{--bg:${C.bg};--panel:${C.panel};--line:${C.line};--white:${C.white};--dim:${C.dim};--faint:${C.faint};--amber:${C.amber}}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--white);font:12px/1.45 ${FONT}}
body{background-image:linear-gradient(${C.grid} 1px,transparent 1px),linear-gradient(90deg,${C.grid} 1px,transparent 1px);background-size:40px 40px;padding:24px 0}
.sheet{width:1600px;margin:0 auto 40px;border:1px solid var(--line);outline:4px double rgba(159,216,255,.35);outline-offset:6px;background:var(--bg);position:relative}
.sheet-body{padding:20px 20px 12px}
.sheet-body.two{display:grid;grid-template-columns:1040px minmax(0,1fr);gap:20px;align-items:start}
.side{border-left:1px solid var(--faint);padding-left:14px;min-width:0}
.side svg{max-width:100%;height:auto}
h1{font-size:54px;letter-spacing:10px;margin:6px 0 0;font-weight:700}
h2{font-size:20px;letter-spacing:6px;margin:4px 0 18px;color:var(--line);font-weight:400}
h3{font-size:11px;letter-spacing:2px;color:var(--line);margin:16px 0 6px;border-bottom:1px solid var(--faint);padding-bottom:3px;font-weight:700}
.side h3:first-child{margin-top:0}
.kicker{letter-spacing:4px;color:var(--dim);margin:0}
.lead{max-width:760px;color:var(--white)}
code{color:var(--line)}
a{color:var(--white)}
.muted{color:var(--dim)}.small{font-size:10.5px}
svg.map{display:block}
.halo{paint-order:stroke;stroke:${C.bg};stroke-width:3px;stroke-linejoin:round}
.grid{fill:none;stroke:${C.grid2};stroke-width:.8;stroke-dasharray:3 4}
.leader{fill:none;stroke-width:.7}
table.key{border-collapse:collapse;width:100%;font-size:10.5px}
table.key td,table.key th{padding:2px 5px;border-bottom:1px solid ${C.grid2};vertical-align:top;text-align:left}
table.key th{color:var(--dim);font-weight:400}
table.key .r{text-align:right;white-space:nowrap}
table.key td.n{width:26px;text-align:center;font-weight:700;border:1px solid var(--faint);white-space:nowrap}
table.key td.gate,.gate{color:var(--amber)}
table.key td.step{background:var(--amber);color:var(--bg);border-color:var(--amber)}
table.tr td{font-size:10px}
.ok{color:${C.green}}
.tb{display:grid;grid-template-columns:1.3fr 2fr 1fr 1.3fr .6fr .45fr;border-top:1px solid var(--line)}
.tb-c{padding:6px 10px;border-left:1px solid var(--line);display:flex;flex-direction:column;justify-content:center;min-height:62px}
.tb-c:first-child{border-left:0}
.tb-c span{font-size:9px;letter-spacing:2px;color:var(--dim)}
.tb-c b{font-size:13px;letter-spacing:1px}
.tb-c b.sm{font-size:11px;font-weight:400}
.tb-c i{font-style:normal;color:var(--dim);font-size:10px}
.tb-no b{font-size:22px;color:var(--line)}
.tb-n{align-items:center}
.cover{display:grid;grid-template-columns:1fr 330px;gap:40px;padding:40px}
.cover-r{border-left:1px solid var(--faint);padding-left:20px}
.two-tables{display:grid;grid-template-columns:1.6fr 1fr;gap:24px}
.idx a{text-decoration:none}
.dl div{margin:3px 0}
.sw{display:inline-block;width:12px;height:12px;border:1px solid var(--white);vertical-align:-2px;margin-right:6px}
.dgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.dpanel{border:1px solid var(--faint);border-top:3px solid var(--dl);padding:8px;background:${C.panel}}
.dhead{display:flex;align-items:center;gap:10px;margin-bottom:6px}
.dhead .did{width:26px;height:26px;border:1.5px solid var(--dl);color:var(--dl);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px}
.dhead b{display:block;font-size:12.5px;letter-spacing:1px}.dhead i{font-style:normal;color:var(--dim);font-size:10px}
.dhead .sw{margin-left:auto}.dhead code{font-size:10px}
.dpanel svg{width:100%;height:auto}
.role{margin:6px 0;min-height:32px}
.dlist{display:grid;grid-template-columns:1.25fr 1fr 1.25fr;gap:8px;font-size:10px;border-top:1px solid var(--faint);padding-top:5px}
.dlist span{display:block;color:var(--dim);letter-spacing:1.5px;font-size:9px}
.dlist em{font-style:normal;color:var(--dl);font-weight:700}
.dlist u{text-decoration:none;color:var(--amber)}
.cgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.card{border:1px solid var(--faint);border-top:3px solid var(--dl);padding:8px;background:${C.panel}}
.chead{display:flex;gap:10px;align-items:center;min-height:38px}
.cno{font-size:22px;font-weight:700;color:var(--dl);border:1.5px solid var(--dl);padding:0 6px}
.chead b{display:block;font-size:11.5px;line-height:1.25}.chead i{font-style:normal;font-size:10px}
.card svg{width:100%;height:auto;display:block;margin:4px 0}
table.spec{width:100%;border-collapse:collapse;font-size:10px}
table.spec td{padding:2px 4px;border-bottom:1px solid ${C.grid2};vertical-align:top}
table.spec td:nth-child(odd){color:var(--dim);width:58px}
.purpose{margin:6px 0 0;font-size:10.5px;color:#cfe3f7}
.foot{color:var(--dim);font-size:10.5px;margin:12px 0 0}
.text{max-width:1400px;padding:30px 40px}
ol.checks{margin:0 0 10px;padding-left:28px}
ol.checks li{margin:3px 0}
ol.checks .area{display:inline-block;min-width:92px;color:var(--dim);font-size:10px;letter-spacing:1px;text-transform:uppercase}
.sev-conflict{color:${C.red}!important}.sev-warning{color:${C.amber}!important}
body.only .sheet{display:none}body.only .sheet.show{display:block;margin-top:0}body.only{padding-top:12px}
`
const ONLY = `<script>(function(){var m=location.hash.match(/^#only-(\\w+)/);if(!m)return;document.body.classList.add('only');var s=document.getElementById('sheet-'+m[1]);if(s)s.classList.add('show')})()</script>`

const checks = checkPlan()
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1640">
<title>The Hollow Moon — Master Blueprint Set</title>
<style>${CSS}</style></head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${DEFS}</svg>
${cover(checks)}
${sheetA()}
${sheetB()}
${sheetC()}
${sheetD()}
${sheetE()}
${sheetF()}
${sheetZ(checks)}
${ONLY}
</body></html>`
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, html)
console.log(`wrote ${path.relative(ROOT, OUT)} (${(html.length / 1024).toFixed(0)} kB)`)
for (const g of ['conflict', 'warning', 'note']) {
  const list = checks.filter((c) => c.sev === g)
  console.log(`\n${g.toUpperCase()}S (${list.length})`)
  for (const c of list) console.log(`  [${c.area}] ${c.text}`)
}
