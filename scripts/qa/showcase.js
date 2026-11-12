// The station hologram (showcase): the rover put in reach of a station, its panel opened, and the
// projection photographed as it powers up, settled, on another section, and closing.
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5210/?x=skipstart" scripts/qa/showcase.js shots/showcase
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
await sleep(4000)
const { stationLocal } = await import('/src/experience/stations/stationPlace.ts')
const { useInteraction } = await import('/src/systems/interaction/interaction.ts')
const out = {}
for (const idx of (window.__qaStations ?? (innerWidth < 760 ? [2] : [0, 2]))) {
  const b = window.__rover.sim.current.body
  const q = stationLocal(idx, -3, 1.0, 4)
  b.setTranslation({ x: q.x, y: q.y, z: q.z }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true)
  for (let k = 0; k < 40 && !useInteraction.getState().open; k++) { await sleep(250); useInteraction.getState().interact() }
  await sleep(350); await shot(`s${idx}-a-power`)
  await sleep(450); await shot(`s${idx}-b-beam`)
  await sleep(400); await shot(`s${idx}-c-open`)
  await sleep(2600); await shot(`s${idx}-d-settled`)
  const r = document.querySelector('.hcard')?.getBoundingClientRect()
  out[idx] = { open: useInteraction.getState().open, card: r && [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }
  const nav = [...document.querySelectorAll('.hnav__item:not(:disabled)')]
  if (nav[1]) { nav[1].click(); await sleep(900); await shot(`s${idx}-e-section`) }
  useInteraction.getState().close()
  await sleep(250); await shot(`s${idx}-f-closing`)
  await sleep(1800)
}
return out
