// The nest, pictured: every cavern, every chamber from its door and inside, and tunnels along the way.
// `only=` caverns,tunnels,chambers. `clean=1` hides the HUD.
// Usage: QA_LIMIT=500 QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5215/?x=skipstart" scripts/qa/nestgallery.js shots/n
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space'); await sleep(2500)
window.__loadInner()
const t0 = performance.now()
for (let i = 0; i < 1200; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const st = document.createElement('style')
st.textContent = 'body *{visibility:hidden!important} canvas[data-engine]{visibility:visible!important}'
document.head.appendChild(st)
const { plan, hollow, kit, gl } = window.__inner, W = window.__cam, N = window.__nest
const q = new URLSearchParams(location.search), only = (q.get('only') || 'caverns,tunnels,chambers').split(',')
hollow.setState({ open: plan.GATES.map((g) => g.id) })
const V3 = window.__rover.pose.current.position.constructor, b = window.__rover.sim.current.body
const at = (r, t, l) => new V3(...plan.chartPoint(r, t, l))
const CEN = new V3(0, -plan.R_SURF, 0)
const park = async (p, ms) => { for (let k = 0; k < ms / 100; k++) { b.setTranslation(p, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); await sleep(100) } }
const see = async (n, cam, to, rover) => { await park(rover, 500); W.set(cam.toArray(), to.toArray()); await park(rover, 1400); await shot(n) }
const out = { buildS: Math.round((performance.now() - t0) / 1000), blocks: N.st.blocks.length, ktris: Math.round(N.st.blocks.reduce((a, x) => a + x.m.geometry.attributes.position.count / 3, 0) / 1000) }
await park(at(10, 40, 1.4), 5000)
if (only.includes('caverns'))
  for (const n of N.nodes) {
    if (n.kind === 'mouth' || (q.has('node') && q.get('node') !== n.id)) continue
    const up = at(n.rho, n.th, 0).sub(CEN).normalize()
    if (n.kind === 'plaza') { await see('00-well', at(23, 200, 3), at(4, 20, 14), at(15, 60, 1.3)); continue }
    if (n.kind === 'heart') { await see('99-last', at(plan.RHO_MAX - 29, 40, 4), at(plan.RHO_MAX - 2, 220, 2), at(plan.RHO_MAX - 26, 60, 1.3)); continue }
    const k = (n.r * 0.62 * 57.3) / (110 * Math.sin(n.rho / 110))
    await see('cave-' + n.id, at(n.rho - n.r * 0.35, n.th - k, Math.min(5, n.h * 0.4)), at(n.rho + n.r * 0.4, n.th + k, 2.4), at(n.rho, n.th, 1.3)); void up
  }
if (only.includes('tunnels'))
  for (const id of (q.get('edge') || 'plaza-hub0,hub0-ai,hub1-observatory,bio-forest,lifesupport-fallen,engine-core,core-cryo,fallen-lake').split(',')) {
    const e = N.edges().find((x) => x.id === id), i = Math.floor(e.pts.length * 0.45)
    const L = (j, l) => e.pts[j].p.clone().addScaledVector(e.pts[j].up, l)
    await see('tunnel-' + id, L(i - 4, 3), L(i + 4, 1.8), L(i + 1, 1.3))
  }
if (only.includes('chambers'))
  for (const c of plan.CHAMBERS) {
    if (c.key === 'heart' || (q.has('keys') && !q.get('keys').split(',').includes(c.key))) continue
    const f = kit.chamberFrame(c), L = (x, y, z) => f.origin.clone().addScaledVector(f.x, x).addScaledVector(f.up, y).addScaledVector(f.z, z)
    const nn = String(c.n).padStart(2, '0')
    await see(`ch-${nn}-${c.key}-door`, L(1.5, -2.6, c.r + 15), L(0, 4, 0), L(-2, -0.6, c.r + 9))
    await see(`ch-${nn}-${c.key}-in`, L(3, 5, c.r - 4), L(-2, 5, -c.r * 0.4), L(0, 1.2, c.r - 1))
  }
W.release()
return out
