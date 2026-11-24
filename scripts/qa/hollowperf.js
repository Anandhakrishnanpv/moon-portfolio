// Where the Hollow Moon's frame goes: at each place, the frame rate, the render call's own time, the GPU's time
// (timer query), draw calls, triangles, programs, and the most expensive groups by draw calls. `cpu=1` also
// samples the main thread. Usage: QA_LIMIT=240 QA_SIZE=1280,720 node scripts/qa.mjs "http://localhost:5215/?x=skipstart" scripts/qa/hollowperf.js shots/p
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const hud = 0; key('keydown', 'Space'); await sleep(60); key('keyup', 'Space'); await sleep(2000)
window.__loadInner()
for (let i = 0; i < 900; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
await sleep(2000)
const { plan, gl, hollow } = window.__inner, b = window.__rover.sim.current.body, W = window.__cam
hollow.setState({ open: plan.GATES.map((g) => g.id) })
const V3 = window.__rover.pose.current.position.constructor, CEN = new V3(0, -plan.R_SURF, 0)
const pv = window.__rover.rig.wheels[0].pivot, Q = pv.quaternion.constructor, M4 = pv.matrix.constructor
const at = (r, t, l = 1.5) => new V3(...plan.chartPoint(r, t, l))
const park = async (p, to, ms) => {
  const up = p.clone().sub(CEN).normalize(), f = to.clone().sub(p); f.addScaledVector(up, -f.dot(up)).normalize()
  const q = new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up)))
  for (let k = 0; k < ms / 100; k++) { b.setTranslation(p, true); b.setRotation(q, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); await sleep(100) }
}
const ctx = gl.getContext(), ext = ctx.getExtension('EXT_disjoint_timer_query_webgl2')
const R0 = gl.render.bind(gl)
let st = null
gl.render = (s, c) => {
  if (!st) return R0(s, c)
  const t = performance.now(), n = gl.info.render.calls, tr = gl.info.render.triangles
  R0(s, c)
  st.cpu += performance.now() - t
  st.calls += Math.max(0, gl.info.render.calls - (gl.info.autoReset ? 0 : n)); st.tris += gl.info.render.triangles - (gl.info.autoReset ? 0 : tr); st.n++
}
const measure = async (ms = 2600) => {
  st = { cpu: 0, calls: 0, tris: 0, n: 0 }
  const ft = []; let last = performance.now(); const t0 = last
  await new Promise((res) => { const f = () => { const x = performance.now(); ft.push(x - last); last = x; x - t0 > ms ? res() : requestAnimationFrame(f) }; requestAnimationFrame(f) })
  const s = st; st = null
  ft.shift(); const mean = ft.reduce((a, c) => a + c, 0) / ft.length; ft.sort((a, c) => a - c)
  const F = ft.length
  return { fps: Math.round(1000 / mean), med: +ft[F >> 1].toFixed(1), p95: +ft[Math.floor(F * 0.95)].toFixed(1), renderCpu: +(s.cpu / F).toFixed(1), calls: Math.round(s.calls / F), ktris: Math.round(s.tris / F / 1000), scale: +(window.__resScale ?? 1).toFixed(2), gpu: +(window.__gpuMs ?? 0).toFixed?.(1) }
}
const CH = (k) => { const c = plan.CHAMBERS.find((x) => x.key === k); return [k, [c.rho - c.r * 0.55, c.theta], [c.rho, c.theta]] }
const ND = (k) => { const n = window.__nest.nodes.find((x) => x.id === k); return [k, [n.rho - 3, n.th], [n.rho + 5, n.th + 3]] }
const places = [['surface', null], ['plaza', [14, 60], [0, 0]], ...['hub0', 'hub2', 'forest', 'fallen', 'lake', 'observatory', 'brood'].map(ND), ...plan.CHAMBERS.filter((c) => c.key !== 'heart').map((c) => CH(c.key))]
const out = {}
const only = new URLSearchParams(location.search).get('places')?.split(',')
for (const [n, p, to] of places) {
  if (only && !only.includes(n)) continue
  if (p) { await park(at(...p), at(...to), 1200); await sleep(1600) }
  if (new URLSearchParams(location.search).has('cpu')) await profile('start')
  out[n] = await measure()
  if (new URLSearchParams(location.search).has('cpu')) await profile('stop')
}
out.memory = { heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6), geos: gl.info.memory.geometries, textures: gl.info.memory.textures, programs: gl.info.programs.length }
return out
