for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
await sleep(2500)
const R = window.__rover, C = window.__cam
const at = (l) => { const p = R.pose.current.position, h = R.pose.current.heading; return [p.x + l[0] * Math.cos(h) + l[2] * Math.sin(h), p.y + l[1], p.z - l[0] * Math.sin(h) + l[2] * Math.cos(h)] }
C.set(at([1.8, 0.7, 2.6]), at([0.6, 0.35, 0.3]), true); await sleep(600); await shot('wheels')
const btn = document.querySelector('.mute'); btn.click(); await sleep(200)
return { muteButton: !!btn, pressed: btn.getAttribute('aria-pressed') }
