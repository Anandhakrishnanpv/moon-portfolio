// The opening from orbit: the globe, then the dive in steps, then the landing; fps along the way.
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const fps = async (ms) => { let n = 0; const t0 = performance.now(); await new Promise((r) => { const f = () => { n++; performance.now() - t0 < ms ? requestAnimationFrame(f) : r() }; requestAnimationFrame(f) }); return (n * 1000 / (performance.now() - t0)).toFixed(0) }
for (let i = 0; i < 120 && !(window.__orbit && window.__orbit.ready); i++) await wait(500)
await wait(4000)
console.log('ready', window.__orbit.ready, 'fps orbit', await fps(2000))
await shot('orb-a')
await wait(6000)
await shot('orb-b')
for (const k of [0.25, 0.5, 0.7, 0.85, 0.95]) {
  window.__orbit.dive = k
  await wait(2600)
  console.log('k', window.__orbit.k.toFixed(3), 'fps', await fps(1000))
  await shot('orb-k' + Math.round(k * 100))
}
window.__orbit.auto = true
for (let i = 0; i < 6; i++) { await wait(700); await shot('orb-land' + i) }
await wait(5000)
console.log('fps after', await fps(2000), await fps(2000), await fps(2000))
await shot('orb-end')
