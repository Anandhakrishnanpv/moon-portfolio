// Phase 8: frames of the holographic reveal after the loader hands over.
const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
const t0 = performance.now()
const at = async (s, name) => { const w = s * 1000 - (performance.now() - t0); if (w > 0) await sleep(w); await shot(name) }
await at(1.5, 'r0'); await at(2.4, 'r1'); await at(3.4, 'r2'); await at(4.6, 'r3'); await at(5.8, 'r4'); await at(8.2, 'r5')
return { errs }
