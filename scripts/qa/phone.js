// The game on a phone, by touch alone (the test build: ?x=withstart): the start, driving with the stick, looking, pinching, Turbo, Auto,
// getting out, the menu, map, garage, photo mode, a station, turned upright; with pictures, and how far the rover went.
// QA_PHONE=844x390x3 QA_LIMIT=240 node scripts/qa.mjs "http://localhost:5215/?x=withstart,mobile" scripts/qa/phone.js shots/ph
const out = {}
const $ = (s) => document.querySelector(s)
const until = async (f, ms = 60000) => { const t = performance.now(); while (performance.now() - t < ms) { if (f()) return true; await sleep(100) } return false }
const mid = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
const hit = async (s) => { const el = typeof s === 'string' ? $(s) : s; if (!el) { out['missing ' + s] = true; return false } await tap(...mid(el)); await sleep(700); return true }
const item = async (t) => { await hit('[aria-label="Menu"]'); await hit([...document.querySelectorAll('.touch__item')].find((b) => b.textContent.includes(t)) ?? '.touch__item-' + t) }
const V = () => window.__rover.pose.current
const W = innerWidth, H = innerHeight
out.size = [W, H, devicePixelRatio, matchMedia('(pointer: coarse)').matches]
// Anything off the screen, or a target under 44 px, or two controls over each other.
const audit = (name) => {
  const bad = []
  const bs = [...document.querySelectorAll('.touch button, .pmap__close, .hc__close, .start__way, .hcta')].filter((b) => b.offsetParent !== null || getComputedStyle(b).position === 'fixed')
  const rs = bs.map((b) => [b.getAttribute('aria-label') || b.textContent, b.getBoundingClientRect()])
  for (const [n, r] of rs) { if (r.width < 43.5 || r.height < 43.5) bad.push(`${n} small ${r.width | 0}x${r.height | 0}`); if (r.left < 0 || r.top < 0 || r.right > W + 1 || r.bottom > H + 1) bad.push(`${n} off screen`) }
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const [a, b] = [rs[i][1], rs[j][1]]; const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (ox > 6 && oy > 6 && !$('.touch__menu')) bad.push(`${rs[i][0]} over ${rs[j][0]}`) }
  if (document.documentElement.scrollWidth > W + 1) bad.push('wider than the screen')
  if (bad.length) out['audit ' + name] = bad
}
await until(() => $('.start:not(.is-card)'), 20000)
await sleep(900); await shot('01-start')
out.ready = await until(() => $('.start__way.is-primary'), 100000)
await sleep(900); audit('start'); await shot('02-ready')
await hit('.start__way.is-primary')
await until(() => $('.loader.is-done'), 60000)
out.full = !!document.fullscreenElement
await sleep(3000); await tap(W / 2, H / 2)
out.play = await until(() => $('.touch__pad'), 20000)
await sleep(5000); audit('drive'); await shot('03-drive')
if (!window.__rover) return out
// Drive: the stick pushed up, then up and right.
const p0 = { ...V().position }
const sx = W * 0.14, sy = H - 90
await touch('touchStart', [[sx, sy]]); for (let i = 1; i <= 6; i++) await touch('touchMove', [[sx, sy - i * 9]])
await sleep(2600); out.kmh = +(V().speed * 3.6).toFixed(1); await shot('04-stick')
// …with the right thumb on Turbo, at once; then looking round with it.
const [tx, ty] = mid($('.touch__btn--turbo'))
await touch('touchStart', [[sx, sy - 54], [tx, ty]]); await sleep(1800); out.turboKmh = +(V().speed * 3.6).toFixed(1); out.turboOn = $('.touch__btn--turbo').classList.contains('is-on')
await touch('touchEnd', [[sx, sy - 54]])
const h0 = V().heading
await touch('touchMove', [[sx + 48, sy - 30]]); await sleep(1500); out.steered = +(V().heading - h0).toFixed(2)
await touch('touchEnd'); await sleep(300)
const p1 = V().position
out.drove = +Math.hypot(p1.x - p0.x, p1.y - p0.y, p1.z - p0.z).toFixed(1)
await hit('.touch__btn--brake')
const c0 = window.__cam.pose(); await touch('touchStart', [[W * 0.6, H * 0.4]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[W * 0.6 + i * 14, H * 0.4]]); await touch('touchEnd'); await sleep(400)
const c1 = window.__cam.pose(); out.looked = +Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]).toFixed(2)
const far = () => { const c = window.__cam.pose(); return Math.hypot(c[0] - V().position.x, c[1] - V().position.y, c[2] - V().position.z) }
const f0 = far(); await touch('touchStart', [[W * 0.5, H * 0.4], [W * 0.6, H * 0.4]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[W * 0.5 - i * 8, H * 0.4], [W * 0.6 + i * 8, H * 0.4]]); await touch('touchEnd'); await sleep(900)
out.pinch = [+f0.toFixed(1), +far().toFixed(1)]
await hit('.touch__btn--auto'); out.auto = $('.touch__btn--auto').classList.contains('is-on'); await sleep(2500); await shot('05-auto'); await hit('.touch__btn--auto')
await hit('[aria-label="Menu"]'); audit('menu'); await shot('06-menu'); await hit('[aria-label="Close menu"]')
await hit('[aria-label="Map"]'); await sleep(900); audit('map'); await shot('07-map')
await tap(W * 0.62, H * 0.4); await sleep(500); await shot('08-mapset'); await hit('.pmap__close'); out.mapClosed = !$('.pmap')
await item('Garage'); audit('garage'); await shot('09-garage'); await hit('.pmap__close')
await item('Photo'); audit('photo'); await shot('10-photo'); await hit('[aria-label="Leave photo mode"]')
await item('Cinematic'); await sleep(800); await shot('11-cine'); await hit('[aria-label="Leave the cinematic camera"]')
await hit('.touch__btn--vehicle'); await sleep(3500); audit('foot'); await shot('12-foot')
const q0 = { ...V().position }; await touch('touchStart', [[sx, sy]]); await touch('touchMove', [[sx, sy - 52]]); await sleep(1800); await touch('touchEnd'); out.walked = +Math.hypot(V().position.x - q0.x, V().position.y - q0.y, V().position.z - q0.z).toFixed(1)
return out
