// Terrain sweep: drive at turbo with the chase camera and take frames (looking for cracks, walls, holes).
for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
key('Space', true); key('Space', false)
await sleep(1500)
key('KeyW', true); key('ShiftLeft', true)
for (let i = 0; i < 6; i++) { await sleep(2500); if (i === 2) key('KeyA', true); if (i === 4) key('KeyA', false); await shot('s' + i) }
return {}
