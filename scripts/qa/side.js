// The mini workers' side missions (dev server): by day, stop in the Nursery (a giver's offer, E takes it), the
// running line and where the guide leads; then stop by a storyteller (a tale for the journal); the map's journal.
// Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5291/?x=skipstart,noperf,fixres" scripts/qa/side.js shots/sd
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(6000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { useSide } = await import('/src/systems/missions/side.ts')
const { VILLAGES } = await import('/src/content/villages.ts')
const { chartPoint, CENTRE } = await import('/src/experience/world/planet.ts')
const { targetFor } = await import('/src/systems/route/target.ts').catch(() => ({}))
const out = {}
window.__clock.held = true
window.__clock.t = 150
localStorage.removeItem('moon:side')
useSide.setState({ done: [], lore: [], active: null, offer: null })
const R = window.__rover
const body = () => R.sim.current.body
function park(p) {
  const up = p.clone().sub(CENTRE).normalize()
  const at = p.clone().addScaledVector(up, 1.4)
  body().setTranslation(at, true)
  body().setRotation(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up), true)
  body().setLinvel({ x: 0, y: 0, z: 0 }, true)
  body().setAngvel({ x: 0, y: 0, z: 0 }, true)
}
const v = VILLAGES.find((x) => x.id === 'nursery')
park(chartPoint(v.x + 12, v.z + 6))
await sleep(3500)
out.offer = useSide.getState().offer
out.card = document.querySelector('.side-card')?.innerText ?? null
await shot('a-offer')
dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE' }))
await sleep(120)
dispatchEvent(new KeyboardEvent('keyup', { key: 'e', code: 'KeyE' }))
await sleep(2500)
out.active = useSide.getState().active
out.step = useSide.getState().step
out.hud = document.querySelector('.side-hud')?.innerText ?? null
out.objective = document.querySelector('.objective, .hud-objective, [class*=objective]')?.innerText?.slice(0, 80) ?? null
await shot('b-active')
// a storyteller
const { minis } = await import('/src/systems/crowd/minis.ts')
let teller = null
// (one who's at its stone, telling: not one still on its way there)
for (let i = 0; i < 90 && !teller; i++) { teller = minis.find((m) => m.act === 'tell' && m.pos.distanceTo(m.target) < 1.5 && m.actLen - m.actT > 25); if (!teller) await sleep(1000) }
out.teller = !!teller
if (teller) {
  park(teller.pos.clone().add(new THREE.Vector3(4, 0, 4)))
  for (let i = 0; i < 30 && !useSide.getState().lore.length; i++) await sleep(1000)
  out.lore = useSide.getState().lore
  await shot('c-tale')
}
// the map's journal
const { useMap } = await import('/src/systems/map/pauseMap.ts')
useMap.getState().set(true)
await sleep(1500)
document.querySelector('.journal')?.setAttribute('open', '')
await sleep(500)
out.journal = document.querySelector('.journal summary')?.innerText ?? null
await shot('d-journal')
useMap.getState().set(false)
useSide.getState().abandon()
return out
