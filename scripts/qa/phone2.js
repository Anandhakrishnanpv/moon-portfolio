// A phone, the rest (?x=skipstart,mobile): a station opened by touch, its sections; upright; the page; then frames while driving, and what is drawn.
// QA_PHONE=844x390x3 QA_LIMIT=200 QA_LOWGPU=1 node scripts/qa.mjs "http://localhost:5215/?x=skipstart,mobile" scripts/qa/phone2.js shots/pj
const out = {}
const $ = (s) => document.querySelector(s)
const until = async (f, ms = 60000) => { const t = performance.now(); while (performance.now() - t < ms) { if (f()) return true; await sleep(100) } return false }
const mid = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
const hit = async (s) => { const el = typeof s === 'string' ? $(s) : s; if (!el) { out['missing ' + s] = true; return } await tap(...mid(el)); await sleep(900) }
const W = innerWidth, H = innerHeight
await until(() => $('.loader.is-done'), 90000)
await sleep(3000); await tap(W / 2, H / 2); out.play = await until(() => $('.touch__pad'), 20000)
await sleep(6000)
const gl = window.__gl
const ctx = gl.getContext(); const ext = ctx.getExtension('WEBGL_debug_renderer_info'); out.gpu = ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL); out.canvas = [gl.domElement.width, gl.domElement.height]
{ const sx = W * 0.14, sy = H - 90; await touch('touchStart', [[sx, sy]]); for (let i = 1; i <= 6; i++) await touch('touchMove', [[sx, sy - i * 9]]); const ok = await until(() => $('.touch__act'), 5000); await touch('touchEnd'); out.reached = ok; await hit('.touch__btn--brake') }
out.act = $('.touch__act')?.textContent
await shot('01'); await hit('.touch__act'); await sleep(2500); await shot('02-station')
const items = [...document.querySelectorAll('.hr__item:not(:disabled)')]; out.sections = items.length
if (items[1]) { await hit(items[items.length - 1]); await shot('02b-section') }
await hit('.hc__close'); await sleep(900); out.closed = !$('.holo'); await shot('03-closed')
const sx = W * 0.14, sy = H - 90
const run = async (ms) => { const t = []; let on = true, l = performance.now(); const f = (n) => { t.push(n - l); l = n; on && requestAnimationFrame(f) }; requestAnimationFrame((n) => { l = n; requestAnimationFrame(f) }); await sleep(ms); on = false; t.sort((a, b) => a - b); return { fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(1), p99: +t[(t.length * 0.99) | 0].toFixed(1), worst: +t.at(-1).toFixed(0), scale: +window.__resScale.toFixed(2), calls: gl.info.render.calls, tris: gl.info.render.triangles } }
await hit('.touch__btn--auto'); await sleep(2000)
out.drive = await run(15000)
await touch('', [], [H, W]); await sleep(1200); await shot('04-upright'); out.turnNotice = !!$('.rotate'); await touch('', [], [W, H]); await sleep(1500); out.turnedBack = !!$('.touch__pad'); await shot('05-back')
await hit('[aria-label="Menu"]'); await hit([...document.querySelectorAll('.touch__item')].find((b) => /View/.test(b.textContent))); await sleep(2500); await shot('06-page')
return out
