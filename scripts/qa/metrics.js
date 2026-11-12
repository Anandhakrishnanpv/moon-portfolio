// Runtime metrics for the audit (run against the production preview): load timings, transfer size,
// JS heap, GPU resources, draw calls, and console errors, with the start page skipped.
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5211/?x=skipstart" scripts/qa/metrics.js x
let interactive = null
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) { interactive = performance.now(); break }
  await sleep(100)
}
await sleep(5000)
const nav = performance.getEntriesByType('navigation')[0]
const res = performance.getEntriesByType('resource')
const kb = (n) => Math.round(n / 1024)
const byType = {}
for (const r of res) {
  const ext = (r.name.split('?')[0].split('.').pop() || 'other').slice(0, 6)
  byType[ext] = (byType[ext] || 0) + (r.transferSize || r.encodedBodySize || 0)
}
const gl = window.__gl
const info = gl?.info
return {
  domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
  loadEventMs: Math.round(nav.loadEventEnd),
  playableMs: interactive && Math.round(interactive), // (performance.now() is already from navigation start)
  transferKB: kb(res.reduce((a, r) => a + (r.transferSize || r.encodedBodySize || 0), 0) + (nav.transferSize || 0)),
  transferByTypeKB: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, kb(v)])),
  largest: res.sort((a, b) => (b.encodedBodySize || 0) - (a.encodedBodySize || 0)).slice(0, 6).map((r) => [r.name.split('/').pop(), kb(r.encodedBodySize || 0), Math.round(r.duration)]),
  heapMB: performance.memory && Math.round(performance.memory.usedJSHeapSize / 1048576),
  gpu: info && { geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length, calls: info.render.calls, triangles: info.render.triangles },
  maxAnisotropy: gl?.capabilities?.getMaxAnisotropy?.(),
}
