// The cave run's last stretch: the rover set down WEST of the hidden crater (args: mouth-local x, z), Y
// pressed; a fine trace of what the pilot does at the rim and the arch.
for (let i = 0; i < 3600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(4000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { useCave } = await import('/src/stores/cave.ts')
const { useCaveRun, worldToMouth, mouthToWorld } = await import('/src/systems/autodrive/caveRun.ts')
const { useAutodrive } = await import('/src/systems/autodrive/autopilot.ts')
const { guide } = await import('/src/systems/route/guide.ts')
const { groundPoint, frameAt, newFrame } = await import('/src/experience/world/planet.ts')
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const R = window.__rover,
  P = window.__pilot
const [SX, SZ] = (new URLSearchParams(location.search).get('qa') ?? '-120,20').split(',').map(Number)
const body = () => R.sim.current.body
const at = groundPoint(mouthToWorld(SX, 0, SZ), new THREE.Vector3())
const f = frameAt(at, newFrame())
at.addScaledVector(f.up, 1.2)
const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.up)
body().setTranslation(at, true)
body().setRotation(q, true)
body().setLinvel({ x: 0, y: 0, z: 0 }, true)
body().setAngvel({ x: 0, y: 0, z: 0 }, true)
R.sim.current.state.reset = true
await sleep(3000)
const { controls } = await import('/src/systems/input/controls.ts')
const out = { tr: [], lockedAtStart: controls.locked() }
for (let k = 0; k < 20 && !useAutodrive.getState().on; k++) {
  key('keydown', 'KeyY')
  key('keyup', 'KeyY')
  await sleep(300)
}
out.on = useAutodrive.getState().on
const t0 = performance.now()
let i = 0
while (useCave.getState().phase === 'surface' && performance.now() - t0 < 90000) {
  await sleep(250)
  const l = worldToMouth(R.pose.current.position)
  const v = R.sim.current.vc.currentVehicleSpeed()
  out.tr.push([
    +((performance.now() - t0) / 1000).toFixed(1),
    Math.round(v * 3.6),
    Math.round(l.x),
    Math.round(l.y),
    Math.round(l.z),
    Math.round((P.choice * 180) / Math.PI),
    P.rough ? 1 : 0,
    +P.reversing.toFixed(1),
    guide.route ? Math.round(guide.off) : -1,
    useAutodrive.getState().on ? 1 : 0,
  ])
  if (i++ % 16 === 0) await shot('t' + i)
  if (!useAutodrive.getState().on) break
}
out.s = (performance.now() - t0) / 1000
out.phase = useCave.getState().phase
return out
