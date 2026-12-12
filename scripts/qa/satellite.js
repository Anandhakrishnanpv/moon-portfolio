// The relay satellite (world/Satellite.tsx): close up, from the ground under it, and from far out with the moon.
// Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5233/?x=skipstart,noperf,fixres" scripts/qa/satellite.js benchmarks/shots/sat
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
for (let i = 0; i < 300 && !window.__satellite; i++) await sleep(100)
const S = window.__satellite
if (!S) return 'no satellite'
await sleep(3000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { CENTRE, PLANET_R } = await import('/src/experience/world/planet.ts')
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0)) // (the app's own timer: utils/gpuTimer.ts)
const gpu = async () => { const g = []; for (let k = 0; k < 12; k++) { g.push(gpuFrameMs()); await sleep(150) } const v = g.filter((x) => x > 0); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }
const W = window.__cam
const out = { views: {} }
const p0 = S.position.clone()
await sleep(4000)
out.movedIn4s = +S.position.distanceTo(p0).toFixed(1)
out.altitude = +(S.position.distanceTo(CENTRE) - PLANET_R).toFixed(1)
const up = (S.position.clone().sub(CENTRE)).normalize()
const earth = new THREE.Vector3(0, 1, 0).applyQuaternion(S.quaternion)
const side = new THREE.Vector3().crossVectors(up, earth).normalize()
const view = async (name, from, at) => { W.set(from.toArray(), at.toArray()); await sleep(1500); await shot(name); out.views[name] = { gpu: await gpu(), tris: window.__gl?.info?.render?.triangles, calls: window.__gl?.info?.render?.calls } }
const P = () => S.position.clone()
await view('close', P().addScaledVector(side, 110).addScaledVector(earth, -40).addScaledVector(up, 25), P().addScaledVector(earth, 60))
await view('signal', P().addScaledVector(side, 380).addScaledVector(earth, 200), P().addScaledVector(earth, 600))
const ground = CENTRE.clone().addScaledVector(P().sub(CENTRE).normalize(), PLANET_R + 6).addScaledVector(side, 120)
await view('from-ground', ground, P())
await view('far', CENTRE.clone().addScaledVector(up, 900).addScaledVector(side, 2600), CENTRE.clone().addScaledVector(up, 500))
W.release()
await sleep(1500)
out.views.normal = { gpu: await gpu() }
return out
