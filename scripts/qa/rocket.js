// The rocket: board it (key 2), take off, pitch over, boost, coast; then up close to the mothership; back to the rover.
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const key = (code, type = 'keydown') => dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }))
const hold = async (code, ms) => { key(code); await wait(ms); key(code, 'keyup') }
const fps = async (ms) => { let n = 0; const t0 = performance.now(); await new Promise((r) => { const f = () => { n++; performance.now() - t0 < ms ? requestAnimationFrame(f) : r() }; requestAnimationFrame(f) }); return (n * 1000 / (performance.now() - t0)).toFixed(0) }
const log = (l) => { const f = window.__fly; console.log(l, 'speed', f.speed.toFixed(1), 'alt', f.alt.toFixed(1), 'climb', f.climb.toFixed(1), 'dist', Math.round(f.dist), 'landed', f.landed) }
for (let i = 0; i < 120 && document.body.dataset.stage !== 'done'; i++) await wait(500)
await wait(3000)
key('Digit2'); await wait(60); key('Digit2', 'keyup')
await wait(700); await shot('r-0-glide')
await wait(2500); log('boarded'); await shot('r-1-pad')
await hold('Space', 2500); log('after 2.5 s burn'); await shot('r-2-liftoff')
await wait(1500); await shot('r-3-climb')
key('Space'); await wait(1500); await hold('KeyW', 700); await wait(1500); log('pitched + burn'); await shot('r-4-pitch'); key('Space', 'keyup')
key('ShiftLeft'); key('Space'); await wait(2500); log('boost'); await shot('r-5-boost'); key('Space', 'keyup'); key('ShiftLeft', 'keyup')
console.log('fps flying', await fps(1500))
await wait(1500); await shot('r-6-coast')
// up close to the mothership: put the rocket 2.5 km off it, nose toward it
const st = window.__rocket, a = window.__fly.anchor
const d = a.clone().sub(st.p).normalize()
st.p.copy(a).addScaledVector(d, -2500); st.v.copy(d).multiplyScalar(30); st.landed = false
st.q.setFromUnitVectors(st.p.clone().set(0, 1, 0), d); st.w.set(0, 0, 0)
await wait(2500); log('near ship'); await shot('r-7-ship')
console.log('fps near ship', await fps(1500))
st.p.copy(a).addScaledVector(d, -900)
await wait(2000); log('closer'); await shot('r-8-ship-close')
key('Digit2'); await wait(60); key('Digit2', 'keyup')
await wait(1200); await shot('r-9-back'); await wait(2500); await shot('r-10-rover')
console.log('flying after 2:', document.body.dataset.flying)
