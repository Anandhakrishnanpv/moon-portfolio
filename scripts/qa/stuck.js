// Replays the audit's opening drive (dev server) and reports where the rover ends up stuck, if it does:
// W 3.5 s, turbo, brake, reverse 2.5 s, then W+A. Shots of each step. Usage: node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/stuck.js shots/sk
for (let i = 0; i < 1800; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(3000)
const R = window.__rover
const log = []
const st = (n) => {
  const p = R.pose.current
  log.push([n, +(p.speed * 3.6).toFixed(1), p.position.toArray().map((v) => +v.toFixed(1)), +p.heading.toFixed(2)])
}
st('start')
key('keydown', 'KeyW')
await sleep(3500)
st('w')
key('keydown', 'ShiftLeft')
await sleep(2500)
key('keyup', 'ShiftLeft')
st('turbo')
key('keyup', 'KeyW')
key('keydown', 'Space')
await sleep(3000)
key('keyup', 'Space')
st('brake')
key('keydown', 'KeyS')
await sleep(2500)
key('keyup', 'KeyS')
st('reverse')
await shot('reverse')
await sleep(800)
key('keydown', 'KeyW')
key('keydown', 'KeyA')
await sleep(2500)
st('wa')
await shot('wa')
key('keyup', 'KeyA')
await sleep(2500)
st('w2')
await shot('w2')
key('keyup', 'KeyW')
return log
