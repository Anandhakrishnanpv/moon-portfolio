// The caves (experience/cave/): the mouth on the surface, driving in, the descent, the chambers below and
// their frame rate, then the lift back up — and that the caves are gone again after.
// Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf,fixres" scripts/qa/caves.js shots/cv
// (GPU ms per frame from the renderer's timer queries: steadier than the frame rate when other work shares the GPU)
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(4000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { mouthFrame } = await import('/src/experience/cave/CaveMouth.tsx')
const { useCave } = await import('/src/stores/cave.ts')
const out = {}
const fps = async (ms = 3000) => { let n = 0; const t0 = performance.now(); let worst = 0, last = t0; await new Promise((r) => { const k = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; n++; t - t0 < ms ? requestAnimationFrame(k) : r() }; requestAnimationFrame(k) }); return { fps: Math.round((n / (performance.now() - t0)) * 10000) / 10, worstMs: Math.round(worst) } }
const { gpuFrameMs } = await import('/src/utils/gpuTimer.ts')
const gpu = async () => { const g = []; for (let k = 0; k < 10; k++) { g.push(gpuFrameMs()); await sleep(150) } const v = g.filter((x) => x > 0); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const R = window.__rover, W = window.__cam
const body = () => R.sim.current.body
const tri = () => window.__gl?.info?.render?.triangles
const calls = () => window.__gl?.info?.render?.calls
out.surfaceStart = { ...(await fps()), tris: tri(), calls: calls() }
// ── the mouth ──
const m = mouthFrame()
const L = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(m.q).add(m.origin)
const p0 = L(0, 1.2, 22)
const q0 = m.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2))
body().setTranslation(p0, true); body().setRotation(q0, true); body().setLinvel({ x: 0, y: 0, z: 0 }, true); body().setAngvel({ x: 0, y: 0, z: 0 }, true)
R.sim.current.state.reset = true
await sleep(3000)
W.set(L(-9, 6, 22).toArray(), L(0, 3, -2).toArray()); await sleep(1500); await shot('mouth')
W.set(L(2, 2, 9).toArray(), L(0, 2, -6).toArray()); await sleep(1200); await shot('mouth-in')
out.surfaceMouth = { ...(await fps(2000)), gpu: await gpu(), tris: tri(), calls: calls() }
W.release()
// ── drive in ──
const t0 = performance.now()
key('keydown', 'KeyW')
let phase = 'surface'
for (let i = 0; i < 200 && phase === 'surface'; i++) { await sleep(100); phase = useCave.getState().phase }
key('keyup', 'KeyW')
out.triggeredAfterS = (performance.now() - t0) / 1000
if (phase === 'surface') { out.fail = 'never went in'; return out }
let tb = performance.now()
for (let i = 0; i < 300 && useCave.getState().phase !== 'below'; i++) await sleep(100)
out.descentS = (performance.now() - tb) / 1000
out.phase = useCave.getState().phase
await sleep(2500)
const pos = R.pose.current.position
out.arrivalPos = pos.toArray().map((v) => +v.toFixed(1))
await shot('arrival')
out.arrival = { ...(await fps()), gpu: await gpu(), tris: tri(), calls: calls() }
// ── look round the caves ──
const lay = await import('/src/experience/cave/layout.ts')
const U = new THREE.Vector3(...lay.U0)
const C = (x, y, z) => U.clone().add(new THREE.Vector3(x, y, z)).toArray()
const views = {}
const pick = (k) => lay.CHAMBERS.find((c) => c.kind === k)
for (const k of ['heart', 'crystal', 'ruin', 'fungal', 'lake', 'choir', 'shaft', 'gallery', 'grotto']) {
  const c = pick(k)
  const r = Math.min(c.rx, c.rz)
  W.set(C(c.x + r * 0.7, c.floor + Math.min(6, c.h * 0.35), c.z + r * 0.5), C(c.x - r * 0.3, c.floor + 2.5, c.z - r * 0.2))
  await sleep(1500)
  await shot('ch-' + k)
  views[k] = { ...(await fps(2000)), gpu: await gpu(), tris: tri(), calls: calls() }
}
// a tunnel
const t = lay.TUNNELS[5]
const a = t.path[1], b = t.path[4]
W.set(C(a[0], a[1] + 2.2, a[2]), C(b[0], b[1] + 1.5, b[2])); await sleep(1500); await shot('tunnel')
views.tunnel = { ...(await fps(2000)), gpu: await gpu(), tris: tri(), calls: calls() }
out.views = views
// ── drive about a little (the physics on the cave's rock) ──
W.release()
await sleep(2500)
const before = R.pose.current.position.clone()
key('keydown', 'KeyW'); const drive = fps(5000); await sleep(5000); key('keyup', 'KeyW')
out.driving = await drive
out.droveM = +R.pose.current.position.distanceTo(before).toFixed(1)
out.afterDriveY = +(R.pose.current.position.y - U.y).toFixed(2)
await shot('driving')
// ── back up the lift ──
const pad = lay.LIFT_PAD
body().setTranslation({ x: U.x + pad.x + 14, y: U.y + pad.y + 1, z: U.z + pad.z }, true); R.sim.current.state.reset = true
await sleep(1500)
body().setTranslation({ x: U.x + pad.x, y: U.y + pad.y + 1, z: U.z + pad.z }, true); body().setLinvel({ x: 0, y: 0, z: 0 }, true); R.sim.current.state.reset = true
for (let i = 0; i < 150 && useCave.getState().phase !== 'surface'; i++) await sleep(100)
await sleep(2500)
out.back = useCave.getState().phase
out.caveGone = !(function f(o) { if (o.userData?.cave) return true; return o.children.some(f) })(window.__scene)
await shot('back')
out.surfaceAfter = { ...(await fps()), gpu: await gpu(), tris: tri(), calls: calls() }
return out
