// The nest's layout, checked (npx vite-node scripts/nestcheck.mjs): every place reachable, the grades, and the rock
// open all along every tunnel (wide enough for the rover, high enough for the camera).
import * as THREE from 'three'
import { glows, nestEdges, nodes, primsNear, rock } from '../src/experience/inner/nest.ts'
let t = performance.now()
const E = nestEdges()
console.log('routes', Math.round(performance.now() - t), 'ms; edges', E.length, 'length', Math.round(E.reduce((a, e) => a + e.len, 0)), 'm')
const reach = (gates) => {
  const s = new Set(['plaza'])
  for (let k = 0; k < 60; k++)
    for (const e of E)
      if (!e.gate || gates) {
        if (s.has(e.a)) s.add(e.b)
        else if (s.has(e.b)) s.add(e.a)
      }
  return s
}
console.log('shut off until the gates:', nodes.filter((n) => !reach(false).has(n.id)).map((n) => n.id).join() || 'none', '| never reached:', nodes.filter((n) => !reach(true).has(n.id)).map((n) => n.id).join() || 'none')
let worst = 0
for (const e of E) {
  let g = 0,
    narrow = 0,
    blocked = 0
  for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1],
      b = e.pts[i]
    g = Math.max(g, Math.abs(b.lift - a.lift) / 2.4)
    const side = new THREE.Vector3().crossVectors(a.up, b.p.clone().sub(a.p).normalize())
    const l = primsNear(a.p, 8)
    const f = (s, u) => rock(a.p.clone().addScaledVector(side, s).addScaledVector(a.up, u), l)
    if (f(0, 1.2) > -0.5) blocked++
    if (f(2.4, 1.5) > 0 || f(-2.4, 1.5) > 0 || f(0, 4) > 0) narrow++
  }
  worst = Math.max(worst, g)
  const lo = Math.min(...e.pts.map((p) => p.lift)),
    hi = Math.max(...e.pts.map((p) => p.lift))
  console.log(e.id.padEnd(26), Math.round(e.len) + ' m', 'lift', lo.toFixed(1), hi.toFixed(1), 'grade', g.toFixed(2), narrow || blocked ? `NARROW ${narrow} BLOCKED ${blocked} of ${e.pts.length}` : '', e.gate ?? '')
}
console.log('worst grade', worst.toFixed(2))
t = performance.now()
console.log('lights', glows().length, Math.round(performance.now() - t), 'ms')
// every chamber's way in, from its mouth to its door
import { CHAMBERS, chartToDir, R_IN } from '../src/experience/inner/plan.ts'
import { CENTRE } from '../src/experience/world/planet.ts'
for (const c of CHAMBERS) {
  if (c.key === 'heart') continue
  const up = new THREE.Vector3(...chartToDir(c.rho, c.theta)), z = new THREE.Vector3(...chartToDir(c.rho - 1, c.theta)).sub(up)
  z.addScaledVector(up, -z.dot(up)).normalize()
  const x = new THREE.Vector3().crossVectors(up, z)
  const bad = []
  for (let d = c.r - 2; d < c.r + (c.rho > 160 && c.rho < 230 ? 13 : 18); d += 1.5) for (const s of [-3, 0, 3]) for (const u of [1, 3.5]) {
    const p = up.clone().multiplyScalar(R_IN).addScaledVector(z, d).addScaledVector(x, s)
    p.normalize().multiplyScalar(R_IN + u).add(CENTRE)
    const f = rock(p, primsNear(p, 6))
    if (f > -0.3) bad.push(`${Math.round(d - c.r)}:${s}:${u}=${f.toFixed(1)}`)
  }
  if (bad.length) console.log('WAY IN', c.key, bad.length, bad.slice(0, 6).join(' '))
}
