// The Hollow Moon's city (dev server): the megacity, the skyhooks, the maglev and its hub, the skywalks, the
// Suspended City, the Ancient Observatory and the Fallen Civilisation (inner/city/). The rover is held on
// the inner ground near each subject (so the hollow's light is on) and a free camera shoots it.
// Optional ?only=1,3,5 picks views by number. Reports the city's stats.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/city.js shots/ce
for (let i = 0; i < 1200; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
const P0 = window.__rover.pose.current
if (new URLSearchParams(location.search).has('clean')) { const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden!important} canvas[data-engine]{visibility:visible!important}'; document.head.appendChild(st) }
const V3 = P0.position.constructor
const pv = window.__rover.rig?.wheels?.[0]?.pivot
const Q = pv.quaternion.constructor, M4 = pv.matrix.constructor
window.__loadInner?.()
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const { plan } = window.__inner
const b = window.__rover.sim.current.body
const W = window.__cam
const log = []
const C = new V3(0, -plan.R_SURF, 0)
const cp = (rho, th, lift) => new V3(...plan.chartPoint(rho, th, lift))
const hold = async (p, fwd, ms) => {
  const up = p.clone().sub(C).normalize()
  const f = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize()
  const q = new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up)))
  for (let k = 0; k < ms / 100; k++) {
    b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
    await sleep(100)
  }
}
const views = [
  // [name, rover (rho, th), camera (rho, th, lift), target (rho, th, lift)]
  ['overview', [30, 160], [18, 200, 30], [78, 30, 8]],
  ['street', [95, 128], [95, 128, 2.6], [72, 150, 16]],
  ['hub', [30, 160], [28, 160, 5], [36, 180, 9]],
  ['skyhook', [95, 158], [95, 156, 3], [80, 166, 26]],
  ['suspended', [60, 186], [58, 188, 2.5], [75, 200, 34]],
  ['observatory', [160, 98], [164, 98, 5], [188, 98, 17]],
  ['fallen', [160, 214], [168, 211, 6], [190, 215, 3]],
  ['skywalk', [50, 10], [64, 6, 15.6], [64, 30, 14.5]],
  ['aerial', [70, 110], [40, 70, 44], [88, 140, 0]],
  ['maglev', [95, 140], [92, 132, 9], [85, 150, 8]],
]
const only = new URLSearchParams(location.search).get('only')
const pick = only ? only.split(',').map(Number) : null
for (const [i, [name, rv, cam, tgt]] of views.entries()) {
  if (pick && !pick.includes(i + 1)) continue
  const p = cp(rv[0], rv[1], 1.3)
  await hold(p, cp(tgt[0], tgt[1], 0).sub(p), 2200)
  W.set(cp(...cam).toArray(), cp(...tgt).toArray()); await sleep(2200)
  await shot(`${i + 1}-${name}`)
  log.push([i + 1, name, 'ok'])
}
W.release()
const city = window.__city
log.push(['stats', city?.stats])
const lc = window.__inner?.throat?.landing
if (lc) log.push(['throat landing (rho, th)', plan.dirToChart(lc.clone().sub(C).normalize().toArray()).map((x) => +x.toFixed(1))])
return log
