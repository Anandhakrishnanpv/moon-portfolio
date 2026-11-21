// The station hologram (dev server): the preview card over a station while roaming, then the panel open —
// a section, another section, the pointer's tilt — and the landing site's profile.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/holo.js shots/ho
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c, key: c === 'ArrowUp' ? 'ArrowUp' : c }))
const tap = async (c) => { key('keydown', c); await sleep(60); key('keyup', c) }
await tap('Space')
await sleep(3000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { stationLocal, STATION_FRAME } = await import('/src/experience/stations/stationPlace.ts')
const { frameQuaternion, headingAt } = await import('/src/experience/world/planet.ts')
const { useInteraction } = await import('/src/systems/interaction/interaction.ts')
const b = window.__rover.sim.current.body
const placeAt = (i, x, z, faceStation = true) => {
  const p = stationLocal(i, x, 1.4, z)
  const f = STATION_FRAME[i]
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true)
  b.setAngvel({ x: 0, y: 0, z: 0 }, true)
  if (faceStation) {
    const h = headingAt(f, stationLocal(i, 0, 0, 0).sub(p))
    b.setRotation(frameQuaternion(f).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h)), true)
  }
}
// Some stations found already.
useInteraction.setState({ discovered: ['start', 'about', 'skills', 'projects', 'experience', 'education'] })
// Approaching station 3 (Projects): 24 m, then in reach.
placeAt(3, 0, 24)
await sleep(3500)
await shot('preview-24m')
placeAt(3, 0, 6)
await sleep(2500)
await shot('preview-reach')
// Open it.
await tap('KeyE')
await sleep(3800)
await shot('open')
// Tilt toward the pointer.
const w = document.querySelector('.hwrap')
if (w) {
  const r = w.getBoundingClientRect()
  w.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width * 0.9, clientY: r.top + r.height * 0.15 }))
}
await sleep(900)
await shot('tilt')
// Another section.
await tap('ArrowUp')
dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
await sleep(1200)
await shot('section')
const out = { title: document.querySelector('.hc__head h2, .hprofile__name')?.textContent, rail: document.querySelectorAll('.hr__item').length }
// Close; the landing site's profile.
dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }))
await sleep(1500)
placeAt(0, 0, 6)
await sleep(2000)
await tap('KeyE')
await sleep(3800)
await shot('profile')
return out
