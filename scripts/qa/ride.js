// Key 2: the Perseverance-class ride (rover/PercyRide.tsx) in place of the buggy and back; the frame rate driving
// each. Usage: QA_HIGHGPU=1 node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf" scripts/qa/ride.js ride
const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(4000)
const gl = document.createElement('canvas').getContext('webgl2')
const dbg = gl?.getExtension('WEBGL_debug_renderer_info')
const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?'
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
const press2 = async (code) => {
  key(code, true)
  await sleep(80)
  key(code, false)
}
const speed = () => document.querySelector('.hud__speed b')?.textContent
const buggyShown = () => {
  let p = window.__rover?.rig?.wheels?.[0]?.pivot
  while (p && p.visible) p = p.parent
  return !p
}
// Frame times over `ms`, driving forward with a turn in the middle.
const drive = async (ms) => {
  const times = []
  let last = performance.now(),
    run = true
  const tick = () => {
    const t = performance.now()
    times.push(t - last)
    last = t
    if (run) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  key('KeyW', true)
  await sleep(ms * 0.4)
  key('KeyA', true)
  await sleep(ms * 0.3)
  key('KeyA', false)
  key('KeyD', true)
  await sleep(ms * 0.3)
  key('KeyD', false)
  key('KeyW', false)
  run = false
  const s = [...times].sort((a, b) => a - b),
    q = (p) => Math.round(s[Math.floor(p * (s.length - 1))] * 10) / 10
  return { fps: Math.round((1000 * times.length) / times.reduce((a, b) => a + b, 0)), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), over25: times.filter((t) => t > 25).length }
}
const stop = async () => {
  key('Space', true)
  await sleep(2500)
  key('Space', false)
}
const out = { gpu }
await shot('0-buggy')
out.buggyBefore = buggyShown()
out.buggy = await drive(10000)
await stop()
await press2('Digit2')
await sleep(2500)
out.afterTwo = buggyShown()
await shot('1-percy')
key('KeyW', true)
await sleep(2500)
key('KeyA', true)
await sleep(900)
await shot('2-percy-turning')
key('KeyA', false)
key('KeyW', false)
await stop()
out.percy = await drive(10000)
out.percySpeed = speed()
await stop()
await shot('3-percy-stopped')
await press2('Digit2')
await sleep(1200)
out.afterBack = buggyShown()
await shot('4-buggy-again')
out.errs = errs
return out
