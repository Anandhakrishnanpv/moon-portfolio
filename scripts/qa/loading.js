// Loading as a visitor sees it (run against the production preview with ?x=withstart): first paint,
// the start's "Press Enter" up (the world loaded behind the montage), pressed at once, then the world
// playable (the loader gone). Also
// what was downloaded by each point. Times in ms from navigation.
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5211/?x=withstart" scripts/qa/loading.js x
const kb = (n) => Math.round(n / 1024)
const bytes = () =>
  performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || r.encodedBodySize || 0), 0) +
  (performance.getEntriesByType('navigation')[0]?.transferSize || 0)
const paint = () => Object.fromEntries(performance.getEntriesByType('paint').map((p) => [p.name, Math.round(p.startTime)]))
let ready = null,
  clicked = null,
  playable = null,
  beforeClickKB = null
for (let i = 0; i < 1200; i++) {
  if (document.querySelector('.start__press')) {
    ready = Math.round(performance.now())
    break
  }
  await sleep(50)
}
beforeClickKB = kb(bytes())
document.querySelector('.start__press')?.click()
clicked = Math.round(performance.now())
for (let i = 0; i < 2400; i++) {
  if (document.querySelector('.loader.is-done')) {
    playable = Math.round(performance.now())
    break
  }
  await sleep(50)
}
const js = performance.getEntriesByType('resource').filter((r) => r.name.endsWith('.js'))
return {
  paint: paint(),
  playReadyMs: ready,
  clickedMs: clicked,
  playableMs: playable,
  playableAfterClickMs: playable && playable - clicked,
  downloadedBeforePlayKB: beforeClickKB,
  downloadedTotalKB: kb(bytes()),
  jsFiles: js.map((r) => [r.name.split('/').pop(), kb(r.encodedBodySize || 0), Math.round(r.responseEnd)]),
}
