// The radar (dev server): at the start, driving toward a station, and on foot away from the rover.
// Crops of the bottom-left corner. Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/radar.js shots/rd
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(3500)
await shot('start')
key('keydown', 'KeyW'); await sleep(4000); key('keyup', 'KeyW'); await sleep(800)
await shot('drive')
key('keydown', 'KeyF'); await sleep(60); key('keyup', 'KeyF'); await sleep(1500)
key('keydown', 'KeyS'); await sleep(3500); key('keyup', 'KeyS'); await sleep(600)
await shot('foot')
return 'ok'
