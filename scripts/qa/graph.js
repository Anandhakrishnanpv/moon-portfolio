// How big the scene graph is: objects, how many under hidden ones, and the big branches.
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(150) }
await sleep(14000)
const n = (o) => { let k = 1; for (const c of o.children) k += n(c); return k }
const vis = (o) => { if (!o.visible) return 0; let k = 1; for (const c of o.children) k += vis(c); return k }
const s = window.__scene
const out = [['total', n(s), vis(s)]]
const walk = (o, d, p) => { for (const c of o.children) { const t = n(c), v = vis(c); if (t > 40) { out.push([p + (c.name || c.type), t, v, c.matrixAutoUpdate ? 'auto' : 'fixed']); if (d < 3) walk(c, d + 1, p + (c.name || c.type) + '/') } } }
walk(s, 0, '')
const draws = new Map(); let nd = 0
return out.map((x) => x.join(' ')).slice(0, 70)
