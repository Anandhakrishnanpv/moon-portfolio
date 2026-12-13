// GPU time from fixed views over the busiest places of the worker rovers (experience/workers), to compare with
// ?x=noworkers: the landing yard close, the Skills yard from above, the lane out of Skills toward the landing point.
// Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5291/?x=skipstart,noperf,fixres[,noworkers]" scripts/qa/workersgpu.js benchmarks/shots/wgpu
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(12000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { CENTRE } = await import('/src/experience/world/planet.ts')
const { STATION_POS } = await import('/src/experience/stations/stationPlace.ts')
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0))
const gpu = async () => { const g = []; for (let k = 0; k < 24; k++) { g.push(gpuFrameMs()); await sleep(100) } const v = g.filter((x) => x > 0); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }
const cam = window.__cam
const up = (p) => p.clone().sub(CENTRE).normalize()
const out = {}
const view = async (name, from, at) => { cam.set(from.toArray(), at.toArray()); await sleep(2500); out[name] = await gpu(); await shot(name) }
const s0 = STATION_POS[0], s2 = STATION_POS[2]
const toward = (a, b, m) => b.clone().sub(a).normalize().multiplyScalar(m)
await view('landing-yard', s0.clone().add(toward(s0, s2, -30)).addScaledVector(up(s0), 6), s0)
await view('skills-yard', s2.clone().add(toward(s2, s0, 45)).addScaledVector(up(s2), 30), s2)
const mid = s0.clone().lerp(s2, 0.75)
await view('skills-lane', mid.clone().addScaledVector(up(mid), 8), s0.clone().addScaledVector(up(s0), -20))
cam.release()
return out
