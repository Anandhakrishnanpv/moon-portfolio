// The alien ship's flight (dev server): launch it, sample its height over the ground and distance to the
// pad through the flight, check it never dips below the ground, lands, and leaves footprints.
// Usage: node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/alienflight.js shots/af
for (let i = 0; i < 900; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(3000)
const PL = await import('/src/experience/world/planet.ts')
const A = window.__alien
A.launch()
const out = []
let minAlt = Infinity
for (let k = 0; k < 50; k++) {
  await sleep(1000)
  const o = A.ship()
  if (!o || o.scale.x < 0.5) continue
  const alt = PL.altitude(o.position)
  minAlt = Math.min(minAlt, k < 38 ? alt : Infinity)
  if (k % 5 === 0) out.push([k, Math.round(alt), Math.round(o.position.distanceTo(A.site.ground))])
  if (k === 8) await shot('flight')
}
await sleep(8000)
return { samples: out, minAltInFlight: Math.round(minAlt), prints: A.prints() }
