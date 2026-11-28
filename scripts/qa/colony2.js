// The colony at scale (dev build, ?x=skipstart): how many, how long a shift's walking takes to plan, frames in a busy
// chamber and a cavern; the surface parties and the ship's crew pictured.
const $ = (s) => document.querySelector(s)
for (let i = 0; i < 900; i++) { if ($('.loader.is-done')) break; await sleep(100) }
await sleep(2500); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); await sleep(2500)
const st = document.createElement('style'); st.textContent = '.game-ui,.site,.mute{display:none!important}'; document.head.appendChild(st)
const out = {}
const b = window.__rover.sim.current.body, V3 = window.__rover.pose.current.position.constructor, C = window.__cam
const run = async (ms) => { const t = []; let on = true, l = 0; const f = (n) => { if (l) t.push(n - l); l = n; on && requestAnimationFrame(f) }; requestAnimationFrame(f); await sleep(ms); on = false; t.sort((a, b) => a - b); return { fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(0), p99: t[(t.length * 0.99) | 0] | 0, worst: t.at(-1) | 0, calls: window.__gl.info.render.calls, tris: window.__gl.info.render.triangles } }
const park = async (p, ms) => { for (let k = 0; k < ms / 100; k++) { b.setTranslation(p, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); if (window.__scare) window.__scare.st.next = 999; await sleep(100) } }
// the surface: each party, from a few metres
for (let i = 0; i < 100 && !window.__surfaceKeepers; i++) await sleep(100)
const S = window.__surfaceKeepers
out.surface = S?.ones.length
if (S) {
  const frame = (o) => { const up = o.p.clone().sub(S.centre).normalize(); const f = o.f.clone(); const side = new V3().crossVectors(up, f); return { up, f, side } }
  const look = async (o, n, far = 5) => {
    const { up, f, side } = frame(o)
    await park(o.p.clone().addScaledVector(f, -far * 2.2).addScaledVector(side, 4).addScaledVector(up, 1.5), 2500)
    C.set(o.p.clone().addScaledVector(f, far).addScaledVector(side, far * 0.6).addScaledVector(up, 1.8).toArray(), o.p.clone().addScaledVector(up, 1).toArray(), true)
    await sleep(1500); await shot(n)
  }
  await look(S.ones[0], 'party')
  await look(S.ones[5], 'party2')
  if (window.__alien) {
    window.__alien.land(); await sleep(5000)
    out.crewShown = S.keepers.filter((k) => k.root.visible).length
    await look(S.ones.find((x) => x.ship), 'shipcrew', 7)
    await look(S.ones.filter((x) => x.ship)[3], 'shipcrew2', 6)
  }
  C.release()
}
window.__loadInner()
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const { plan, hollow } = window.__inner
hollow.setState({ open: plan.GATES.map((g) => g.id) })
for (let i = 0; i < 300; i++) { if (window.__colony) break; await sleep(100) }
const col = window.__colony
out.members = col.members.length
const room = col.members.find((m) => m.spot?.place === 'Main Science Laboratory') ?? col.members[120]
await park(room.p.clone().addScaledVector(room.up, 1.3), 3500)
out.room = { place: room.spot?.place, ...(await run(4000)), drawn: col.drawn.size }
await shot('room')
// a shift change: everyone at once
const t0 = performance.now(); col.st.t += 300 * 0.5; await sleep(100)
out.shiftQueued = col.st.queue.length
out.shift = await run(5000)
out.queueLeft = col.st.queue.length
out.walking = col.members.filter((m) => m.path.length).length
return out
