// The day and night clock (world/daynight.ts, world/sunClock.ts): the same two views at eight hours, with the GPU
// time at each. Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5291/?x=skipstart,noperf,fixres" scripts/qa/clock.js benchmarks/shots/clock
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(12000)
const { CENTRE } = await import('/src/experience/world/planet.ts')
const { STATION_POS } = await import('/src/experience/stations/stationPlace.ts')
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0))
const gpu = async () => { const g = []; for (let k = 0; k < 20; k++) { g.push(gpuFrameMs()); await sleep(100) } const v = g.filter((x) => x > 0); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }
const cam = window.__cam
const clock = window.__clock
clock.held = true
const up = (p) => p.clone().sub(CENTRE).normalize()
const s0 = STATION_POS[0], s2 = STATION_POS[2]
const toward = (a, b, m) => b.clone().sub(a).normalize().multiplyScalar(m)
const views = {
  near: [s0.clone().add(toward(s0, s2, -30)).addScaledVector(up(s0), 6), s0],
  wide: [s2.clone().add(toward(s2, s0, 120)).addScaledVector(up(s2), 45), s2],
}
const out = {}
// sunrise+, the designed morning, mid-morning, noon, afternoon, sunset, dusk, midnight
for (const t of [20, 55, 160, 300, 440, 585, 625, 900]) {
  clock.t = t
  for (const [name, [from, at]] of Object.entries(views)) {
    cam.set(from.toArray(), at.toArray())
    await sleep(2500)
    out[`${name}-${t}`] = await gpu()
    await shot(`${name}-${t}`)
  }
}
cam.release()
return out
