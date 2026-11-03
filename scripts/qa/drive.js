const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 120; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(500) }
await sleep(2500)
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
const speed = () => document.querySelector('.hud__speed b')?.textContent
const log = []
await shot('0-start')
key('KeyW', true)
for (let i = 0; i < 8; i++) { await sleep(1000); log.push('W ' + speed()) }
await shot('1-driving')
key('KeyA', true)
for (let i = 0; i < 4; i++) { await sleep(1000); log.push('W+A ' + speed()) }
await shot('2-turning')
key('KeyA', false)
key('ShiftLeft', true)
for (let i = 0; i < 5; i++) { await sleep(1000); log.push('turbo ' + speed()) }
await shot('3-turbo')
key('ShiftLeft', false)
key('KeyW', false)
key('Space', true)
for (let i = 0; i < 5; i++) { await sleep(1000); log.push('brake ' + speed()) }
key('Space', false)
await shot('4-stopped')
return { errs, log }
