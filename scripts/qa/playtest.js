// A scripted play session on the production preview, keyboard only, as a player would: drive at turbo,
// slalom, brake hard, reverse, autodrive, get out and walk and run, the cinematic camera, the map, photo
// mode, donuts. For each phase: frame-time percentiles and long frames, and "stuck" moments (throttle held,
// under 1 km/h for 2 s+). Console exceptions are in the qa.mjs log.
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5214/?x=skipstart" scripts/qa/playtest.js shots/pt
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const down = (...cs) => cs.forEach((c) => key('keydown', c))
const up = (...cs) => cs.forEach((c) => key('keyup', c))
const tap = async (c) => {
  key('keydown', c)
  await sleep(60)
  key('keyup', c)
}
await tap('Space')
await sleep(6000)

const speed = () => parseFloat(document.querySelector('.speedo__value b')?.textContent ?? '0') || 0
let frames = [],
  last = performance.now(),
  phase = 'idle',
  throttle = false,
  slow = 0,
  stuck = []
const tick = () => {
  const t = performance.now()
  frames.push(t - last)
  if (throttle && speed() < 1) {
    slow += t - last
    if (slow > 2000 && !stuck.includes(phase)) stuck.push(phase)
  } else slow = 0
  last = t
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
// Frames over 150 ms, with the phase and the scripts that ran in them (Long Animation Frames API).
const long = []
new PerformanceObserver((l) => {
  for (const e of l.getEntries())
    if (e.duration > 150)
      long.push({
        phase,
        ms: Math.round(e.duration),
        render: Math.round(e.renderStart ? e.startTime + e.duration - e.renderStart : 0),
        scripts: e.scripts.map((x) => `${Math.round(x.duration)} ${x.invoker} ${x.sourceFunctionName}@${x.sourceCharPosition}`),
      })
}).observe({ type: 'long-animation-frame', buffered: false })
const results = {}
const run = async (name, fn, shotAt) => {
  phase = name
  frames = []
  slow = 0
  await fn(shotAt)
  const s = [...frames].sort((a, b) => a - b)
  const q = (p) => Math.round(s[Math.floor(p * (s.length - 1))] * 10) / 10
  results[name] = {
    fps: Math.round((1000 * frames.length) / frames.reduce((a, b) => a + b, 0)),
    p50: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    max: q(1),
    over33: frames.filter((f) => f > 33).length,
    over50: frames.filter((f) => f > 50).length,
    kmh: speed(),
  }
}
const hold = async (ms, shotName, at = 0.5) => {
  await sleep(ms * at)
  if (shotName) await shot(shotName)
  await sleep(ms * (1 - at))
}

await run('turbo', async () => {
  throttle = true
  down('KeyW', 'ShiftLeft')
  await hold(10000, 'turbo')
  up('KeyW', 'ShiftLeft')
  throttle = false
})
await run('slalom', async () => {
  throttle = true
  down('KeyW', 'ShiftLeft')
  for (let k = 0; k < 10; k++) {
    const c = k % 2 ? 'KeyA' : 'KeyD'
    down(c)
    await sleep(900)
    if (k === 5) await shot('slalom')
    up(c)
  }
  up('KeyW', 'ShiftLeft')
  throttle = false
})
await run('brake', async () => {
  down('Space')
  await hold(2000, 'brake')
  up('Space')
})
await run('reverse', async () => {
  throttle = true
  down('KeyS')
  await hold(3000)
  up('KeyS')
  throttle = false
})
await run('autodrive', async () => {
  await tap('KeyQ')
  await hold(18000, 'autodrive', 0.4)
  await tap('KeyW')
})
await run('cinematic', async () => {
  await tap('KeyR')
  throttle = true
  down('KeyW')
  await hold(8000, 'cinematic')
  up('KeyW')
  throttle = false
  await tap('KeyR')
})
await run('map', async () => {
  await tap('Tab')
  await hold(2000, 'map')
  await tap('Tab')
  await sleep(800)
})
await run('photo', async () => {
  await tap('KeyP')
  await hold(2000)
  await tap('KeyP')
  await sleep(500)
})
await run('donuts', async () => {
  throttle = true
  down('KeyW', 'ShiftLeft', 'KeyA')
  await hold(8000, 'donuts', 0.97)
  up('KeyW', 'ShiftLeft', 'KeyA')
  throttle = false
})
// On foot last: the walk doesn't bring the astronaut back within reach of the rover.
await run('onfoot', async () => {
  await tap('KeyF')
  await sleep(800)
  down('KeyW')
  await hold(4000, 'walk')
  down('ShiftLeft')
  await hold(3000, 'run')
  up('ShiftLeft', 'KeyW')
  up('KeyS')
  await sleep(1000)
})
return { results, stuck, long, heapMB: Math.round(performance.memory?.usedJSHeapSize / 1e6) }
