// The horror, checked (compiled build with hooks). `only=` look,hunt,capture,scares,camera,map,fps
// Usage: QA_LIMIT=400 QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5215/?x=skipstart&only=look" scripts/qa/horror.js shots/h
Object.defineProperty(navigator, 'userActivation', { get: () => ({ hasBeenActive: true, isActive: true }) })
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }))
const press = async (c) => { key('keydown', c); await sleep(80); key('keyup', c) }
await press('Space'); await sleep(2500)
window.__loadInner()
for (let i = 0; i < 1500; i++) { if (window.__inner?.ready?.() && window.__matron) break; await sleep(100) }
const q = new URLSearchParams(location.search), only = (q.get('only') || 'look').split(',')
const { plan, hollow, kit } = window.__inner, N = window.__nest, H = window.__matron, W = window.__cam
hollow.setState({ open: plan.GATES.map((g) => g.id) })
const V3 = window.__rover.pose.current.position.constructor, b = window.__rover.sim.current.body, CEN = new V3(0, -plan.R_SURF, 0)
const pv = window.__rover.rig.wheels[0].pivot, Q = pv.quaternion.constructor, M4 = pv.matrix.constructor
const at = (r, t, l) => new V3(...plan.chartPoint(r, t, l))
const pos = () => { const t = b.translation(); return new V3(t.x, t.y, t.z) }
const put = (p, f0) => { const up = p.clone().sub(CEN).normalize(), f = f0.clone().addScaledVector(up, -f0.dot(up)).normalize(); b.setTranslation(p, true); b.setRotation(new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up))), true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true) }
const hold = async (p, f, ms) => { for (let k = 0; k < ms / 100; k++) { put(p, f); await sleep(100) } }
const E = (id) => N.edges().find((e) => e.id === id)
const hide = () => { const st = document.createElement('style'); st.id = 'qh'; st.textContent = 'body *{visibility:hidden!important} canvas[data-engine],.horror,.horror *{visibility:visible!important}'; document.head.appendChild(st) }
const out = {}
const tunnel = E('hub1-observatory'), i0 = Math.floor(tunnel.pts.length * 0.45)
const L = (j, l = 1.3) => tunnel.pts[j].p.clone().addScaledVector(tunnel.pts[j].up, l)
H.hunt.grace = 999
await hold(L(i0), L(i0 + 2).sub(L(i0)), 6000)
/** Stands her `m` points along the tunnel, facing the rover. */
const stand = (j, mode) => { H.hunt.grace = 0; H.st.placed = true; H.st.p.copy(tunnel.pts[j].p); H.st.f.copy(pos()).sub(H.st.p); H.hunt.mode = mode; H.st.t = 0; H.st.lost = 0; H.st.plan = 0; H.st.path = [] }
if (only.includes('look')) {
  hide()
  await hold(L(i0), L(i0 + 2).sub(L(i0)), 1000)
  for (const [n, mode, off, h, look, t] of [['front', 'alert', [0, 4.2], 2.2, 2.2, 700], ['face', 'alert', [0.35, 1.7], 3.0, 2.95, 900], ['side', 'search', [4.2, 0.4], 2, 1.9, 900], ['back', 'search', [1.6, -3.6], 2.6, 2, 900], ['threequarter', 'chase', [2.4, 3.4], 1.5, 2, 800]]) {
    // (held on the spot: her feet walk, the rover stays 14 m off)
    const j = i0 + 6
    await hold(L(i0), L(i0 + 2).sub(L(i0)), 200)
    const c = { stop: false }
    const keep = (async () => { while (!c.stop) { put(L(i0), L(i0 + 2).sub(L(i0))); H.st.p.copy(tunnel.pts[j].p); if (H.hunt.mode !== mode) { H.hunt.mode = mode; H.st.t = 0 } if (mode === 'alert' && H.st.t > 1) H.st.t = 0.2; await sleep(16) } })()
    stand(j, mode); await sleep(300)
    const f = H.st.f.clone().normalize(), up = tunnel.pts[j].up, x = up.clone().cross(f)
    const o = tunnel.pts[j].p
    W.set(o.clone().addScaledVector(x, off[0]).addScaledVector(f, off[1]).addScaledVector(up, h).toArray(), o.clone().addScaledVector(up, look).addScaledVector(f, n === 'face' ? 0.9 : 0.2).toArray())
    await sleep(t); await shot('look-' + n)
    c.stop = true; await keep
  }
  W.release()
}
if (only.includes('hunt')) {
  // does she see, roar, chase at ten kilometres an hour; can she be outrun; does she lose you
  await hold(L(i0), L(i0 + 2).sub(L(i0)), 800)
  stand(i0 + 8, 'stalk')
  const modes = []; let t0 = performance.now()
  while (performance.now() - t0 < 3600) { if (modes.at(-1) !== H.hunt.mode) modes.push(H.hunt.mode); put(L(i0), L(i0 + 2).sub(L(i0))); await sleep(40) }
  // her speed, measured, chasing a held rover far back along the tunnel
  stand(i0 + 13, 'chase'); let d0 = null, tA = 0; const sp = []
  for (let k = 0; k < 90; k++) { put(L(i0 - 8 < 2 ? 2 : i0 - 8), L(i0).sub(L(i0 - 1))); const p = H.st.p.clone(); const n = performance.now(); if (d0) sp.push(p.distanceTo(d0) / ((n - tA) / 1000)); d0 = p; tA = n; await sleep(50) }
  sp.sort((a, c) => a - c); out.hunt = { modes, kmh: +(sp[sp.length >> 1] * 3.6).toFixed(1) }
  // through three kinds of place: does she get anywhere (from a room, by a junction, along a tunnel)
  out.reach = []
  for (const [n, place] of [['command', at(plan.CHAMBERS[0].rho - 9, 0, 1.6)], ['brood', at(78, 182, 1.4)], ['hangar', at(128 - 10, 320, 1.6)]]) {
    const ok = H.N.map((_, i) => i)
    await hold(place, at(10, 5, 1).sub(place), 2500)
    let bi = 0, bd = 1e9
    for (const i of ok) { const d = H.N[i].p.distanceTo(place); if (d > 26 && d < 60 && d < bd && !H.N[i].room) { bd = d; bi = i } }
    H.hunt.grace = 0; H.st.placed = true; H.st.p.copy(H.N[bi].p); H.st.f.copy(place).sub(H.st.p); H.hunt.mode = 'chase'; H.st.plan = 0; H.st.lost = 0; H.st.path = []
    const t1 = performance.now(); let got = 0
    while (performance.now() - t1 < 45000) { put(place, at(10, 5, 1).sub(place)); H.st.lost = 0; if (H.hunt.mode !== 'chase' && H.st.caught <= 0) H.hunt.mode = 'chase'; await sleep(60); if (H.st.caught > 0) { got = (performance.now() - t1) / 1000; break } }
    out.reach.push([n, 'from', Math.round(bd), 'm', got ? 'caught in ' + got.toFixed(1) + ' s' : 'not caught: ' + Math.round(H.st.p.distanceTo(place)) + ' m off, path ' + Math.round(H.st.pd)].join(' '))
    if (H.st.caught > 0) { H.st.caught = 18.3; await sleep(900) }
    H.hunt.grace = 999
  }
}
if (only.includes('capture')) {
  hide()
  await hold(L(i0), L(i0 + 2).sub(L(i0)), 800)
  stand(i0 + 4, 'chase'); H.st.los = true
  const t0 = performance.now()
  while (H.st.caught <= 0 && performance.now() - t0 < 12000) { put(L(i0), L(i0 + 2).sub(L(i0))); await sleep(30) }
  out.caughtAfter = +((performance.now() - t0) / 1000).toFixed(1)
  let k = 0
  for (const t of [0.5, 1.1, 3.2, 4.6, 7.0, 9.6, 11.2, 12.6, 13.8, 16]) { while (H.st.caught > 0 && H.st.caught < t) await sleep(16); await shot('cap-' + String(k++).padStart(2, '0') + '-' + t) }
  const t1 = performance.now(); while (H.st.caught > 0 && performance.now() - t1 < 9000) await sleep(50)
  const d = pos().sub(CEN).normalize()
  out.after = { mode: H.hunt.mode, cut: !!H.cinema.cut, at: plan.dirToChart([d.x, d.y, d.z]).map(Math.round), ui: H.useHunt.getState() }
}
if (only.includes('scares')) {
  hide()
  out.scares = []
  const S = window.__scare.st
  for (const kind of ['lunge', 'drop', 'cross', 'behind', 'crawl']) {
    H.hunt.grace = 0; H.hunt.mode = 'stalk'; H.st.placed = true; H.st.p.copy(at(300, 120, 0))
    let ok = false
    for (const id of ['hub0-ai', 'bio-forest', 'core-cryo', 'lifesupport-fallen', 'shield-lake', 'plaza-hub0']) {
      const e = E(id), j = Math.floor(e.pts.length * 0.4), P = (n, l = 1.3) => e.pts[n].p.clone().addScaledVector(e.pts[n].up, l)
      await hold(P(j), P(j + 2).sub(P(j)), 1800)
      S.last = kind; S.next = 0
      const t0 = performance.now()
      while (performance.now() - t0 < 2500 && !S.kind) { put(P(j), P(j + 2).sub(P(j))); H.hunt.grace = 0; if (S.next > 0.2) { S.last = kind; S.next = 0 } await sleep(40) }
      if (!S.kind) continue
      const at0 = { lunge: 0.92, drop: 0.5, cross: 0.4, behind: 0.3, crawl: 1.2 }[kind]
      if (kind === 'behind') { const u = e.pts[j].up; await sleep(200); out.behindAt = +S.from.distanceTo(pos()).toFixed(1) }
      while (S.kind && S.t < at0) { put(P(j), P(j + 2).sub(P(j))); await sleep(16) }
      await shot('scare-' + kind); out.scares.push(kind + ' in ' + id); ok = true
      const t2 = performance.now(); while (S.kind && performance.now() - t2 < 12000) await sleep(60)
      break
    }
    if (!ok) out.scares.push(kind + ' NEVER')
  }
}
if (only.includes('camera')) {
  // free look: drag, the view turns and stays turned
  H.hunt.grace = 999
  const ctl = []
  await hold(L(i0), L(i0 + 2).sub(L(i0)), 1500)
  const dirOf = () => { const p = W.pose(); return new V3(p[3] - p[0], p[4] - p[1], p[5] - p[2]).normalize() }
  const d0 = dirOf()
  const pt = document.querySelector('canvas[data-engine]')
  // (the touch path: the same as a finger)
  window.__touchLook ? window.__touchLook(260, 0) : pt && 0
  out.camera = { hook: !!window.__touchLook }
  for (let k = 0; k < 8; k++) { window.__touchLook?.(60, 0); put(L(i0), L(i0 + 2).sub(L(i0))); await sleep(60) }
  await sleep(900)
  out.camera.turned = Math.round((Math.acos(Math.max(-1, Math.min(1, d0.dot(dirOf())))) * 180) / Math.PI)
  await shot('cam-turned')
  for (let k = 0; k < 8; k++) { window.__touchLook?.(0, -60); put(L(i0), L(i0 + 2).sub(L(i0))); await sleep(60) }
  await sleep(700); await shot('cam-up')
}
if (only.includes('map')) {
  H.hunt.grace = 999
  await hold(at(54, 18, 1.4), at(70, 18, 1.4).sub(at(54, 18, 1.4)), 3500); await shot('map-mini')
  const c = plan.CHAMBERS[7], f = kit.chamberFrame(c)
  const X = f.origin.clone().addScaledVector(f.z, c.r + 12).addScaledVector(f.up, -1.5)
  await hold(X, f.z.clone().negate(), 3000); await shot('map-sign')
  await hold(f.origin.clone().addScaledVector(f.z, c.r - 5).addScaledVector(f.up, 1.2), f.z.clone().negate(), 1500); await shot('map-title')
  await press('Tab'); await sleep(1200); await shot('map-full'); await press('Tab'); await sleep(800)
  const u = window.__under.useUnder.getState(); out.map = { place: u.place, sub: u.sub, objective: u.objective, route: window.__under.underMap.route.length }
}
if (only.includes('fps')) {
  out.fps = []
  for (const [n, set] of [['tunnel', () => { H.hunt.grace = 999; H.st.placed = false }], ['chased', () => { stand(i0 + 8, 'chase') }]]) {
    await hold(L(i0), L(i0 + 2).sub(L(i0)), 1200); set()
    const ft = []; let last = performance.now(); const t0 = last
    await new Promise((r) => { const f = () => { const x = performance.now(); ft.push(x - last); last = x; put(L(i0), L(i0 + 2).sub(L(i0))); if (n === 'chased') { H.st.p.copy(tunnel.pts[i0 + 4].p); if (H.hunt.mode !== 'chase') H.hunt.mode = 'chase' } x - t0 > 4000 ? r() : requestAnimationFrame(f) }; requestAnimationFrame(f) })
    ft.shift(); const m = ft.reduce((a, c) => a + c, 0) / ft.length; ft.sort((a, c) => a - c)
    out.fps.push([n, Math.round(1000 / m), 'median', ft[ft.length >> 1].toFixed(1), 'p95', ft[Math.floor(ft.length * 0.95)].toFixed(1)].join(' '))
  }
}
return out
