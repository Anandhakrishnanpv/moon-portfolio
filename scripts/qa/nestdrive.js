// Every tunnel of the nest, driven end to end at the wheel (steered along its middle), and its frame times:
// reached, seconds, furthest off the middle, frame rate. `edges=` limits it; all gates open.
// Usage: QA_LIMIT=1500 QA_SIZE=1280,720 node scripts/qa.mjs "http://localhost:5215/?x=skipstart" scripts/qa/nestdrive.js shots/d
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space'); await sleep(2500)
window.__loadInner()
for (let i = 0; i < 1500; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
for (let i = 0; i < 300 && !window.__matron; i++) await sleep(100)
if (window.__matron) window.__matron.hunt.grace = 1e6
const { plan, hollow } = window.__inner, N = window.__nest, b = window.__rover.sim.current.body
hollow.setState({ open: plan.GATES.map((g) => g.id) })
const V3 = window.__rover.pose.current.position.constructor, CEN = new V3(0, -plan.R_SURF, 0)
const pv = window.__rover.rig.wheels[0].pivot, Q = pv.quaternion.constructor, M4 = pv.matrix.constructor
const pos = () => { const t = b.translation(); return new V3(t.x, t.y, t.z) }
const put = (p, fwd) => { const up = p.clone().sub(CEN).normalize(), f = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize(); b.setTranslation(p, true); b.setRotation(new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up))), true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true) }
const q = new URLSearchParams(location.search)
const want = q.get('edges')?.split(','), from = +(q.get('from') || 0), to_ = +(q.get('to') || 99)
const out = { bad: [], rows: [] }
let all = [], sum = 0
for (const [ix, e] of N.edges().entries()) {
  if ((want && !want.includes(e.id)) || ix < from || ix >= to_) continue
  const on = (s, l = 0.5) => { const x = Math.min(e.pts.length - 1.001, Math.max(0, s / 2.4)), i = Math.floor(x); return e.pts[i].p.clone().lerp(e.pts[i + 1].p, x - i).addScaledVector(e.pts[i].up, l) }
  for (let k = 0; k < 16; k++) { put(on(1, 1.3), on(5).sub(on(1))); await sleep(100) }
  await sleep(500)
  const ft = []; let last = performance.now(), run = true
  const tick = () => { const n = performance.now(); ft.push(n - last); last = n; if (run) requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  let s = 1, off = 0, still = 0
  const t0 = performance.now()
  key('keydown', 'KeyW')
  while (performance.now() - t0 < e.len * 500 + 9000) {
    await sleep(50)
    const p = pos()
    let best = 1e9, far = s
    for (let k = s - 3; k < s + 10; k += 0.5) { const d = p.distanceTo(on(k)); if (d < best) { best = d; far = k } }
    still = far > s + 0.05 ? 0 : still + 1
    s = Math.max(s, far); off = Math.max(off, best)
    if (s > e.len - 7 || still > 160) break
    const r = b.rotation(), u = p.clone().sub(CEN).normalize(), f = new V3(1, 0, 0).applyQuaternion(new Q(r.x, r.y, r.z, r.w))
    const to = on(s + 6).sub(p); to.addScaledVector(u, -to.dot(u)).normalize()
    const side = f.clone().cross(u).dot(to), v = b.linvel(), sp = Math.hypot(v.x, v.y, v.z)
    key(sp > 6.5 ? 'keyup' : 'keydown', 'KeyW')
    key('keyup', 'KeyA'); key('keyup', 'KeyD')
    if (side > 0.07) key('keydown', 'KeyD'); else if (side < -0.07) key('keydown', 'KeyA')
  }
  run = false
  key('keyup', 'KeyW'); key('keyup', 'KeyA'); key('keyup', 'KeyD')
  ft.shift()
  const so = [...ft].sort((a, c) => a - c)
  all.push(...ft); sum++
  const row = `${e.id} ${Math.round(s)}/${Math.round(e.len)} m ${Math.round((performance.now() - t0) / 1000)} s off ${off.toFixed(1)} fps ${Math.round(1000 / (ft.reduce((a, c) => a + c, 0) / ft.length))} p99 ${Math.round(so[Math.floor(so.length * 0.99)])}`
  out.rows.push(row)
  if (s < e.len - 8) { out.bad.push(row); await shot('stuck-' + e.id) }
}
all.sort((a, c) => a - c)
out.total = { tunnels: sum, done: sum - out.bad.length, fps: Math.round(1000 / (all.reduce((a, c) => a + c, 0) / all.length)), median: +all[all.length >> 1].toFixed(1), p95: +all[Math.floor(all.length * 0.95)].toFixed(1), p99: +all[Math.floor(all.length * 0.99)].toFixed(1), worst: Math.round(all[all.length - 1]) }
return out
