// A time trial end to end (dev server): the rover put just before Crater Sprint's start arch and driven
// through it — the countdown, the run — then carried to each gate and the finish (placed at each, nudged
// through), the result card, the saved best and medal; then the garage (G) with the unlocked paint.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/trial.js shots/tt
let loaded = false
for (let i = 0; i < 600; i++) {
  if ((loaded = !!document.querySelector('.loader.is-done'))) break
  await sleep(100)
}
if (!loaded) return 'stalled'
localStorage.removeItem('moon_poto.trials')
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const tap = async (c) => {
  key('keydown', c)
  await sleep(60)
  key('keyup', c)
}
await tap('Space')
await sleep(5000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { COURSES } = await import('/src/content/trials.ts')
const { useTrials } = await import('/src/systems/trials/trials.ts')
const { chartPoint, frameAt, frameQuaternion, headingAt } = await import('/src/experience/world/planet.ts')
const c = COURSES[0]
const b = window.__rover.sim.current.body
const place = (from, to, back) => {
  const tgt = chartPoint(to[0], to[1])
  const p0 = chartPoint(from[0], from[1])
  const dir = tgt.clone().sub(p0).normalize()
  const p = tgt.clone().addScaledVector(dir, -back)
  const pp = chartPoint(0, 0).copy(p)
  const f = frameAt(pp)
  pp.addScaledVector(f.up, 1.2)
  const h = headingAt(f, dir)
  b.setTranslation({ x: pp.x, y: pp.y, z: pp.z }, true)
  b.setRotation(frameQuaternion(f).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h)), true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true)
  b.setAngvel({ x: 0, y: 0, z: 0 }, true)
}
const out = {}
const n = c.gates.length
place(c.gates[n - 1], c.gates[0], 12)
await sleep(2500)
await shot('approach')
key('keydown', 'KeyW')
for (let i = 0; i < 80 && useTrials.getState().phase === 'idle'; i++) await sleep(100)
key('keyup', 'KeyW')
out.started = useTrials.getState().phase
await sleep(1200)
await shot('countdown')
for (let i = 0; i < 60 && useTrials.getState().phase !== 'running'; i++) await sleep(100)
out.running = useTrials.getState().phase
// Through each gate and back to the start: placed 7 m before it, driven on.
for (let g = 1; g <= n; g++) {
  const gi = g % n
  place(c.gates[(gi - 1 + n) % n], c.gates[gi], 7)
  key('keydown', 'KeyW')
  for (let i = 0; i < 60 && useTrials.getState().gate === g && useTrials.getState().phase === 'running'; i++) await sleep(100)
  key('keyup', 'KeyW')
  if (g === 2) await shot('running')
}
await sleep(600)
out.after = useTrials.getState().phase
out.best = useTrials.getState().best[c.id]?.time
out.ghostSamples = (useTrials.getState().best[c.id]?.ghost.length ?? 0) / 6
await sleep(800)
await shot('result')
out.banner = document.querySelector('.mission')?.innerText.replace(/\n/g, ' | ')
await sleep(4000)
await tap('KeyG')
await sleep(800)
out.garage = !!document.querySelector('.garage')
out.paints = [...document.querySelectorAll('.garage__paint')].map((e) => (e.classList.contains('is-locked') ? '-' : '+') + e.querySelector('.garage__name').textContent).join(', ')
await shot('garage')
const orange = [...document.querySelectorAll('.garage__paint')].find((e) => e.textContent.includes('Apollo Orange'))
orange?.click()
await sleep(600)
await tap('KeyG')
await sleep(1200)
await shot('painted')
return out
