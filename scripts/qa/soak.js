// Soak: 3.5 minutes of autodrive round the moon (with a zoom right out and back in the middle), sampling
// the developer dashboard every 30 s: FPS, frame times, heap, scene size. Reports trends and errors.
const errors = []
addEventListener('error', (e) => errors.push(String(e.message || e)))
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
await sleep(1500)
const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code }))
key('keydown', 'Space'); await sleep(80); key('keyup', 'Space')
await sleep(6000)
key('keydown', 'KeyQ'); await sleep(80); key('keyup', 'KeyQ')
const dash = () => Object.fromEntries([...document.querySelectorAll('.dash tr')].map((r) => [r.querySelector('th').textContent, r.querySelector('td').textContent]))
const samples = []
const canvas = document.querySelector('canvas')
for (let k = 1; k <= 7; k++) {
  if (k === 4) {
    for (let w = 0; w < 40; w++) { canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })); await sleep(20) }
    await sleep(8000)
    for (let w = 0; w < 40; w++) { canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true })); await sleep(20) }
    await sleep(22000)
  } else await sleep(30000)
  const d = dash()
  samples.push({ t: k * 30, fps: d['FPS (now / avg 2 min / worst s)'], frame: d['Frame time (avg / 1% low)'], heap: d['JS heap'], tris: d['Triangles (scene pass)'], calls: d['Draw calls (scene pass)'], objects: d['Objects in the scene'], geo: d['Geometries / textures'], speed: document.querySelector('.hud__speed b')?.textContent })
}
return { samples, errors }
