// What a frame's triangles are, by object (test build). node scripts/qa.mjs "http://localhost:5215/?x=skipstart,mobile,noperf" scripts/qa/tris.js shots/tr
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(150) }
await sleep(3000); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); await sleep(9000)
const by = new Map(); let total = 0
const THREE_NOW = []
window.__scene.traverse((o) => { if (!o.isMesh || o.__t) return; o.__t = 1; const f = o.onAfterRender; o.onAfterRender = function (r, s, c, g, m, gr) { if (THREE_NOW.on) { const n = (g.index ? g.index.count : g.attributes.position.count) / 3; const d = g.drawRange.count === Infinity ? n : Math.min(n, g.drawRange.count / 3); const k = d * (o.isInstancedMesh ? o.count : 1); let p = o, path = []; for (let i = 0; i < 4 && p; i++) { if (p.name) path.push(p.name); p = p.parent } const key = (path.join('<') || '?') + ' ' + (m.customProgramCacheKey?.().slice(0, 24) || m.type) + ' ' + (o.isInstancedMesh ? 'inst x' + o.count : ''); const e = by.get(key) || [0, 0]; e[0] += k; e[1]++; by.set(key, e); total += k } return f.call(this, r, s, c, g, m, gr) } })
THREE_NOW.on = true; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); THREE_NOW.on = false
return [total, ...[...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 25).map(([k, v]) => `${v[0] | 0} in ${v[1]}  ${k}`)]
