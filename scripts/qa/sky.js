// Phase 7: the sky at the epoch — the default view, Earth up close, and the planets.
const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 120; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(500) }
await sleep(1500)
await shot('default')
const R = window.__rover, C = window.__cam
const p = R.pose.current.position
// A direction from altitude/azimuth (° from north through east) in the scene's frame (x east, z south).
const dir = (alt, az) => { const a = alt * Math.PI / 180, z = az * Math.PI / 180; return [Math.cos(a) * Math.sin(z), Math.sin(a), -Math.cos(a) * Math.cos(z)] }
const look = (alt, az, fov) => { const d = dir(alt, az); const o = [p.x, p.y + 1.5, p.z]; C.set(o, [o[0] + d[0] * 50, o[1] + d[1] * 50, o[2] + d[2] * 50], true); C.fov(fov) }
look(28.55, 307.09, 2.6); await sleep(600); await shot('earth')
look(38, 330, 55); await sleep(600); await shot('planets')
look(25, 45, 70); await sleep(600); await shot('east')
return { errs }
