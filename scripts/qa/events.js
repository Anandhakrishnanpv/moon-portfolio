// The moon's hidden events (dev server): force each in turn and shoot it.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/events.js shots/ev
for (let i = 0; i < 1800; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(4000)
const R = window.__rover,
  p = R.pose.current,
  C = window.__cam,
  E = window.__moonEvents
const eye = () => p.position.clone().addScaledVector(p.frame.up, 2.0)
const log = []
// The watcher, from the rover, then close up.
window.__moonEvent('watcher')
await sleep(1200)
const wp = E.watcher.root.position.clone()
log.push(['watcher', E.st.kind, Math.round(wp.distanceTo(p.position))])
C.fov(50)
C.set(
  eye().toArray(),
  wp
    .clone()
    .addScaledVector(
      wp
        .clone()
        .setY(wp.y + 191)
        .normalize(),
      1.4,
    )
    .toArray(),
)
await sleep(1500)
await shot('watcher')
C.fov(28)
await sleep(600)
await shot('watcher-tele')
// Approach: move the rover to 15 m from it: it should go, and the world bend.
const b = R.sim.current.body
const to = p.position.clone().lerp(wp, 0.6).addScaledVector(p.frame.up, 0.8)
b.setTranslation({ x: to.x, y: to.y, z: to.z }, true)
b.setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(700)
C.fov(55)
C.set(eye().toArray(), wp.clone().addScaledVector(p.frame.up, 1.6).toArray())
await sleep(300)
await shot('watcher-vanish')
const { story } = await import('/src/experience/world/story.ts')
log.push(['trip', Math.round(story.trip * 100) / 100])
await sleep(4000)
// Lights over the horizon.
window.__moonEvent('lights')
await sleep(2500)
const lp = E.lights[0].position.clone()
C.fov(45)
C.set(eye().toArray(), lp.toArray())
await sleep(800)
await shot('lights')
await sleep(12000)
window.__moonEvent('streak')
await sleep(1400)
C.fov(55)
C.set(eye().toArray(), E.saucer.position.toArray())
await sleep(200)
await shot('streak')
C.release()
C.fov(62)
return log
