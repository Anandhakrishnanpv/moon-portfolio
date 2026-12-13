// GPU time by the Skills station from the rover's own camera (the satellites, the starship and the rest in view
// as they come). Compare runs with and without ?x=nosat. Usage: QA_HIGHGPU=1 QA_SIZE=1920,1080
// QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5233/?x=skipstart,noperf,fixres" scripts/qa/skillsgpu.js shots/sk
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(6000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { STATIONS } = await import('/src/content/stations.ts')
const { STATION_POS } = await import('/src/experience/stations/stationPlace.ts')
const { CENTRE, PLANET_R } = await import('/src/experience/world/planet.ts')
const { heightAtDir } = await import('/src/experience/terrain/heightfield.ts')
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0))
const R = window.__rover
const at = STATION_POS[STATIONS.findIndex((s) => s.id === 'skills')]
const d = at.clone().sub(CENTRE).normalize()
// a little off the station, on the ground
const side = new THREE.Vector3(1, 0, 0).projectOnPlane(d).normalize()
const p = d.clone().multiplyScalar(PLANET_R).addScaledVector(side, 30).normalize()
const pos = CENTRE.clone().addScaledVector(p, PLANET_R + heightAtDir(p.x, p.y, p.z) + 1.2)
const b = R.sim.current.body
b.setTranslation(pos, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); R.sim.current.state.reset = true
await sleep(9000)
const runs = []
for (let r = 0; r < 4; r++) { const g = []; for (let k = 0; k < 20; k++) { g.push(gpuFrameMs()); await sleep(100) } const v = g.filter((x) => x > 0).sort((a, b) => a - b); runs.push(v.length ? Math.round(v[v.length >> 1] * 100) / 100 : null); await sleep(400) }
await shot('view')
return { gpu: runs, sats: (window.__satellites || []).length, tris: window.__gl?.info?.render?.triangles, calls: window.__gl?.info?.render?.calls }
