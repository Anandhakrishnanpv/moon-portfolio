import * as THREE from 'three'
import { Quads, rockCyl, type MatKey, type Part } from './cityKit'

/**
 * One tower of the megacity, in its own frame (y up, foot at y = 0, +z toward the plaza): a base of lunar
 * rock grown out of the ground, a shaft of white hull plating (the panel seams are the material's), ledges
 * and fins of dark and worn metal, rows of small windows (most dark, a few lit warm or cool), and a crown
 * of dark machinery and gold foil with a mast and its lamp. Three families (stepped prism, clustered slabs,
 * ribbed core), always a little asymmetrical.
 */
export type TowerOpts = {
  /** chance a floor's run of windows is lit warm / cool */
  warm?: number
  cool?: number
  /** no crown: snapped off */
  broken?: boolean
  /** a ribbed vault at its door (big towers) */
  portal?: boolean
  style?: number
}
export function tower(rnd: () => number, R: number, H: number, o: TowerOpts = {}) {
  const parts: Part[] = []
  const put = (g: THREE.BufferGeometry, m: MatKey) => parts.push([g, m])
  const q = new Quads()
  const warm = o.warm ?? 0.12,
    cool = o.cool ?? 0.06
  const seed = rnd() * 100
  // ── The rock it grows from ──
  const yb = 3 + rnd() * 3
  const rb = R * 1.15
  put(rockCyl(rb * 1.08, R * 0.92, yb + 2, 11, 3, 0.12, seed), 'stone')
  parts[parts.length - 1][0].translate(0, -2, 0)
  // a shoulder of rock climbing one side (grown, not laid)
  {
    const a = rnd() * Math.PI * 2
    const sh = rockCyl(R * 0.55, R * 0.12, yb + 4 + rnd() * 5, 7, 3, 0.2, seed + 3)
    sh.translate(Math.sin(a) * R * 0.75, -1, Math.cos(a) * R * 0.75)
    put(sh, 'stone')
  }
  const hullPts = new THREE.CylinderGeometry(rb * 1.12, rb * 1.12, yb + 6, 10, 1)
  hullPts.translate(0, (yb + 6) / 2 - 2, 0)

  /** A run of windows over a vertical face: centre (cx, cz), normal (nx, nz), width w, from y0 to y1. */
  const face = (cx: number, cz: number, nx: number, nz: number, w: number, y0: number, y1: number) => {
    const cols = Math.max(1, Math.floor((w - 0.8) / 2.3))
    const pitch = (w - 0.8) / cols
    for (let y = y0 + 1.6; y < y1 - 1.2; y += 3.2) {
      const r = rnd()
      const mode: MatKey = r < warm ? 'winWarm' : r < warm + cool ? 'winCool' : r < warm + cool + 0.06 ? 'winFaint' : 'winDark'
      for (let c = 0; c < cols; c++) {
        const u = -w / 2 + 0.4 + pitch * (c + 0.5)
        const k: MatKey = mode !== 'winDark' && rnd() < 0.3 ? 'winDark' : mode
        q.add(k, cx + nz * u, y, cz - nx * u, nx, nz, Math.min(1.1, pitch * 0.55), 1.5)
      }
    }
  }
  /** A prism tier: N sides, radius r, from y0, height h, centre offset (ox, oz). */
  const prism = (N: number, r: number, y0: number, h: number, ox: number, oz: number, win = true) => {
    const g = new THREE.CylinderGeometry(r, r, h, N, 1)
    g.rotateY(Math.PI / N)
    g.translate(ox, y0 + h / 2, oz)
    put(g, 'hull')
    if (!win) return
    const ap = r * Math.cos(Math.PI / N),
      fw = 2 * r * Math.sin(Math.PI / N)
    for (let i = 0; i < N; i++) {
      const phi = (i / N) * Math.PI * 2
      const nx = Math.sin(phi),
        nz = Math.cos(phi)
      face(ox + nx * ap, oz + nz * ap, nx, nz, fw, y0, y0 + h)
    }
  }
  const ledge = (N: number, r: number, y: number, ox: number, oz: number, m: MatKey = 'dark') => {
    const g = new THREE.CylinderGeometry(r, r * 0.96, 0.7, N, 1)
    g.rotateY(Math.PI / N)
    g.translate(ox, y, oz)
    put(g, m)
  }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: MatKey) => {
    const g = new THREE.BoxGeometry(w, h, d)
    g.translate(x, y + h / 2, z)
    put(g, m)
    return g
  }
  const boxWin = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    box(w, h, d, x, y, z, 'hull')
    face(x, z + d / 2, 0, 1, w, y, y + h)
    face(x, z - d / 2, 0, -1, w, y, y + h)
    face(x + w / 2, z, 1, 0, d, y, y + h)
    face(x - w / 2, z, -1, 0, d, y, y + h)
  }

  const style = o.style ?? Math.floor(rnd() * 3)
  const crownH = o.broken ? 0 : 3 + rnd() * 2
  const top0 = H - crownH // the shaft's top
  let tr = R * 0.6 // radius at the top (for the crown)
  let tx = 0,
    tz = 0
  if (style === 0) {
    // Stepped prism, two or three tiers, each set back and a little off-centre; a spine up one side.
    const N = rnd() < 0.5 ? 6 : 8
    const tiers = top0 - yb > 22 ? 3 : 2
    let y = yb,
      r = R * 0.88,
      ox = 0,
      oz = 0
    for (let t = 0; t < tiers; t++) {
      const h = t === tiers - 1 ? top0 - y : (top0 - yb) * (t === 0 ? 0.48 : 0.3)
      prism(N, r, y, h, ox, oz)
      y += h
      if (t < tiers - 1) ledge(N, r * 1.04, y, ox, oz, rnd() < 0.3 ? 'gold' : 'dark')
      const nr = r * (0.68 + rnd() * 0.14)
      const a = rnd() * Math.PI * 2
      ox += Math.sin(a) * (r - nr) * 0.6
      oz += Math.cos(a) * (r - nr) * 0.6
      r = nr
    }
    tr = r
    tx = ox
    tz = oz
    // the spine: a service shaft clinging to one face, nearly full height
    const a = (Math.floor(rnd() * N) / N) * Math.PI * 2
    const sw = 1.2 + R * 0.12
    const sp = box(sw, top0 * 0.85 - yb, sw, 0, yb, 0, 'dark')
    sp.translate(Math.sin(a) * R * 0.9, 0, Math.cos(a) * R * 0.9)
  } else if (style === 1) {
    // Clustered slabs: a main slab and two or three lower ones against it, of different heights.
    const w = R * 1.25,
      d = R * 0.95
    boxWin(w, top0 - yb, d, 0, yb, 0)
    ledge(4, Math.hypot(w, d) / 2 + 0.3, top0, 0, 0, 'dark')
    const n = 2 + Math.floor(rnd() * 2)
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1
      const sw = R * (0.45 + rnd() * 0.3),
        sd = R * (0.5 + rnd() * 0.4)
      const sh = (top0 - yb) * (0.35 + rnd() * 0.45)
      const x = side * (w / 2 + sw / 2 - 0.4),
        z = (rnd() - 0.5) * (d - sd)
      if (i >= 2) boxWin(sw, sh * 0.8, sd, (rnd() - 0.5) * w * 0.5, yb, -side * (d / 2 + sd / 2 - 0.4))
      else boxWin(sw, sh, sd, x, yb, z)
      box(sw + 0.3, 0.6, sd + 0.3, i >= 2 ? 0 : x, yb + (i >= 2 ? sh * 0.8 : sh), i >= 2 ? -side * (d / 2 + sd / 2 - 0.4) : z, 'dark')
    }
    // fins down the main slab's long faces
    for (const s of [-1, 1])
      for (let f = 0; f < 3; f++) box(0.35, top0 - yb - 2, 0.9, (-w / 2 + (w * (f + 1)) / 4) * 1, yb + 1, (s * (d + 0.9)) / 2, 'worn')
    tr = Math.min(w, d) * 0.5
  } else {
    // Ribbed core: a round core, eight worn fins standing off it, windows between.
    const rc = R * 0.72
    const N = 16
    const g = new THREE.CylinderGeometry(rc, rc * 1.04, top0 - yb, N, 1)
    g.translate(0, yb + (top0 - yb) / 2, 0)
    put(g, 'hull')
    for (let i = 0; i < N; i++) {
      if (i % 2 === 0) continue
      const phi = (i / N) * Math.PI * 2 + Math.PI / N
      face(Math.sin(phi) * rc, Math.cos(phi) * rc, Math.sin(phi), Math.cos(phi), 2 * rc * Math.sin(Math.PI / N) * 1.6, yb, top0)
    }
    for (let i = 0; i < 8; i++) {
      const phi = (i / 8) * Math.PI * 2
      const fh = (top0 - yb) * (0.75 + 0.25 * ((i * 37) % 5) / 4)
      const fin = new THREE.BoxGeometry(0.5, fh, R * 0.38)
      fin.translate(0, yb + fh / 2, rc + R * 0.15)
      fin.rotateY(phi)
      put(fin, 'worn')
    }
    for (const yy of [yb + (top0 - yb) * 0.33, yb + (top0 - yb) * 0.66]) ledge(16, rc * 1.06, yy, 0, 0, 'dark')
    tr = rc
  }

  // ── The crown: dark machinery, gold foil, a mast and its lamp ──
  if (!o.broken) {
    const drum = new THREE.CylinderGeometry(tr * 0.7, tr * 0.82, crownH * 0.55, 12)
    drum.translate(tx, top0 + crownH * 0.27, tz)
    put(drum, 'dark')
    const tank = new THREE.CylinderGeometry(tr * 0.32, tr * 0.32, crownH * 0.9, 10)
    const ta = rnd() * Math.PI * 2
    tank.translate(tx + Math.sin(ta) * tr * 0.32, top0 + crownH * 0.45 + 0.4, tz + Math.cos(ta) * tr * 0.32)
    put(tank, 'gold')
    // radiator fins
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.BoxGeometry(0.12, crownH * 0.7, tr * 0.9)
      fin.translate(tx - Math.sin(ta) * tr * 0.3 + (i - 1) * 0.6, top0 + crownH * 0.55 + 0.35, tz - Math.cos(ta) * tr * 0.3)
      put(fin, 'metal')
    }
    const mh = 3 + rnd() * 6
    const mast = new THREE.CylinderGeometry(0.09, 0.16, mh, 5)
    mast.translate(tx, top0 + crownH * 0.55 + mh / 2, tz)
    put(mast, 'metal')
    const lampG = new THREE.BoxGeometry(0.32, 0.32, 0.32)
    lampG.translate(tx, top0 + crownH * 0.55 + mh, tz)
    put(lampG, rnd() < 0.5 ? 'cyan' : 'cyanDim')
    // a ribbed vault over the crown (the cores)
    if (style === 2) {
      for (let i = 0; i < 8; i++) {
        const phi = (i / 8) * Math.PI * 2
        const pts: THREE.Vector3[] = []
        for (let s = 0; s <= 8; s++) {
          const u = s / 8
          const rr = tr * 1.1 * (1 - u) + 0.3 * u
          pts.push(new THREE.Vector3(Math.sin(phi) * rr, top0 + crownH * 1.4 * Math.sin((u * Math.PI) / 2), Math.cos(phi) * rr))
        }
        put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.18, 4), 'worn')
      }
    }
  } else {
    // snapped off: a torn plate of dark structure at the top, at a slant
    const g = new THREE.CylinderGeometry(tr * 0.9, tr * 0.9, 0.5, 8)
    g.rotateZ(0.25)
    g.translate(tx, top0 - 0.6, tz)
    put(g, 'dark')
  }
  // ── A ribbed vault at the door (+z) ──
  if (o.portal) {
    const zf = rb * 1.1
    for (let i = 0; i < 4; i++) {
      const rr = 3.2 - i * 0.2
      const arch = new THREE.TorusGeometry(rr, 0.22, 5, 14, Math.PI)
      arch.translate(0, 0, zf + 1.4 - i * 1.1)
      put(arch, 'worn')
    }
    box(4.6, 4.4, 0.4, 0, 0, zf - 0.3, 'dark')
    box(0.4, 0.4, 0.4, 0, 4.7, zf, 'amber')
  }
  for (const [g, k] of q.geometries()) put(g, k)
  return { parts, hull: hullPts }
}
