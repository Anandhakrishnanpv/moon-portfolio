// The pause map (components/PauseMap.tsx): open with Tab (the game pauses), set a waypoint by clicking,
// close; the guide then leads to the waypoint (magenta marker, route), autodrive drives there along the
// route, and reaching it clears it.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/pausemap.js shots/pm
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const tap = async (c) => {
  key('keydown', c)
  await sleep(60)
  key('keyup', c)
}
await tap('Space')
await sleep(6000)
const { useCustomWaypoint } = await import('/src/systems/route/target.ts')
const { guide } = await import('/src/systems/route/guide.ts')
const out = {}
await tap('Tab')
await sleep(4000) // (the picture bakes in a worker the first time)
const c = document.querySelector('.pmap__canvas')
out.open = !!c
const frames0 = window.__gl.info.render.frame
await sleep(1000)
out.pausedFrames = window.__gl.info.render.frame - frames0
await shot('map')
// Click ~45 m east-north-east of the player (2.2 px/m at the start).
const W = innerWidth,
  H = innerHeight
const at = { clientX: W / 2 + (window.__qaDX ?? 95), clientY: H / 2 + (window.__qaDY ?? -30), button: 0, pointerId: 1, bubbles: true }
c.dispatchEvent(new PointerEvent('pointermove', at))
c.dispatchEvent(new PointerEvent('pointerdown', at))
c.dispatchEvent(new PointerEvent('pointerup', at))
await sleep(600)
out.waypoint = !!useCustomWaypoint.getState().point
await shot('map-waypoint')
await tap('Escape')
await sleep(2500)
out.closed = !document.querySelector('.pmap')
out.marker = document.querySelector('.wpmark')?.innerText.replace(/\n/g, ' ')
out.objective = document.querySelector('.objective__text')?.innerText.split('\n')[0]
out.route = guide.route && Math.round(guide.route.length)
await shot('after')
await tap('KeyQ')
for (let k = 0; k < 60; k++) {
  await sleep(1000)
  if (!useCustomWaypoint.getState().point) {
    out.reachedAfter = k + 1
    break
  }
  if (k === 6) await shot('driving')
}
out.cleared = !useCustomWaypoint.getState().point
out.objective2 = document.querySelector('.objective__text')?.innerText.split('\n')[0]
return out
