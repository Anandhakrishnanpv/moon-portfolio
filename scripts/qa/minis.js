// The mini workers (minis/Minis.tsx): a village close up and from above, the Crack, a racer passing, the village
// at night; and the GPU time with and without them (?x=nominis for the other run).
// Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5291/?x=skipstart,noperf,fixres" scripts/qa/minis.js benchmarks/shots/minis
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(15000)
const { CENTRE, chartPoint } = await import('/src/experience/world/planet.ts')
const { VILLAGES, CRACK } = await import('/src/content/villages.ts')
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0))
const gpu = async () => { const g = []; for (let k = 0; k < 20; k++) { g.push(gpuFrameMs()); await sleep(100) } const v = g.filter((x) => x > 0); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }
const cam = window.__cam
const clock = window.__clock
clock.held = true
clock.t = 160
const up = (p) => p.clone().sub(CENTRE).normalize()
const at = (x, z, h = 0) => { const p = chartPoint(x, z); return p.addScaledVector(up(p), h) }
const out = {}
const view = async (name, from, to) => {
  cam.set(from.toArray(), to.toArray())
  await sleep(3000)
  out[name] = await gpu()
  await shot(name)
}
for (const v of [VILLAGES[0], VILLAGES[3], VILLAGES[4]]) {
  await view(`${v.id}-near`, at(v.x + 14, v.z + 16, 3), at(v.x, v.z, 0.5))
  await view(`${v.id}-above`, at(v.x + 40, v.z + 45, 30), at(v.x, v.z))
}
await view('crack', at(CRACK.x + 30, CRACK.z + 70, 14), at(CRACK.x, CRACK.z, 6))
const m = window.__minis
if (m?.racers?.length) {
  const r = m.racers[0]
  const p = r.pos.clone().addScaledVector(r.fwd, 30).addScaledVector(up(r.pos), 2).addScaledVector(r.up.clone().cross(r.fwd), 6)
  cam.set(p.toArray(), r.pos.toArray())
  await sleep(600)
  await shot('racer')
}
out.summary = m?.summary?.()
out.standings = m?.standings?.map((s) => `${s.name}:${s.laps}`).join(' ')
clock.t = 900
const v = VILLAGES[3]
await view('nursery-night', at(v.x + 14, v.z + 16, 3), at(v.x, v.z, 0.5))
out.nightSummary = m?.summary?.()
await view('crack-night', at(CRACK.x + 30, CRACK.z + 70, 14), at(CRACK.x, CRACK.z, 6))
cam.release()
return out
