// GPU time on the surface from the rover's own camera, after the late things (satellite, NPCs) have loaded.
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(9000)
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0))
await sleep(3000)
const out = []
for (let r = 0; r < 4; r++) { const g = []; for (let k = 0; k < 20; k++) { g.push(gpuFrameMs()); await sleep(100) } const v = g.filter((x) => x > 0); out.push(Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100); await sleep(500) }
await shot('view')
return { gpu: out, sat: !!window.__satellite }
