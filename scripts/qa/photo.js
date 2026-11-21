// Radio and photo mode (systems/audio/radio.ts, components/PhotoMode.tsx): N cycles the stations (a toast
// names each); P enters photo mode — the HUD hidden, the world still — Space saves a photo, P goes back.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/photo.js shots/ph
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const tap = async (c) => {
  key('keydown', c)
  await sleep(60)
  key('keyup', c)
}
await tap('Space')
await sleep(6000)
const out = { radio: [] }
for (let k = 0; k < 4; k++) {
  await tap('KeyN')
  await sleep(400)
  out.radio.push(document.querySelector('.radio')?.innerText.replace(/\n/g, ' '))
}
// (back on a station for the photo)
await tap('KeyN')
key('keydown', 'KeyW')
await sleep(2500)
await tap('KeyP')
await sleep(300)
const p0 = window.__rover.pose.current.position.clone()
await sleep(1500)
out.photo = document.body.classList.contains('is-photo')
out.stillM = Math.round(p0.distanceTo(window.__rover.pose.current.position) * 100) / 100
out.hudHidden = getComputedStyle(document.querySelector('.minimap')).visibility === 'hidden'
await tap('Space')
await sleep(1200)
out.saved = document.querySelector('.photo__saved')?.innerText
await shot('photo')
await tap('KeyP')
key('keyup', 'KeyW')
await sleep(800)
out.back = !document.body.classList.contains('is-photo')
return out
