// Life in the world (experience/world/Life.tsx, dev server): a launch climbing over the horizon (the camera
// beside the rover, looking toward the site), a shuttle passing (looking up at it), and the sky.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/life.js shots/lf
let loaded = false
for (let i = 0; i < 600; i++) {
  if ((loaded = !!document.querySelector('.loader.is-done'))) break
  await sleep(100)
}
if (!loaded) return 'stalled'
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(5000)
const { frameAt } = await import('/src/experience/world/planet.ts')
const C = window.__cam
const p = window.__rover.pose.current.position.clone(),
  f = frameAt(p)
// Wait for a launch 8–14 s in, then look toward it.
for (let i = 0; i < 600; i++) {
  const k = window.__launch?.k ?? 0
  if (k > 8 && k < 14) break
  await sleep(100)
}
const r = window.__launch.rocket.position.clone()
C.set(p.clone().addScaledVector(f.up, 2).toArray(), r.toArray())
await sleep(200)
await shot('launch')
await sleep(4000)
C.set(p.clone().addScaledVector(f.up, 2).toArray(), window.__launch.rocket.position.toArray())
await sleep(200)
await shot('launch-later')
// A shuttle: look up at the nearer one.
const ships = window.__ships
const near = ships.map((g) => g.position.clone()).sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0]
C.set(p.clone().addScaledVector(f.up, 2).toArray(), near.toArray())
await sleep(300)
await shot('shuttle')
return { launchK: window.__launch.k, shuttleDist: Math.round(near.distanceTo(p)) }
