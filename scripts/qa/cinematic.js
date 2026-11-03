// The cinematic camera (R): drive at turbo with it on, a screenshot every 3.5 s through several cuts; then
// R again to leave it. Also checks the letterbox and the HUD fade.
for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
await sleep(3000)
dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
await sleep(1500)
dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' }))
await sleep(800)
const on = document.body.classList.contains('is-cinematic') && !!document.querySelector('.letterbox.is-on')
for (let k = 0; k < 8; k++) {
  if (k === 4) dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }))
  if (k === 6) dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA' }))
  await shot('cine-' + k)
  await sleep(3500)
}
dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' }))
await sleep(2500)
await shot('cine-off')
const off = !document.body.classList.contains('is-cinematic')
return { on, off }
