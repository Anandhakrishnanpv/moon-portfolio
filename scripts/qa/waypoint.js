// Waypoints: the start beside the lander, then autodrive (Q) to the next station: it should arrive,
// stop in the ring, hand back control, and the waypoint move on.
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
localStorage.removeItem('moon_poto.reached')
await sleep(2500)
await shot('opening')
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(80); key('keyup', 'Space')
await sleep(6000)
const hud = () => document.querySelector('.waypoint')?.textContent
const first = hud()
await shot('start')
const log = []
const drive = async () => {
  key('keydown', 'KeyQ'); await sleep(80); key('keyup', 'KeyQ')
  for (let k = 0; k < 90; k++) {
    await sleep(1000)
    if (k === 3) await shot('guided-' + log.length)
    const auto = [...document.querySelectorAll('.hud__turbo')].some((e) => e.textContent === 'Auto')
    if (!auto) break
  }
  log.push({ hud: hud(), prompt: document.querySelector('.prompt')?.textContent, speed: document.querySelector('.hud__speed b')?.textContent })
  await shot('arrived-' + log.length)
}
await drive() // to the lander's stop
await drive() // to About
return { first, log }
