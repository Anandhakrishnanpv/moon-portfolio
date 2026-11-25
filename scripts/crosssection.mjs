/**
 * A cross-section of the moon, as a picture: npx vite-node scripts/crosssection.mjs → docs/hollow-moon/cross-section.svg
 * Cut through the Throat's axis and the far pole, in the plane of bearings 0° and 180° (the cave and the research hall
 * lie in it). Everything is traced from the game's own rock, surface and plan.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import * as P from '../src/experience/inner/plan.ts'
import { CENTRE } from '../src/experience/world/planet.ts'
import { caveBase, heightAtDir, PLANET_R } from '../src/experience/terrain/heightfield.ts'
import { dirOfLocal, TUBE } from '../src/experience/world/cavePlace.ts'
import { nestEdges, primsNear, rock } from '../src/experience/inner/nest.ts'
import { SHAFT_R } from '../src/experience/inner/throat.ts'

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/hollow-moon/cross-section.svg')
const V = THREE.Vector3
const W = 2000, H = 1640, CX = W / 2, CY = 890, S = 3.72
const { R_IN, R_CEIL, RHO_MAX, THROAT } = P
const pole = new V(...P.POLE), north = new V(...P.NORTH), east = new V(...P.EAST)
const f = (n) => n.toFixed(1)
// the cut's plane: x along bearing 0, y up the axis; behind it, bearing 90 is toward you
const at = (x, y) => new V().addScaledVector(north, (x - CX) / S).addScaledVector(pole, (CY - y) / S).add(CENTRE)
const px = (dir, r) => [CX + dir.dot(north) * r * S, CY - dir.dot(pole) * r * S]
function trace(step, inside) {
  const nx = Math.ceil(W / step) + 1, ny = Math.ceil(H / step) + 1
  const g = new Float32Array(nx * ny)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = inside(i * step, j * step)
  const segs = []
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = g[j * nx + i], b = g[j * nx + i + 1], c = g[(j + 1) * nx + i + 1], d = g[(j + 1) * nx + i]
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
      else { add(L(), T()); add(R(), B()) }
    }
  const key = (p) => `${Math.round(p[0] * 40)},${Math.round(p[1] * 40)}`
  const m = new Map()
  segs.forEach((s, i) => s.forEach((e) => { const k = key(e); if (!m.has(k)) m.set(k, []); m.get(k).push(i) }))
  const used = new Uint8Array(segs.length)
  let d = ''
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue
    used[i] = 1
    const loop = [...segs[i]]
    for (;;) {
      const end = key(loop.at(-1)), n = (m.get(end) ?? []).find((s) => !used[s])
      if (n === undefined) break
      used[n] = 1
      loop.push(key(segs[n][0]) === end ? segs[n][1] : segs[n][0])
    }
    if (loop.length > 8) d += loop.map((p, j) => (j ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('') + 'Z'
  }
  return d
}
const nest = trace(2, (x, y) => {
  const p = at(x, y), r = p.distanceTo(CENTRE)
  if (r > R_CEIL + 1.2 || r < R_IN - 12) return 6
  const l = primsNear(p, 1)
  return l.length ? rock(p, l) : 6
})
// the surface
// (over the passage the height field is cut open, and the cave's own shell covers it: bridged here)
const angOf = (t) => Math.acos(Math.min(1, new V(...dirOfLocal(t[0], t[1])).dot(pole)))
const a0 = angOf(TUBE[1]), a1 = 22 / PLANET_R
const hAt = (a) => { const d = pole.clone().multiplyScalar(Math.cos(a)).addScaledVector(north, -Math.sin(a)); return heightAtDir(d.x, d.y, d.z) }
let surf = ''
for (let i = 0; i <= 1440; i++) {
  const a = (i / 1440) * Math.PI * 2
  const d = pole.clone().multiplyScalar(Math.cos(a)).addScaledVector(north, Math.sin(a))
  const left = Math.PI * 2 - a
  const h = left > a1 && left < a0 ? hAt(a1) + ((hAt(a0 + 0.01) - hAt(a1)) * (left - a1)) / (a0 - a1) : heightAtDir(d.x, d.y, d.z)
  const [x, y] = px(d, PLANET_R + h)
  surf += (i ? 'L' : 'M') + f(x) + ' ' + f(y)
}
// the cave's passage and the research hall, as they lie (seen square on)
const base = PLANET_R + caveBase()
const up = [], lo = []
for (const [e, s, dep, , h] of TUBE) {
  const d = new V(...dirOfLocal(e, s))
  // (its distance from the axis, laid in the plane on the cave's side)
  const ang = Math.acos(Math.min(1, d.dot(pole)))
  const q = pole.clone().multiplyScalar(Math.cos(ang)).addScaledVector(north, -Math.sin(ang))
  lo.push(px(q, base + dep))
  up.push(px(q, base + dep + h))
}
const hallEnd = lo.at(-1)
const r0 = base + TUBE.at(-1)[2]
const cave = 'M' + [...lo, ...up.reverse()].map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z'
const poly = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('')
const axial = (h, r) => px(pole.clone().multiplyScalar(Math.cos(h / r)).addScaledVector(north, Math.sin(h / r)), r)
// the shaft above the nest, and the corridor to it
const top = r0 + 13
const shaft = poly([axial(-SHAFT_R, R_CEIL), axial(-SHAFT_R, top), axial(SHAFT_R, top), axial(SHAFT_R, R_CEIL)]) + 'Z'
const corr = poly([hallEnd, axial(-SHAFT_R, r0), axial(-SHAFT_R, r0 + 7), up[0]]) + 'Z'
let road = ['', '']
for (let s = 0, on = 0; s < 9 + (r0 - R_IN) / THROAT.grade; s += 0.4) {
  const r = r0 - THROAT.grade * Math.max(0, s - 9), phi = Math.PI + s / THROAT.helixR
  const [x, y] = axial(Math.cos(phi) * THROAT.helixR, r)
  const front = Math.sin(phi) > 0 ? 1 : 0
  road[front] += (on === front + 1 ? 'L' : 'M') + f(x) + ' ' + f(y)
  on = front + 1
}
const pillar = poly([axial(-THROAT.pillarR, R_IN), axial(-THROAT.pillarR, top), axial(THROAT.pillarR, top), axial(THROAT.pillarR, R_IN)]) + 'Z'
// the Heart's pit
const farp = pole.clone().negate()
const pit = (h, r) => px(farp.clone().multiplyScalar(Math.cos(h / R_IN)).addScaledVector(north, Math.sin(h / R_IN)), r)
const floorR = R_IN - 33
const heart = poly([pit(-20, R_IN + 0.5), pit(-20, floorR + 2), pit(20, floorR + 2), pit(20, R_IN + 0.5)]) + 'Z'
// the rooms not cut by the plane, behind it, as faint shapes
let ghosts = ''
for (const c of P.CHAMBERS) {
  if (c.key === 'heart') continue
  const d = new V(...P.chartToDir(c.rho, c.theta))
  const [x, y] = px(d, R_IN + c.h * 0.35)
  const inCut = Math.abs(d.dot(east)) * R_IN < c.r
  if (!inCut) ghosts += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(c.r * S * 0.55)}" fill="#20324a" fill-opacity=".55" stroke="#4d6d93" stroke-dasharray="4 4"/><text x="${f(x)}" y="${f(y + 6)}" font-size="17" fill="#7f9dc2" text-anchor="middle" font-weight="600">${c.n}</text>`
}
let far = ''
for (const e of nestEdges()) far += `<path d="${poly(e.pts.filter((_, i) => i % 2 === 0).map((q) => px(q.up, R_IN + q.lift + 3)))}" fill="none" stroke="#3d5a7e" stroke-opacity=".5" stroke-width="5"/>`
const lab = (x, y, t, sub, o = {}) => {
  const a = o.a ?? 'start'
  return `${o.to ? `<path d="M${f(o.from?.[0] ?? x)} ${f(o.from?.[1] ?? y - 8)}L${f(o.to[0])} ${f(o.to[1])}" stroke="#9fb6d2" stroke-width="1.4"/><circle cx="${f(o.to[0])}" cy="${f(o.to[1])}" r="4" fill="#e8f0fa"/>` : ''}<text x="${f(x)}" y="${f(y)}" font-size="${o.s ?? 25}" font-weight="600" fill="${o.c ?? '#eef4fb'}" text-anchor="${a}">${t}</text>${sub ? `<text x="${f(x)}" y="${f(y + 25)}" font-size="17" fill="#9fb6d2" text-anchor="${a}">${sub}</text>` : ''}`
}
const dirOf = (rho, th) => new V(...P.chartToDir(rho, th))
const on = (rho, th, l) => px(dirOf(rho, th), R_IN + l)
const ring = (r, t, ang) => {
  const x = CX + Math.sin(ang) * r * S, y = CY - Math.cos(ang) * r * S
  return `<circle cx="${CX}" cy="${CY}" r="${f(r * S)}" fill="none" stroke="#8fb3d6" stroke-opacity=".35" stroke-dasharray="3 7"/><text x="${f(x)}" y="${f(y)}" font-size="16" fill="#8fb3d6" text-anchor="middle">${t}</text>`
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="'Geist Variable','Segoe UI',system-ui,sans-serif">
<defs>
<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${f((PLANET_R + 4) * S)}"><stop offset="0" stop-color="#2a1a17"/><stop offset=".3" stop-color="#3a2c25"/><stop offset=".57" stop-color="#4a3b31"/><stop offset=".8" stop-color="#575049"/><stop offset=".97" stop-color="#76736e"/><stop offset="1" stop-color="#a09d98"/></radialGradient>
<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="5" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.5 -.55"/></filter>
<clipPath id="c"><path d="${surf}Z"/></clipPath>
<radialGradient id="cav" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${f((R_CEIL + 5) * S)}"><stop offset=".68" stop-color="#c98a45"/><stop offset=".76" stop-color="#6e4a2b"/><stop offset=".95" stop-color="#1d1612"/></radialGradient>
<radialGradient id="ht"><stop offset="0" stop-color="#ff5a4a"/><stop offset="1" stop-color="#2a0508"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="#06080c"/>
<path d="${surf}Z" fill="url(#g)"/><g clip-path="url(#c)"><rect width="${W}" height="${H}" filter="url(#n)" opacity=".55"/></g>
<path d="${surf}Z" fill="none" stroke="#d8d5cf" stroke-width="3"/>
${far}${ghosts}
<path d="${nest}" fill="url(#cav)" stroke="#f0c890" stroke-width="2" fill-rule="evenodd"/>
<path d="${cave}" fill="#15110e" stroke="#f0c890" stroke-width="2"/><path d="${corr}" fill="#15110e" stroke="#f0c890" stroke-width="2"/>
<path d="${shaft}" fill="#15110e" stroke="#f0c890" stroke-width="2"/>
<path d="${road[0]}" fill="none" stroke="#6f87a3" stroke-width="5" opacity=".55"/><path d="${pillar}" fill="#4f4841" stroke="#8d8276" stroke-width="1.5"/><path d="${road[1]}" fill="none" stroke="#cfe0f2" stroke-width="6"/>
<path d="${heart}" fill="#1a0709" stroke="#ff6a5a" stroke-width="2"/><circle cx="${f(pit(0, floorR + 12)[0])}" cy="${f(pit(0, floorR + 12)[1])}" r="34" fill="url(#ht)"/>
${ring(R_IN, '110 m: the nest’s floor', 0.72)}${ring(R_CEIL, '157 m: underside of the crust', 0.92)}
${lab(60, 80, 'THE HOLLOW MOON', 'Cross-section through the Throat and the far pole, traced from the game', { s: 44 })}
${lab(1330, 110, 'Surface', `${f(PLANET_R)} m from the centre`, { to: [CX + 260, CY - Math.sqrt(PLANET_R ** 2 - (260 / S) ** 2) * S], from: [1322, 102] })}
${lab(95, 300, 'Hidden crater and cave', 'the way in', { to: [lo[0][0], (lo[0][1] + up.at(-1)[1]) / 2], from: [365, 292] })}
${lab(95, 400, 'Research hall', '', { to: [lo[8][0], lo[8][1] - 18], from: [265, 392] })}
${lab(1560, 260, 'The Throat', 'spiral road round the Axis Pillar', { to: axial(SHAFT_R - 2, (r0 + R_CEIL) / 2), from: [1552, 252] })}
${lab(1640, 400, 'The Well', 'where the road lands', { to: axial(18, R_IN + 26), from: [1632, 392] })}
${lab(1745, 640, '1 · Command', 'Bridge', { to: on(128, 0, 20), from: [1737, 632] })}
${lab(1745, 1190, '4 · Engine', 'Cathedral', { to: on(278, 0, 16), from: [1737, 1182] })}
${lab(70, 680, 'Brood Gallery', '', { to: on(78, 182, 5), from: [245, 672] })}
${lab(70, 1230, '11 · Cryogenic', 'Vault', { to: on(278, 180, 16), from: [262, 1222] })}
${lab(CX, CY + 12, 'SOLID ROCK', 'never dug', { a: 'middle', s: 24, c: '#b59a86' })}
${lab(CX + 70, pit(0, floorR + 8)[1] - 120, 'The Heart of the Moon', 'chamber 20', { to: [pit(6, floorR + 14)[0], pit(6, floorR + 14)[1]], c: '#ff9a8c', from: [CX + 66, pit(0, floorR + 8)[1] - 112] })}
${lab(CX, CY + 150 * S + 24, 'The Last Cavern', 'the far pole', { a: 'middle', to: pit(0, R_IN + 18), from: [CX, CY + 150 * S - 4] })}
<path d="M60 1570h${f(50 * S)}m0 -9v18m${f(-50 * S)} 0v-18" stroke="#cfe0f2" stroke-width="2" fill="none"/><text x="${f(60 + 25 * S)}" y="1555" font-size="18" fill="#cfe0f2" text-anchor="middle">50 m</text>
${['Amber: open, cut by this plane', 'Dashed numbers: chambers off this plane', 'Blue lines: the other tunnels'].map((t, k) => `<text x="${W - 60}" y="${1530 + k * 26}" font-size="17" fill="#9fb6d2" text-anchor="end">${t}</text>`).join('')}
</svg>`
fs.writeFileSync(OUT, svg)
console.log('wrote', OUT, Math.round(svg.length / 1024), 'kB')
