// The worker rovers (experience/workers/Workers.tsx): at work in a yard, close up; a yard from above; out on a
// lane; and the GPU time with and without them.
// Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5291/?x=skipstart,noperf,fixres" scripts/qa/workers.js benchmarks/shots/workers
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
for (let i = 0; i < 300 && !(window.__workers && window.__workers.network.ready); i++) await sleep(100)
const W = window.__workers
if (!W) return 'no workers'
await sleep(6000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { CENTRE } = await import('/src/experience/world/planet.ts')
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0))
const gpu = async () => { const g = []; for (let k = 0; k < 16; k++) { g.push(gpuFrameMs()); await sleep(120) } const v = g.filter((x) => x > 0); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }
const out = { summary: W.summary(), views: {} }
out.views.normal = { gpu: await gpu(), calls: window.__gl?.info?.render?.calls }
const cam = window.__cam
const view = async (name, from, at, wait = 1500) => { cam.set(from.toArray(), at.toArray()); await sleep(wait); await shot(name); out.views[name] = { gpu: await gpu(), calls: window.__gl?.info?.render?.calls, tris: window.__gl?.info?.render?.triangles } }
const up = (p) => p.clone().sub(CENTRE).normalize()
// close up: a worker inspecting at the landing station (followed a moment: it moves)
const pick = (f) => W.fleet.filter(f).sort((a, b) => a.pos.length() - b.pos.length())[0]
const close = async (name, w, dist = 4.5, side = 0.6) => {
  const u = up(w.pos), left = new THREE.Vector3().crossVectors(u, w.fwd)
  const from = w.pos.clone().addScaledVector(w.fwd, dist).addScaledVector(left, dist * side).addScaledVector(u, 1.6)
  await view(name, from, w.pos.clone().addScaledVector(u, 0.8))
}
let w = pick((w) => w.at === 0 && w.act === 'inspect' && w.visit === 'none') || W.fleet[0]
await close('inspect-close', w)
w = pick((w) => w.at === 2 && w.act === 'drive' && w.speed > 1) || W.fleet[20]
await close('yard-drive', w, 6, -0.8)
// a yard from above-side
const st = W.YARDS[2][0].p, su = up(st)
const yard = W.YARDS[2].reduce((a, s) => a.add(s.p), new THREE.Vector3()).divideScalar(W.YARDS[2].length)
await view('yard-wide', yard.clone().addScaledVector(su, 32).add(new THREE.Vector3(38, 0, 30)), yard)
// a worker out on a lane, from behind and above
w = W.fleet.filter((w) => (w.visit === 'out' || w.visit === 'back') && w.act === 'drive' && w.speed > 3).sort((a, b) => a.pos.distanceTo(st) - b.pos.distanceTo(st))[0]
if (w) {
  const u = up(w.pos)
  await view('lane', w.pos.clone().addScaledVector(w.fwd, -9).addScaledVector(u, 4), w.pos.clone().addScaledVector(w.fwd, 10), 800)
  await view('lane-high', w.pos.clone().addScaledVector(w.fwd, -40).addScaledVector(u, 35), w.pos.clone().addScaledVector(w.fwd, 25), 800)
}
cam.release()
await sleep(2000)
// the radar, close (the landing station's yard), then the pause map: as it opens, and zoomed out
await shot('radar')
const { useMap } = await import('/src/systems/map/pauseMap.ts')
useMap.getState().set(true)
for (let i = 0; i < 80 && !document.querySelector('.pmap'); i++) await sleep(100)
await sleep(2500)
await shot('map')
const cv = document.querySelector('.pmap__canvas')
for (let k = 0; k < 4; k++) { cv.dispatchEvent(new WheelEvent('wheel', { deltaY: 240, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true })); await sleep(120) }
await sleep(800)
await shot('map-wide')
out.mapStats = document.querySelector('.pmap__stats')?.textContent
useMap.getState().set(false)
await sleep(1500)
out.views.normalAfter = { gpu: await gpu() }
out.summary2 = W.summary()
return out
