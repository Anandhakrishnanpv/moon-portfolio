// The two relay satellites (world/Satellite.tsx): each close up and from the ground under it, the rover's own view,
// and GPU time at each. Usage: QA_HIGHGPU=1 QA_SIZE=1600,900 QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5231/?x=skipstart,noperf,fixres" scripts/qa/satellites.js shots/sat
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
for (let i = 0; i < 300 && !window.__satellites?.[1]; i++) await sleep(100)
const SS = window.__satellites
if (!SS?.[1]) return 'no satellites'
await sleep(4000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { CENTRE, PLANET_R } = await import('/src/experience/world/planet.ts')
const { heightAtDir } = await import('/src/experience/terrain/heightfield.ts')
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0))
const gpu = async () => { const g = []; for (let k = 0; k < 15; k++) { g.push(gpuFrameMs()); await sleep(150) } const v = g.filter((x) => x > 0).sort((a, b) => a - b); return v.length ? Math.round(v[v.length >> 1] * 100) / 100 : null }
const out = { rover: await gpu(), sats: [] }
await shot('rover')
const W = window.__cam
for (let i = 0; i < 2; i++) {
  const S = SS[i]
  const P = () => S.position.clone()
  const up = P().sub(CENTRE).normalize()
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(S.quaternion)
  const side = new THREE.Vector3().crossVectors(up, fwd).normalize()
  const info = { altitude: Math.round(S.position.distanceTo(CENTRE) - PLANET_R), views: {} }
  const view = async (name, from) => { W.fov(55); W.set(from.toArray(), P().toArray()); await sleep(1500); await shot(`${i}-${name}`); info.views[name] = await gpu() }
  await view('close', P().addScaledVector(side, 900).addScaledVector(fwd, 500).addScaledVector(up, 250))
  const gd = up.clone().multiplyScalar(PLANET_R).addScaledVector(side, 300).addScaledVector(fwd, -400).normalize()
  out['ground' + i] = Math.round(heightAtDir(gd.x, gd.y, gd.z))
  await view('from-ground', CENTRE.clone().addScaledVector(gd, PLANET_R + heightAtDir(gd.x, gd.y, gd.z) + 3))
  out.sats.push(info)
}
W.release()
return out
