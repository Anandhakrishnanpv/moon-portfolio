// The astronaut (dev server): out of the rover, standing, walking, running; then a station's hologram guide
// waving as the rover arrives.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/astro.js shots/as
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const tap = async (c) => { key('keydown', c); await sleep(60); key('keyup', c) }
await tap('Space')
await sleep(3000)
await tap('KeyF')
await sleep(2500)
await shot('stand')
key('keydown', 'KeyW'); await sleep(1600); await shot('walk')
key('keydown', 'ShiftLeft'); await sleep(1400); await shot('run')
key('keyup', 'ShiftLeft'); key('keyup', 'KeyW'); await sleep(1200)
await tap('KeyF'); await sleep(1500)
const { stationLocal } = await import('/src/experience/stations/stationPlace.ts')
const b = window.__rover.sim.current.body
const p = stationLocal(1, 0, 1.4, 6)
b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
await sleep(4000)
window.__cam.set(stationLocal(1, 3.5, 2.0, 5).toArray(), stationLocal(1, 1.4, 1.1, 0.6).toArray())
await sleep(800)
await shot('guide')
return 'ok'
