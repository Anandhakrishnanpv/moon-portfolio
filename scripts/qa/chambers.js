// The Hollow Moon's chambers (dev server): for every chamber that has a builder (inner/chambers/index.ts) —
// or only those listed in localStorage 'qa-chambers' (comma-separated keys, e.g. set by the caller's
// QA_PRE), — the rover is set at the foot of its ramp (so the inner world's lighting is on) and two
// frames are shot: from the forecourt (outside) and from just inside the door.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart&only=surveillance,command" scripts/qa/chambers.js shots/ch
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
const { plan, kit, builders: BUILDERS } = window.__inner
const only = new URLSearchParams(location.search).get('only')
const keys = only ? only.split(',') : Object.keys(BUILDERS)
const b = window.__rover.sim.current.body
const W = window.__cam
const log = []
const hold = async (p, fwd, ms) => {
  const up = p.clone().sub(new V3(0, -plan.R_SURF, 0)).normalize()
  const f = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize()
  const q = new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up)))
  for (let k = 0; k < ms / 100; k++) {
    b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
    await sleep(100)
  }
}
const L = (f, x, y, z) => new V3(f.origin.x, f.origin.y, f.origin.z).addScaledVector(new V3(f.x.x, f.x.y, f.x.z), x).addScaledVector(new V3(f.up.x, f.up.y, f.up.z), y).addScaledVector(new V3(f.z.x, f.z.y, f.z.z), z)
for (const key2 of keys) {
  const c = plan.CHAMBERS.find((x) => x.key === key2)
  if (!c) { log.push([key2, 'no such chamber']); continue }
  const f = kit.chamberFrame(c)
  const R = c.r + 2
  // the rover at the ramp's foot, facing the door
  const foot = L(f, 0, kit.groundY(0, R + 15) + 1.2, R + 15)
  await hold(foot, L(f, 0, 0, 0).sub(foot), 2500)
  await sleep(800)
  W.set(L(f, 0, 9, R + 26).toArray(), L(f, 0, c.h * 0.35, 0).toArray()); await sleep(1600); await shot(`${c.n}-${c.key}-out`)
  W.set(L(f, 2.5, 4.5, c.r - 4).toArray(), L(f, -1, c.h * 0.32, -c.r * 0.6).toArray()); await sleep(1600); await shot(`${c.n}-${c.key}-in`)
  W.set(L(f, -c.r * 0.55, 2.2, -c.r * 0.2).toArray(), L(f, c.r * 0.3, c.h * 0.45, 0).toArray()); await sleep(1600); await shot(`${c.n}-${c.key}-up`)
  log.push([c.n, c.key, 'ok'])
}
W.release()
return log
