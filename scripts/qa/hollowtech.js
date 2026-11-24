// The Hollow Moon's machines, voices and field technology, worked as a player works them (E): compiled build
// with hooks. `only=`: machines,field,voices. `keys=` limits the machines.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5215/?x=skipstart&only=machines" scripts/qa/hollowtech.js shots/tk
Object.defineProperty(navigator, 'userActivation', { get: () => ({ hasBeenActive: true, isActive: true }) })
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, bubbles: true }))
const press = async (c) => { key('keydown', c); await sleep(80); key('keyup', c) }
await press('Space'); await sleep(2500)
window.__loadInner()
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const st = document.createElement('style')
st.textContent = 'body *{visibility:hidden!important} canvas[data-engine],.prompt,.prompt *{visibility:visible!important}'
document.head.appendChild(st)
const q = new URLSearchParams(location.search), only = (q.get('only') || 'machines,field,voices').split(',')
const { plan, hollow, kit } = window.__inner, T = window.__tech, W = window.__cam
hollow.setState({ open: plan.GATES.map((g) => g.id) })
const V3 = window.__rover.pose.current.position.constructor, b = window.__rover.sim.current.body
const pv = window.__rover.rig.wheels[0].pivot, Q = pv.quaternion.constructor, M4 = pv.matrix.constructor
const CEN = new V3(0, -plan.R_SURF, 0)
const at = (r, t, l) => new V3(...plan.chartPoint(r, t, l))
const pos = () => { const p = b.translation(); return new V3(p.x, p.y, p.z) }
const hold = async (p, ms) => {
  const up = p.clone().sub(CEN).normalize(), f = new V3(1, 0.3, 0.2); f.addScaledVector(up, -f.dot(up)).normalize()
  const qq = new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up)))
  for (let k = 0; k < ms / 100; k++) { b.setTranslation(p, true); b.setRotation(qq, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); await sleep(100) }
}
const out = {}
await hold(at(60, 40, 1.5), 9000)
// the loudness reaching the speakers
const rms = (() => { const A = T.audio?.(); if (!A) return null; const an = A.ctx.createAnalyser(); an.fftSize = 2048; A.master.connect(an); const d = new Float32Array(2048); return () => { an.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((a, c) => a + c * c, 0) / d.length) } })()
out.audio = rms ? window.__tech.audio().ctx.state : 'none'
const loud = async (ms) => { let m = 0; for (let i = 0; i < ms / 60; i++) { m = Math.max(m, rms?.() ?? 0); await sleep(60) } return +m.toFixed(4) }
if (only.includes('machines')) {
  out.machines = []
  const ks = q.get('keys')?.split(',') ?? plan.CHAMBERS.map((c) => c.key)
  for (const k of ks) {
    const m = T.machines.get(k), c = plan.CHAMBERS.find((x) => x.key === k), f = kit.chamberFrame(c)
    if (!m) { out.machines.push([k, 'missing']); continue }
    const X = m.pos.clone().addScaledVector(f.x, -4).addScaledVector(f.z, 1).addScaledVector(f.up, k === 'heart' ? 1 : 0.3)
    await hold(X, 1500); await sleep(400)
    const near = T.useTech.getState().near
    const prompt = document.querySelector('.prompt')?.textContent ?? ''
    await press('KeyE'); const l = await loud(4200)
    W.set(m.pos.clone().addScaledVector(f.x, -6.2).addScaledVector(f.z, 1.8).addScaledVector(f.up, 2.2).toArray(), m.pos.clone().addScaledVector(f.up, 1.2).toArray())
    await sleep(1800); await shot(String(c.n).padStart(2, '0') + '-' + k)
    const on = [m.on, +m.power.toFixed(2)]
    await press('KeyE'); await sleep(3000)
    out.machines.push([c.n, k, near === k ? 'in reach' : near, on, 'loud', l, 'off', !m.on, +m.power.toFixed(2), prompt.slice(0, 40)].join(' '))
  }
}
if (only.includes('field')) {
  out.rings = []
  for (const r of T.B.rings) {
    W.set(new V3(5, 4, 12).applyMatrix4(r.M).toArray(), new V3(0, 3.2, 0).applyMatrix4(r.M).toArray())
    await hold(new V3(0, 1.4, 2.5).applyMatrix4(r.M), 1500); await sleep(500); await shot('ring-' + r.name.replace(/ /g, ''))
    const a = pos(); await press('KeyE'); await sleep(3600)
    const p = pos(), d = p.clone().sub(CEN).normalize(), ch = plan.dirToChart([d.x, d.y, d.z])
    out.rings.push([r.name, 'moved', Math.round(a.distanceTo(p)), 'to', ch.map(Math.round).join('/'), 'height', +(p.distanceTo(CEN) - plan.R_IN).toFixed(1)].join(' '))
  }
  out.wells = []
  for (const [i, w] of T.B.wells.entries()) {
    const up = w.m.pos.clone().sub(CEN).normalize()
    await hold(w.m.pos.clone().addScaledVector(up, 1.3), 1200); await sleep(500)
    const side = new V3(0.4, 0.2, 1); side.addScaledVector(up, -side.dot(up)).normalize()
    W.set(w.m.pos.clone().addScaledVector(side, 12).addScaledVector(up, 4).toArray(), w.m.pos.clone().addScaledVector(up, 3).toArray())
    await sleep(300); await press('KeyE'); let h = 0
    for (let k = 0; k < 60; k++) { h = Math.max(h, pos().distanceTo(CEN) - plan.R_IN); if (k === 22 && i < 2) await shot('well-' + i); await sleep(90) }
    await sleep(3500)
    const u2 = pos().sub(CEN).normalize(), o = b.rotation(), yy = new V3(0, 1, 0).applyQuaternion(new Q(o.x, o.y, o.z, o.w))
    out.wells.push(['height', +h.toFixed(1), 'upright', +yy.dot(u2).toFixed(2)].join(' '))
  }
  const s = T.B.sentinels[0]
  const sp = s.g.position.clone(), su = sp.clone().sub(CEN).normalize()
  const sd = new V3(1, 0.2, 0.3); sd.addScaledVector(su, -sd.dot(su)).normalize()
  await hold(sp.clone().addScaledVector(su, -s.lift + 1.2).addScaledVector(sd, 6), 1500)
  W.set(sp.clone().addScaledVector(sd, 13).addScaledVector(su, -3).toArray(), sp.clone().addScaledVector(su, -3).toArray())
  await sleep(1600); await shot('sentinel'); out.sentinel = +s.seen.toFixed(2)
  if (!T.B.pylons?.[0]) return out
  const p = T.B.pylons[0], pu = p.at.clone().sub(CEN).normalize(), ps = new V3(0.3, 0.1, 1); ps.addScaledVector(pu, -ps.dot(pu)).normalize()
  await hold(p.at.clone().addScaledVector(ps, 9).addScaledVector(pu, 1.2), 800)
  W.set(p.at.clone().addScaledVector(ps, 13).addScaledVector(pu, 4).toArray(), p.at.clone().addScaledVector(pu, 4).toArray())
  for (let k = 0; k < 80 && !p.l.visible; k++) await sleep(50)
  await shot('pylon'); out.pylon = p.next < 99
}
if (only.includes('voices')) {
  await hold(at(60, 40, 1.5), 1000)
  const n0 = T.voiceLog.length; await sleep(45000)
  out.voices = { unpromptedIn45s: T.voiceLog.length - n0, log: T.voiceLog.slice(0, 12).map((v) => v.voice + ': ' + v.text), each: [] }
  for (const v of ['whisper', 'elder', 'chitter', 'choir', 'child', 'machine', 'mimic']) { const t0 = performance.now(); const d = T.speak('you were expected', v, { near: 0.8, over: true }); const ms = performance.now() - t0; out.voices.each.push([v, +d.toFixed(1) + 's', 'made in', Math.round(ms) + 'ms', 'loud', await loud(1800)].join(' ')); await sleep(1500) }
}
W.release()
return out
