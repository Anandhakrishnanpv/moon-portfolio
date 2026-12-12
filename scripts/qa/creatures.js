// The Deep's void creatures and the owner's dotted figure in the Heart Hall: go down, look at them, GPU time.
// Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5233/?x=skipstart,noperf,fixres" scripts/qa/creatures.js benchmarks/shots/cr
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(4000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { mouthFrame } = await import('/src/experience/cave/CaveMouth.tsx')
const { useCave } = await import('/src/stores/cave.ts')
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0)) // (the app's own timer: utils/gpuTimer.ts)
const out = {}
const fps = async (ms = 2000) => { let n = 0; const t0 = performance.now(); let worst = 0, last = t0; await new Promise((r) => { const k = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; n++; t - t0 < ms ? requestAnimationFrame(k) : r() }; requestAnimationFrame(k) }); return { fps: Math.round((n / (performance.now() - t0)) * 10000) / 10, worstMs: Math.round(worst) } }
const gpu = async () => { const g = []; for (let k = 0; k < 12; k++) { g.push(gpuFrameMs()); await sleep(150) } const v = g.filter((x) => x > 0); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const R = window.__rover, W = window.__cam
const body = () => R.sim.current.body
const info = () => ({ tris: window.__gl?.info?.render?.triangles, calls: window.__gl?.info?.render?.calls })
const m = mouthFrame()
const L = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(m.q).add(m.origin)
body().setTranslation(L(0, 1.2, 22), true); body().setRotation(m.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)), true)
body().setLinvel({ x: 0, y: 0, z: 0 }, true); body().setAngvel({ x: 0, y: 0, z: 0 }, true); R.sim.current.state.reset = true
await sleep(3000)
key('keydown', 'KeyW')
for (let i = 0; i < 200 && useCave.getState().phase === 'surface'; i++) await sleep(100)
key('keyup', 'KeyW')
for (let i = 0; i < 300 && useCave.getState().phase !== 'below'; i++) await sleep(100)
out.phase = useCave.getState().phase
await sleep(6000)
const lay = await import('/src/experience/cave/layout.ts')
const U = new THREE.Vector3(...lay.U0)
const C = (x, y, z) => U.clone().add(new THREE.Vector3(x, y, z)).toArray()
const views = {}
const look = async (name, from, at) => { W.set(C(...from), C(...at)); await sleep(1800); await shot(name); views[name] = { ...(await fps()), gpu: await gpu(), ...info() } }
await look('heart-wide', [0, 10, 56], [0, 16, -10])
const { FIGURE_AT: F } = await import('/src/experience/cave/figurePlace.ts')
await look('heart-figure', [F[0] * 0.15, 8, F[2] * 0.15], [F[0], 13, F[2]])
await look('heart-side', [-50, 14, 10], [10, 14, -20])
const cr = window.__creatures
out.creatures = cr ? cr.map((c) => c.pos.map((v) => +v.toFixed(1))) : null
if (cr) for (const i of [0, 3, 6]) { const p = cr[i].pos; await look('creature-' + i, [p[0] + 24, p[1] + 9, p[2] + 18], [p[0], p[1] + 4, p[2]]) }
else for (const k of ['crystal', 'grotto', 'gallery']) { const c = lay.CHAMBERS.find((c) => c.kind === k); const r = Math.min(c.rx, c.rz); await look('ch-' + k, [c.x + r * 0.7, c.floor + 6, c.z + r * 0.5], [c.x - r * 0.3, c.floor + 2.5, c.z - r * 0.2]) }
// they move: where they are 6 s later, and none inside the rock
if (cr) { await sleep(6000); out.moved = cr.map((c, i) => +Math.hypot(c.pos[0] - out.creatures[i][0], c.pos[2] - out.creatures[i][2]).toFixed(1)) }
out.views = views
W.release()
return out
