// The Hollow Moon, played (dev server): the ground holds wherever roads run; the gates open in order, each by
// what the plan says opens it (and not before); every chamber can be driven into: from its ramp's foot,
// straight at the door, how far in (m from the centre; its radius beside it). `?only=ground,gates,drive`
// Usage: QA_SIZE=1280,720 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/hollowtest.js shots/ht
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
const only = (new URLSearchParams(location.search).get('only') || 'ground,gates,drive').split(',')
window.__loadInner?.()
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
for (let i = 0; i < 300 && !window.__matron; i++) await sleep(100)
if (window.__matron) window.__matron.hunt.grace = 1e6
const { plan, kit, hollow, cinema } = window.__inner
const V3 = window.__rover.pose.current.position.constructor
const pv = window.__rover.rig.wheels[0].pivot
const Q = pv.quaternion.constructor, M4 = pv.matrix.constructor
const b = window.__rover.sim.current.body
const CEN = new V3(0, -plan.R_SURF, 0)
const pos = () => { const t = b.translation(); return new V3(t.x, t.y, t.z) }
const put = (p, fwd) => {
  const up = p.clone().sub(CEN).normalize()
  const f = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize()
  const q = new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up)))
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
}
const hold = async (p, fwd, ms) => { for (let k = 0; k < ms / 100; k++) { put(p, fwd); await sleep(100) } }
const at = (rho, th, lift = 0) => new V3(...plan.chartPoint(rho, th, lift))
const upDot = () => { const r = b.rotation(); const u = pos().sub(CEN).normalize(); return new V3(0, 1, 0).applyQuaternion(new Q(r.x, r.y, r.z, r.w)).dot(u) }
const L = (f, x, y, z) => f.origin.clone().addScaledVector(f.x, x).addScaledVector(f.up, y).addScaledVector(f.z, z)
const out = { cinema: null, ground: [], gates: [], drive: [] }
if (only.includes('ground')) {
  for (const [rho, th] of [[22, 90], [50, 70], [95, 20], [75, 0], [160, 75], [160, 250], [200, 82], [244, 40], [244, 135], [300, 135]]) {
    await hold(at(rho, th, 1.5), at(rho + 2, th, 1.5).sub(at(rho, th, 1.5)), 800)
    await sleep(2200)
    out.ground.push([rho, th, 'r', +pos().distanceTo(CEN).toFixed(2), 'up', +upDot().toFixed(2), Math.round(pos().distanceTo(at(rho, th, 0)) * 10) / 10])
  }
  out.cinema = { inner: cinema.inner, open: +cinema.innerOpen.toFixed(2), light: +cinema.innerLight.toFixed(2) }
}
if (only.includes('gates')) {
  const S = () => [...hollow.getState().open]
  localStorage.removeItem('moon_poto.hollow.v1')
  hollow.setState({ open: [], seen: [] })
  const visit = async (what, rho, th, lift = 1.8) => { await hold(at(rho, th, lift), at(rho - 2, th, lift).sub(at(rho, th, lift)), 900); out.gates.push([what, S().join('+') || 'none']) }
  await visit('core first (must stay shut)', plan.RINGS.tier3, 90, 4)
  await visit('command before AI (must stay shut)', plan.RINGS.tier1, 0, 4)
  await visit('AI', plan.RINGS.tier2, 18, 4)
  await visit('command', plan.RINGS.tier1, 0, 4)
  await visit('hangar relay', plan.RINGS.tier1 + 10, 320, 2)
  await visit('core, Earth not seen (must stay shut)', plan.RINGS.tier3, 90, 4)
  await visit('surveillance', plan.RINGS.tier1, 55, 4)
  await visit('core', plan.RINGS.tier3, 90, 4)
  await visit('fallen', plan.RINGS.tier2 + 12, 215, 2)
  // across the open north bridge, driven
  await sleep(6500)
  await hold(at(208, 0, 1.4), at(214, 0, 1.4).sub(at(208, 0, 1.4)), 1200)
  await sleep(800); key('keydown', 'KeyW'); await sleep(9000); key('keyup', 'KeyW')
  const d = pos().sub(CEN).normalize()
  out.gates.push(['north bridge driven to rho', +plan.dirToChart([d.x, d.y, d.z])[0].toFixed(1), 'r', +pos().distanceTo(CEN).toFixed(1)])
  await shot('bridge')
}
if (only.includes('throat')) {
  // the whole way down, driven: from the shaft's landing to the plaza, steered along the road; its frame times
  const I = window.__inner, T = I.throat
  const on = (s, lift = 1) => I.axial(T.phiAt(s), 20, T.radiusAt(s) + lift, new V3())
  await hold(on(1), on(4).sub(on(1)), 1500)
  await sleep(800)
  const ft = []; let lastT = performance.now(), run = true
  const tick = () => { const n = performance.now(); ft.push(n - lastT); lastT = n; if (run) requestAnimationFrame(tick) }
  requestAnimationFrame(tick)
  key('keydown', 'KeyW')
  let s = 1, far = 0, off = 0
  const t0 = performance.now()
  while (performance.now() - t0 < 150000) {
    await sleep(60)
    const p = pos()
    let best = 1e9
    for (let k = s - 4; k < s + 14; k += 0.5) { const d = p.distanceTo(on(Math.max(0, k), 0.4)); if (d < best) { best = d; far = k } }
    s = Math.max(s, far); off = Math.max(off, best)
    if (s > T.L - 6) break
    const r = b.rotation(), u = p.clone().sub(CEN).normalize()
    const f = new V3(1, 0, 0).applyQuaternion(new Q(r.x, r.y, r.z, r.w))
    const to = on(s + 7, 0).sub(p); to.addScaledVector(u, -to.dot(u)).normalize()
    const side = f.clone().cross(u).dot(to)
    key('keyup', 'KeyA'); key('keyup', 'KeyD')
    if (side > 0.1) key('keydown', 'KeyD'); else if (side < -0.1) key('keydown', 'KeyA')
  }
  key('keyup', 'KeyW'); key('keyup', 'KeyA'); key('keyup', 'KeyD'); run = false
  ft.sort((x, y) => x - y)
  out.throat = { reached: Math.round(s), of: Math.round(T.L), secs: Math.round((performance.now() - t0) / 1000), furthestOff: +off.toFixed(1), r: +pos().distanceTo(CEN).toFixed(1), fps: Math.round(1000 / (ft.reduce((a, c) => a + c, 0) / ft.length)), p99ms: Math.round(ft[Math.floor(ft.length * 0.99)]), worst: Math.round(ft[ft.length - 1]) }
  await shot('throat-end')
}
if (only.includes('heart')) {
  // the Last Descent: in from the Pilgrims' Road, down the spiral, steered along it
  hollow.setState({ open: plan.GATES.map((g) => g.id) }); await sleep(8000)
  const f = kit.chamberFrame(plan.CHAMBERS.find((c) => c.key === 'heart'))
  const RC = 15.6, y0 = kit.groundY(20, 0), D = RC * Math.tan(8 * Math.PI / 180), A0 = -Math.PI / 4 + 0.34
  const way = (a) => L(f, Math.cos(a) * RC, (a <= A0 ? y0 : Math.max(-30, y0 - (a - A0) * D)) + 0.4, Math.sin(a) * RC)
  const gx = (r, lift) => L(f, Math.cos(-Math.PI / 4) * r, kit.groundY(r, 0) + lift, Math.sin(-Math.PI / 4) * r)
  await hold(gx(27, 1.3), gx(20, 1.3).sub(gx(27, 1.3)), 1200); await sleep(800)
  await shot('heart-entry')
  let a = -Math.PI / 4
  const t0 = performance.now()
  while (performance.now() - t0 < 60000) {
    await sleep(60)
    const p = pos()
    let bestD = 1e9, ba = a
    for (let k = a - 0.1; k < a + 0.8; k += 0.03) { const d = p.distanceTo(way(k)); if (d < bestD) { bestD = d; ba = k } }
    a = Math.max(a, ba)
    const u = p.clone().sub(CEN).normalize()
    const r = b.rotation()
    const fw = new V3(1, 0, 0).applyQuaternion(new Q(r.x, r.y, r.z, r.w))
    const to = way(a + 0.42).sub(p); to.addScaledVector(u, -to.dot(u)).normalize()
    const side = fw.clone().cross(u).dot(to)
    key('keyup', 'KeyA'); key('keyup', 'KeyD'); key('keyup', 'KeyW')
    const v = b.linvel(); if (Math.hypot(v.x, v.y, v.z) < 4) key('keydown', 'KeyW')
    if (side > 0.08) key('keydown', 'KeyD'); else if (side < -0.08) key('keydown', 'KeyA')
    if (p.clone().sub(f.origin).dot(f.up) < -28.5) break
  }
  key('keyup', 'KeyW'); key('keyup', 'KeyA'); key('keyup', 'KeyD')
  out.heart = { depth: +pos().sub(f.origin).dot(f.up).toFixed(1), secs: Math.round((performance.now() - t0) / 1000), up: +upDot().toFixed(2) }
  await sleep(1500); await shot('heart-floor')
}
if (only.includes('undercroft')) {
  const cross = async () => {
    await hold(at(204, 215, 1.4), at(212, 215, 1.4).sub(at(204, 215, 1.4)), 1200); await sleep(800)
    key('keydown', 'KeyW')
    out.trace = []
    for (let k = 0; k < 28; k++) {
      await sleep(500)
      const q = pos().sub(CEN), r = q.length(); q.normalize()
      const c = plan.dirToChart([q.x, q.y, q.z])
      out.trace.push([c[0], c[1], r - plan.R_IN].map((v) => +v.toFixed(1)).join('/'))
    }
    key('keyup', 'KeyW')
    const d = pos().sub(CEN).normalize()
    return +plan.dirToChart([d.x, d.y, d.z])[0].toFixed(1)
  }
  hollow.setState({ open: [] }); await sleep(600)
  out.undercroft = { shut: null, open: null }
  await hold(at(204, 215, 1.4), at(212, 215, 1.4).sub(at(204, 215, 1.4)), 900)
  hollow.setState({ open: [] })
  out.undercroft.note = 'the trigger is beside it: open as you arrive'
  hollow.setState({ open: ['undercroft'] }); await sleep(600)
  out.undercroft.open = await cross()
}
if (only.includes('drive')) {
  hollow.setState({ open: plan.GATES.map((g) => g.id) })
  await sleep(6500)
  for (const c of plan.CHAMBERS) {
    const f = kit.chamberFrame(c)
    const z0 = c.r + 2 + 16
    const foot = L(f, 0, kit.groundY(0, z0) + 1.3, z0)
    await hold(foot, L(f, 0, 0, 0).sub(foot), 900)
    await sleep(700)
    key('keydown', 'KeyW')
    let best = 99
    for (let k = 0; k < 75; k++) {
      await sleep(100)
      const p = pos().sub(f.origin)
      const z = p.dot(f.z), x = p.dot(f.x)
      best = Math.min(best, z)
      if (z < c.r * 0.35) break
      void x
    }
    key('keyup', 'KeyW')
    const p = pos().sub(f.origin)
    out.drive.push([c.n, c.key, 'r', c.r, 'reached z', +best.toFixed(1), best < c.r - 3 ? 'IN' : 'BLOCKED', 'x', +p.dot(f.x).toFixed(1), 'y', +p.dot(f.up).toFixed(1), 'up', +upDot().toFixed(2)])
    if (best >= c.r - 3) await shot('blocked-' + c.key)
    key('keydown', 'Space'); await sleep(300); key('keyup', 'Space')
  }
}
return out
