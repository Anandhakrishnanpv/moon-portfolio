// The ship leaving the mothership, as the player sees it (dev server): launch, shoot as the camera's eye
// is drawn up and follows it. Usage: node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/launch.js shots/ln
for (let i = 0; i < 1800; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(4000)
window.__alien.launch()
for (const [n, w] of [
  ['l1', 1800],
  ['l2', 3500],
  ['l3', 4000],
  ['l4', 5000],
  ['l5', 3000],
  ['l6', 5000],
]) {
  await sleep(w)
  await shot(n)
}
return 'ok'
