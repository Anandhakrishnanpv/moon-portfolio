// Does it load, how long, and what the inner world costs (dev server): time to the loader done, colliders,
// draw calls inside. Usage: node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/hollowboot.js shots/hb
const t0 = performance.now()
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
return { done: !!document.querySelector('.loader.is-done'), secs: Math.round((performance.now() - t0) / 1000), loader: document.querySelector('.loader')?.textContent?.slice(-40), inner: !!window.__inner, colliders: window.__phys?.world?.colliders?.len?.() ?? window.__phys?.colliders?.len?.() }
