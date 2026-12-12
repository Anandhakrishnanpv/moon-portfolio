// The cave run (Y: systems/autodrive/caveRun.ts): from the spawn, Y drives the rover to the cave mouth at
// 60 km/h and in through the arch, where the lift takes over. Records the top speed, the time, stalls and
// that it went in. Usage: node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf" scripts/qa/caverun.js shots/cr
for (let i = 0; i < 3600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(4000)
const { useCave } = await import('/src/stores/cave.ts')
const { useCaveRun, worldToMouth } = await import('/src/systems/autodrive/caveRun.ts')
const { useAutodrive } = await import('/src/systems/autodrive/autopilot.ts')
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const R = window.__rover
const out = {}
const start = R.pose.current.position.clone()
out.startToMouthM = Math.round(worldToMouth(start).length())
key('keydown', 'KeyY')
key('keyup', 'KeyY')
await sleep(200)
out.runOn = useCaveRun.getState().on
out.autoOn = useAutodrive.getState().on
const t0 = performance.now()
let top = 0,
  sum = 0,
  n = 0,
  still = 0,
  maxStill = 0,
  flips = 0
const trace = []
for (let i = 0; i < 1800 && useCave.getState().phase === 'surface'; i++) {
  await sleep(100)
  const v = Math.abs(R.sim.current.vc.currentVehicleSpeed())
  top = Math.max(top, v)
  sum += v
  n++
  still = v < 0.5 ? still + 0.1 : 0
  maxStill = Math.max(maxStill, still)
  if (R.sim.current.state.flipped > 0.5) flips++
  if (i % 20 === 0) {
    const l = worldToMouth(R.pose.current.position)
    trace.push([+(i / 10).toFixed(0), Math.round(v * 3.6), Math.round(l.x), Math.round(l.z)])
  }
  if (i === 80 || i === 200) await shot('run-' + i)
  if (!useAutodrive.getState().on && useCave.getState().phase === 'surface') {
    out.autoDropped = i / 10
    break
  }
}
out.seconds = +((performance.now() - t0) / 1000).toFixed(1)
out.topKmh = Math.round(top * 3.6)
out.avgKmh = Math.round((sum / Math.max(1, n)) * 3.6)
out.longestStillS = +maxStill.toFixed(1)
out.flippedSamples = flips
out.phase = useCave.getState().phase
out.trace = trace
const l = worldToMouth(R.pose.current.position)
out.endMouthLocal = [+l.x.toFixed(1), +l.y.toFixed(1), +l.z.toFixed(1)]
for (let i = 0; i < 300 && useCave.getState().phase !== 'below'; i++) await sleep(100)
out.after = useCave.getState().phase
out.runOff = !useCaveRun.getState().on
await sleep(2000)
await shot('below')
return out
