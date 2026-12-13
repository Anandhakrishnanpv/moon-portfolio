// The starship by the Skills station (world/Starship.tsx, the hover bike) and its rider's skull (world/Skull.tsx): views from the ground, GPU time each,
// and proof its animation plays (a part the idle clip turns, read twice).
// Usage: QA_HIGHGPU=1 QA_SIZE=1920,1080 QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5231/?x=skipstart,fixres,noperf" scripts/qa/starship.js shots/ss
for (let i = 0; i < 1800; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(9000)
const { SHIP_AT, SHIP_UP, SHIP_FWD, SHIP_RIGHT, SKULL_AT } = await import('/src/experience/world/shipPlace.ts')
const { STATION_POS } = await import('/src/experience/stations/stationPlace.ts')
const gpuFrameMs = () => (window.__gpu?.scene ?? 0) + (window.__gpu?.blit ?? 0)
const C = window.__cam
const out = {}
const target = SHIP_AT.clone().addScaledVector(SHIP_UP, 25)
const views = [
  // from the Skills station (index 2), eye height, looking at the ship
  ['station', STATION_POS[2].clone().addScaledVector(SHIP_UP, 2.2), 62],
  ['side', SHIP_AT.clone().addScaledVector(SHIP_RIGHT, -160).addScaledVector(SHIP_UP, 6), 62],
  ['quarter', SHIP_AT.clone().addScaledVector(SHIP_RIGHT, -110).addScaledVector(SHIP_FWD, 120).addScaledVector(SHIP_UP, 4), 62],
  ['under', SHIP_AT.clone().addScaledVector(SHIP_RIGHT, -40).addScaledVector(SHIP_FWD, -10).addScaledVector(SHIP_UP, 2), 75],
  // the giant rider's skull (world/Skull.tsx): from the station, from the approach, close
  ['skullStation', STATION_POS[2].clone().addScaledVector(SHIP_UP, 2.2), 50, SKULL_AT.clone().addScaledVector(SHIP_UP, 5)],
  ['skullNear', SKULL_AT.clone().addScaledVector(SHIP_RIGHT, 38).addScaledVector(SHIP_FWD, -14).addScaledVector(SHIP_UP, 2.2), 60, SKULL_AT.clone().addScaledVector(SHIP_UP, 4)],
  ['skullFront', SKULL_AT.clone().addScaledVector(SHIP_RIGHT, 20).addScaledVector(SHIP_FWD, 22).addScaledVector(SHIP_UP, 2.2), 62, SKULL_AT.clone().addScaledVector(SHIP_UP, 4)],
]
for (const [name, eye, fov, at] of views) {
  C.fov(fov)
  C.set(eye.toArray(), (at ?? target).toArray(), true)
  await sleep(3000)
  const g = []
  for (let k = 0; k < 20; k++) {
    g.push(gpuFrameMs())
    await sleep(150)
  }
  g.sort((a, b) => a - b)
  out[name] = Math.round(g[10] * 100) / 100 // (median)
  await shot(name)
}
out.calls = window.__gl?.info?.render?.calls
let fan = null
window.__scene?.traverse((o) => { if (o.name === 'VentMain_01') fan = o })
if (fan) {
  const a = fan.quaternion.clone()
  await sleep(700)
  out.fanTurned = +(1 - Math.abs(a.dot(fan.quaternion))).toFixed(4)
} else out.fanTurned = 'no model'
return out
