// What runs in the slow frames while driving at turbo (production preview): Chrome's Long Animation
// Frames API — for each frame over 33 ms, its script time, style/layout time and the scripts in it (source
// position: resolve with the build's source maps, scripts/qa/resolve-loaf.mjs).
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5214/?x=skipstart" scripts/qa/loaf.js x
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(6000)
const frames = []
const obs = new PerformanceObserver((l) => {
  for (const e of l.getEntries()) {
    if (e.duration < 33) continue
    frames.push({
      dur: Math.round(e.duration),
      block: Math.round(e.blockingDuration),
      render: Math.round(e.renderStart ? e.startTime + e.duration - e.renderStart : 0),
      style: Math.round(e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0),
      scripts: e.scripts.map((s) => ({
        d: Math.round(s.duration),
        inv: s.invoker,
        fn: s.sourceFunctionName,
        url: (s.sourceURL || '').split('/').pop(),
        pos: s.sourceCharPosition,
      })),
    })
  }
})
obs.observe({ type: 'long-animation-frame', buffered: false })
key('keydown', 'KeyW')
key('keydown', 'ShiftLeft')
for (let k = 0; k < 10; k++) {
  const c = k % 2 ? 'KeyA' : 'KeyD'
  key('keydown', c)
  await sleep(1200)
  key('keyup', c)
}
key('keyup', 'KeyW')
key('keyup', 'ShiftLeft')
await sleep(500)
obs.disconnect()
return { n: frames.length, frames }
