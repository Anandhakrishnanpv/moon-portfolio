// Land from orbit, scroll out past the chase camera's farthest: back up to orbit (the launch page again), then land again.
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const fps = async (ms) => { let n = 0; const t0 = performance.now(); await new Promise((r) => { const f = () => { n++; performance.now() - t0 < ms ? requestAnimationFrame(f) : r() }; requestAnimationFrame(f) }); return (n * 1000 / (performance.now() - t0)).toFixed(0) }
for (let i = 0; i < 200 && !(window.__orbit && window.__orbit.ready); i++) await wait(250)
await wait(1500)
window.__orbit.auto = true
for (let i = 0; i < 60 && document.body.dataset.started !== '1'; i++) await wait(200)
await wait(5000)
console.log('landed', document.body.dataset.started, document.body.dataset.stage)
await shot('back-0-ground')
const cv = document.querySelector('canvas')
const r = cv.getBoundingClientRect()
for (let i = 0; i < 40 && document.body.dataset.started === '1'; i++) {
  cv.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, clientX: r.width / 2, clientY: r.height / 2, bubbles: true, cancelable: true }))
  await wait(60)
}
console.log('after scroll out: started=', document.body.dataset.started)
for (let i = 1; i <= 5; i++) { await wait(700); await shot('back-' + i) }
await wait(2500)
console.log('fps in orbit again', await fps(1500), 'k', window.__orbit.k.toFixed(3), 'start page', !!document.querySelector('.start'))
await shot('back-6-orbit')
window.__orbit.dive = 1
for (let i = 0; i < 60 && document.body.dataset.started !== '1'; i++) await wait(200)
await wait(4000)
console.log('landed again', document.body.dataset.started)
await shot('back-7-again')
