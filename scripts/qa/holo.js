// The holographic astronaut at the first station (About, ~24 m from the start): the camera placed beside
// the station, looking at the guide; then in reach (the rover moved there), waving.
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
await sleep(5000)
const { stationLocal } = await import('/src/experience/stations/stationPlace.ts')
const target = stationLocal(0, 1.4, 1.0, 0.6)
const cam = stationLocal(0, 5.5, 2.0, 5.5)
window.__cam.set(cam.toArray(), target.toArray(), true)
await sleep(1500)
await shot('holo-far')
// Put the rover in reach (teleport the chassis next to the station).
const b = window.__rover.sim.current.body
const q = stationLocal(0, -4.5, 1.0, 0)
b.setTranslation({ x: q.x, y: q.y, z: q.z }, true)
b.setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(3000)
await shot('holo-wave')
return { nearby: (await import('/src/systems/interaction/interaction.ts')).useInteraction.getState().nearby }
