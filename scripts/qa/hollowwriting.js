for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space'); await sleep(2500)
window.__loadInner()
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden!important} canvas[data-engine],.collect,.collect *{visibility:visible!important}'; document.head.appendChild(st)
const { plan, kit } = window.__inner, W = window.__cam, V3 = window.__rover.pose.current.position.constructor
const pv = window.__rover.rig.wheels[0].pivot, b = window.__rover.sim.current.body
const at = (r, t, l) => new V3(...plan.chartPoint(r, t, l))
const park = async (p) => { for (let k = 0; k < 14; k++) { b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({x:0,y:0,z:0}, true); await sleep(100) } }
await park(at(40, 60, 2)); await sleep(9000)
W.set(at(22, 60, 13).toArray(), at(19, 85, 0).toArray()); await sleep(2500); await shot('plaza-writing')
W.set(at(22, 130, 9).toArray(), at(0, 0, 14).toArray()); await sleep(2500); await shot('pillar-writing')
W.set(at(40, 60, 4).toArray(), at(60, 70, 44).toArray()); await sleep(2500); await shot('sky-writing')
const spots = window.__inner.stones ?? []
for (const [i, m] of spots.slice(0, 3).entries()) {
  const p = new V3(m[12], m[13], m[14]), up = new V3(m[4], m[5], m[6]), z = new V3(m[8], m[9], m[10])
  await park(p.clone().addScaledVector(z, 6).addScaledVector(up, 2)); await sleep(700)
  W.set(p.clone().addScaledVector(z, 6).addScaledVector(up, 5).toArray(), p.clone().addScaledVector(up, 5).toArray()); await sleep(2500); await shot('stone-' + i)
}
const c = plan.CHAMBERS.find((x) => x.key === 'medical'), f = kit.chamberFrame(c)
const L = (x, y, zz) => f.origin.clone().addScaledVector(f.x, x).addScaledVector(f.up, y).addScaledVector(f.z, zz)
await park(L(0, 1, c.r + 22)); await sleep(800)
W.set(L(5, 3.5, c.r + 18).toArray(), L(-6, 2, c.r + 12).toArray()); await sleep(2500); await shot('door-stones')
W.set(L(c.r + 6, 4, 4).toArray(), L(c.r - 2, 0.5, -6).toArray()); await sleep(2500); await shot('service-deck')
return spots.length
