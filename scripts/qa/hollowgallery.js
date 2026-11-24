// One clean picture (no HUD) of every part of the Hollow Moon that isn't a chamber (chambers.js has those):
// compiled build with hooks. Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5215/?x=skipstart" scripts/qa/hollowgallery.js shots/hg
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
window.__loadInner?.()
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const st = document.createElement('style')
st.textContent = 'body *{visibility:hidden!important} canvas[data-engine]{visibility:visible!important}'
document.head.appendChild(st)
const { plan, kit, hollow, axial, throat: T } = window.__inner
hollow.setState({ open: plan.GATES.map((g) => g.id) })
const V3 = window.__rover.pose.current.position.constructor
const pv = window.__rover.rig.wheels[0].pivot
const Q = pv.quaternion.constructor, M4 = pv.matrix.constructor
const b = window.__rover.sim.current.body
const CEN = new V3(0, -plan.R_SURF, 0)
const W = window.__cam
const at = (rho, th, lift = 0) => new V3(...plan.chartPoint(rho, th, lift))
const hold = async (p, to, ms) => {
  const up = p.clone().sub(CEN).normalize()
  const f = to.clone().sub(p); f.addScaledVector(up, -f.dot(up)).normalize()
  const q = new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up)))
  for (let k = 0; k < ms / 100; k++) {
    b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
    await sleep(100)
  }
}
const done = []
// rover parked at (rho, th); camera from → to (chart points with lift)
const view = async (name, park, from, to) => {
  await hold(at(park[0], park[1], 1.3), at(park[0] + 3, park[1], 1.3), 900)
  await sleep(500)
  W.set(at(...from).toArray(), at(...to).toArray()); await sleep(2200); await shot(name); done.push(name)
}
await sleep(7000) // (the bridges run out)
// the Throat
const road = (s, l = 1) => axial(T.phiAt(s), 20, T.radiusAt(s) + l, new V3())
const ride = async (name, s) => { await hold(road(s), road(s + 3), 1500); W.release(); await sleep(3500); await shot(name); done.push(name) }
await hold(axial(Math.PI, 42, T.r0 + 1, new V3()), axial(Math.PI, 20, T.r0 + 1, new V3()), 2500); await sleep(2500); await shot('01-door'); done.push('01-door')
await ride('02-shaft', T.sVoid * 0.5)
await sleep(500)
await ride('03-reveal', T.sVoid + 30)
await sleep(5000)
await ride('04-bridge', T.sVoid + 150)
await view('05-axis-pillar', [60, 45], [64, 45, 6], [0, 0, 26])
await view('06-arrival-plaza', [24, 60], [27, 96, 12], [4, 20, 4])
await view('07-throat-from-above', [60, 100], [52, 120, 36], [8, 120, 8])
// the land
await view('10-meridian-boulevard', [60, 0], [36, 4, 7], [104, 0, 8])
await view('11-rift', [206, 40], [205, 40, 9], [232, 44, -10])
await view('12-rift-bridge', [206, 0], [203, 4, 8], [230, 359, 0])
await view('13-undercroft', [206, 215], [204, 219, 7], [228, 214, -3])
await view('14-deep', [246, 120], [243, 118, 14], [278, 96, 12])
await view('15-forbidden-depths', [318, 135], [302, 135, 12], [345, 135, 8])
await view('16-crystal-forest', [172, 178], [168, 178, 7], [190, 168, 7])
await view('17-biological-district', [150, 150], [160, 148, 8], [185, 162, 5])
await view('18-black-lake', [252, 270], [250, 272, 10], [280, 270, 0])
await view('19-residential-gardens', [112, 230], [118, 222, 9], [150, 224, 4])
await view('20-ceiling-roots', [160, 190], [150, 160, 12], [176, 172, 38])
// the Heart
const f = kit.chamberFrame(plan.CHAMBERS.find((c) => c.key === 'heart'))
const L = (x, y, z) => f.origin.clone().addScaledVector(f.x, x).addScaledVector(f.up, y).addScaledVector(f.z, z)
await hold(L(8, -28, 14), L(0, -28, 0), 1500); await sleep(800)
W.set(L(10, -26, 14).toArray(), L(0, -20, 0).toArray()); await sleep(2500); await shot('21-heart-floor'); done.push('21-heart-floor')
W.set(L(14, -8, -10).toArray(), L(0, -24, 2).toArray()); await sleep(1800); await shot('22-heart-pit'); done.push('22-heart-pit')
return done
