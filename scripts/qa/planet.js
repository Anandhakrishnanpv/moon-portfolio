// The little moon: the opening, a drive, then the view pulled right out to see the whole moon.
const errors = []
addEventListener('error', (e) => errors.push(String(e.message)))
for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
await sleep(2500)
await shot('reveal-mid')
await sleep(5000)
await shot('reveal-end')
await sleep(3500)
await shot('driving-view')
dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
await sleep(6000)
await shot('drive')
dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' }))
dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
await sleep(1500)
const canvas = document.querySelector('canvas')
for (let k = 0; k < 40; k++) { canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })); await sleep(30) }
await sleep(2500)
await shot('whole-moon')
return { errors, speed: document.querySelector('.hud__speed b')?.textContent }
