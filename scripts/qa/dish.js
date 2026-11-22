// The rover's dish and its keep-out (dev server): the clearance table, then the dish forced to aim forward
// and low (toward the astronaut) and to sweep round — shots from beside the rover.
// Usage: QA_SIZE=1400,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/dish.js shots/di
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(4000)
const d = window.__dish
const deg = (r) => Math.round((r * 180) / Math.PI)
const table = Array.from({ length: 12 }, (_, i) => `${i * 30}°:${deg(d.minEl((i / 12) * Math.PI * 2))}`)
const C = window.__cam
const p = window.__rover.pose.current
const THREE = await import('/node_modules/.vite/deps/three.js')
const f = p.frame
const fwd = p.forward.clone()
const right = fwd.clone().cross(f.up)
const at = (a, u, r) => p.position.clone().addScaledVector(fwd, a).addScaledVector(f.up, u).addScaledVector(right, r).toArray()
// Force the brain toward forward-low (the astronaut), watch it refuse; then a full sweep.
d.mode = 'search'
let worst = 99
for (const [n, az] of [['fwd', 0], ['fwd-left', 0.6], ['left', 1.57], ['back', 3.14]]) {
  for (let k = 0; k < 40; k++) {
    d['target'] = { az, el: 0.15 }
    d.dwell = 99
    await sleep(50)
    worst = Math.min(worst, d.el.value - d.minEl(d.az.value))
  }
  C.set(at(0.2, 1.3, 4.2), at(-0.4, 1.4, 0))
  await sleep(250)
  await shot(n)
}
return { table: table.join(' '), worstMarginDeg: deg(worst) }
