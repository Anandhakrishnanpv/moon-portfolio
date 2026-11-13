// Main-thread stalls while the world loads behind the start page: from the moment PLAY is ready, a
// 50 ms heartbeat for 30 s; every gap over 250 ms is a stall (the page frozen: animations stop, clicks
// wait). Run against the production preview with ?x=withstart.
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5211/?x=withstart" scripts/qa/stalls.js x
for (let i = 0; i < 400; i++) {
  const b = document.querySelector('.start__play')
  if (b && !b.disabled) break
  if (i === 2) document.querySelector('.start')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })) // (skip the intro)
  await sleep(50)
}
const t0 = performance.now()
const gaps = []
let last = t0,
  frames = 0
const raf = () => {
  frames++
  if (performance.now() - t0 < 30000) requestAnimationFrame(raf)
}
requestAnimationFrame(raf)
await new Promise((res) => {
  const id = setInterval(() => {
    const now = performance.now()
    if (now - last > 250) gaps.push([Math.round(last - t0), Math.round(now - last)])
    last = now
    if (now - t0 > 30000) {
      clearInterval(id)
      res()
    }
  }, 50)
})
return {
  playReadyMs: Math.round(t0),
  stalls: gaps,
  longestMs: Math.max(0, ...gaps.map((g) => g[1])),
  stalledMs: gaps.reduce((a, g) => a + g[1], 0),
  framesIn30s: frames,
}
