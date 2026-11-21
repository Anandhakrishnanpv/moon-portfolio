// Camera steadiness while driving at turbo over rough ground (dev server): every frame the camera's
// position and aim; reports the high-frequency part — RMS of its acceleration
// (m/s²) and the aim's angular jitter (rad/s²) — and screenshots.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/camjitter.js shots/cj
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
const rows = []
let run = true
const tick = (ts) => {
  rows.push([...window.__cam.pose(), ts / 1000])
  if (run) requestAnimationFrame(tick)
}
key('keydown', 'KeyW')
key('keydown', 'ShiftLeft')
await sleep(3000)
requestAnimationFrame(tick)
await sleep(5000)
await shot('turbo')
await sleep(3000)
run = false
key('keyup', 'KeyW')
key('keyup', 'ShiftLeft')
// Camera acceleration (m/s²) and the aim direction's angular acceleration (rad/s²), from real frame
// times: shaking is acceleration that comes and goes, whatever the frame rate.
const d2 = []
const ang = []
const dir = (r) => {
  const x = r[3] - r[0],
    y = r[4] - r[1],
    z = r[5] - r[2],
    l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l]
}
for (let i = 2; i < rows.length; i++) {
  const a = rows[i - 2],
    b = rows[i - 1],
    c = rows[i]
  const t1 = b[6] - a[6],
    t2 = c[6] - b[6]
  if (t1 < 1e-3 || t2 < 1e-3) continue
  const acc = [0, 1, 2].map((k) => ((c[k] - b[k]) / t2 - (b[k] - a[k]) / t1) / ((t1 + t2) / 2))
  d2.push(Math.hypot(...acc))
  const u = dir(a),
    v = dir(b),
    w = dir(c)
  const aa = [0, 1, 2].map((k) => ((w[k] - v[k]) / t2 - (v[k] - u[k]) / t1) / ((t1 + t2) / 2))
  ang.push(Math.hypot(...aa))
}
const rms = (x) => Math.round(Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length) * 100) / 100
const p95 = (x) => Math.round([...x].sort((a, b) => a - b)[Math.floor(x.length * 0.95)] * 100) / 100
return { frames: rows.length, posJitterRms: rms(d2), posJitterP95: p95(d2), aimJitterRms: rms(ang), aimJitterP95: p95(ang) }
