// The Keepers at work, pictured in their places (dev build, ?x=skipstart): one of each caste, framed on its drawn body;
// frames while they're about. Scares and the hunt held off.
const $ = (s) => document.querySelector(s)
for (let i = 0; i < 900; i++) { if ($('.loader.is-done')) break; await sleep(100) }
await sleep(2500); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); await sleep(2000)
window.__loadInner()
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const { plan, hollow } = window.__inner, b = window.__rover.sim.current.body, V3 = window.__rover.pose.current.position.constructor, C = window.__cam
hollow.setState({ open: plan.GATES.map((g) => g.id) })
const st = document.createElement('style'); st.textContent = '.game-ui,.site,.mute{display:none!important}'; document.head.appendChild(st)
const park = async (p, ms) => { for (let k = 0; k < ms / 100; k++) { b.setTranslation(p, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); if (window.__scare) window.__scare.st.next = 999; await sleep(100) } }
const out = {}
for (let i = 0; i < 300; i++) { if (window.__colony) break; await sleep(100) }
const col = window.__colony
out.members = col?.members.length
if (!col) return out
const run = async (ms) => { const t = []; let on = true, l = 0; const f = (n) => { if (l) t.push(n - l); l = n; on && requestAnimationFrame(f) }; requestAnimationFrame(f); await sleep(ms); on = false; t.sort((a, b) => a - b); return { fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(0), p99: t[(t.length * 0.99) | 0] | 0, calls: window.__gl.info.render.calls, tris: window.__gl.info.render.triangles, drawn: col.drawn.size } }
const want = (location.search.match(/only=([a-z,]+)/)?.[1] ?? 'miner,harvester,tender,cook,watcher,engineer,hauler').split(',')
for (const caste of want) {
  const m = col.members.filter((x) => x.caste === caste && !x.path.length && x.phase === 'work')[+(location.search.match(/pick=(d)/)?.[1] ?? 0)] ?? col.members.find((x) => x.caste === caste)
  if (!m) continue
  const up = m.up.clone(), f = m.f.clone(), side = new V3().crossVectors(up, f)
  // the rover a few metres off, facing it; the game's own camera behind
  const from = m.p.clone().addScaledVector(f, -6.5).addScaledVector(side, 1.5).addScaledVector(up, 1.2)
  const fw = m.p.clone().sub(from); fw.addScaledVector(up, -fw.dot(up)).normalize()
  const z3 = new V3().crossVectors(fw, up)
  const m4 = new (window.__scene.matrixWorld.constructor)().makeBasis(fw, up, z3)
  const Q = new (window.__scene.quaternion.constructor)().setFromRotationMatrix(m4)
  C.release()
  for (let k = 0; k < 30; k++) { b.setTranslation(from, true); b.setRotation({ x: Q.x, y: Q.y, z: Q.z, w: Q.w }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); if (window.__scare) window.__scare.st.next = 999; await sleep(100) }
  await sleep(1200)
  out[caste] = { phase: m.phase, task: m.spot?.task, place: m.spot?.place, walking: m.path.length > 0, drawn: !!col.drawn.get(m.id) }
  await shot(caste)
  if (caste === 'miner') out.fps = await run(3000)
}
C.release()
return out
