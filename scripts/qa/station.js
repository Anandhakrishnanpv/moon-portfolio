// Phase 9: a station from afar (beam), up close, the prompt, E to open its panel, Esc to close.
const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'Escape' ? 'Escape' : code }))
key('Space', true); key('Space', false)
await sleep(1500)
const R = window.__rover, C = window.__cam
// Station "projects" from a distance (its beam), then "about" up close.
C.set([R.pose.current.position.x + 2, R.pose.current.position.y + 3, R.pose.current.position.z + 2], [-260, R.pose.current.position.y + 20, -206], true); await sleep(600); await shot('beam')
const b = R.body.current
b.setTranslation({ x: -15, y: R.pose.current.position.y + 1.5, z: -10 }, true)
b.setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(3500)
const st = { x: -20, z: -14 }
const p = R.pose.current.position
C.set([p.x + 6, p.y + 3, p.z + 6], [st.x, p.y + 0.5, st.z], true); await sleep(600); await shot('near')
const prompt = document.querySelector('.prompt')?.textContent
key('KeyE', true); key('KeyE', false); await sleep(600); await shot('panel')
const panel = document.querySelector('.panel h2')?.textContent
const focused = document.activeElement?.className
key('Escape', true); key('Escape', false); await sleep(400)
const closed = !document.querySelector('.panel')
return { errs, dist: +Math.hypot(p.x - st.x, p.z - st.z).toFixed(1), prompt, panel, focused, closed, compass: document.querySelectorAll('.compass__mark').length }
