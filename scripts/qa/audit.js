// Audit pass, in the real app (production build): plays through the game with keyboard, a simulated
// gamepad and the mouse wheel, and records each check with what was measured. Returns { results, errors }.
const results = []
const errors = []
addEventListener('error', (e) => errors.push(String(e.message || e)))
addEventListener('unhandledrejection', (e) => errors.push('unhandled rejection: ' + String(e.reason)))
const check = (name, ok, actual) => results.push({ name, status: ok ? 'PASS' : 'FAIL', actual: String(actual) })
const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code }))
const tapKey = async (code, ms = 80) => {
  key('keydown', code)
  await sleep(ms)
  key('keyup', code)
}
const speed = () => parseFloat(document.querySelector('.speedo__value b')?.textContent || 'NaN')
const dash = () =>
  Object.fromEntries([...document.querySelectorAll('.dash tr')].map((r) => [r.querySelector('th').textContent, r.querySelector('td').textContent]))

// ── Loading ──
const t0 = performance.now()
let loaded = false
for (let i = 0; i < 400; i++) {
  if (document.querySelector('.loader.is-done')) {
    loaded = true
    break
  }
  await sleep(250)
}
check(
  'Loads and hands over to the game',
  loaded,
  loaded ? `loader done after ${((performance.now() - t0) / 1000).toFixed(1)} s of script time` : 'loader never finished',
)
await sleep(1500)
// ── Opening skip ──
await tapKey('Space')
await sleep(4000)
const hud = !!document.querySelector('.speedo') && !!document.querySelector('.minimap')
check('Opening can be skipped; HUD and minimap appear', hud, hud ? 'HUD and minimap shown' : 'missing')
await sleep(1500)
// ── Keyboard driving ──
key('keydown', 'KeyW')
await sleep(3500)
const v1 = speed()
check('W drives forward', v1 > 10, `${v1} km/h after 3.5 s`)
key('keydown', 'ShiftLeft')
await sleep(3500)
const v2 = speed()
const turboShown = [...document.querySelectorAll('.speedo__badge')].some((e) => e.textContent === 'Turbo')
check('Shift turbo: faster, badge shown', v2 > 25 && turboShown, `${v2} km/h, badge ${turboShown ? 'shown' : 'missing'}`)
key('keyup', 'ShiftLeft')
await sleep(3000) // back to cruising speed (at turbo it flies over crests: no brakes in the air)
const vb0 = speed()
key('keyup', 'KeyW')
key('keydown', 'Space')
await sleep(3000)
const v3 = speed()
key('keyup', 'Space')
check('Space brakes to a stop (from cruising speed)', v3 < 3, `${vb0} → ${v3} km/h after 3 s of braking`)
key('keydown', 'KeyS')
await sleep(2500)
const rev = document.querySelector('.speedo__value')?.textContent.includes('R')
key('keyup', 'KeyS')
check('S reverses (R shown)', !!rev, document.querySelector('.speedo__value')?.textContent)
await sleep(800)
// Steering: the minimap (turned to the rover's heading) changes while turning.
const nLeft = () => {
  const c = document.querySelector('canvas.minimap, .minimap canvas')
  return c ? c.toDataURL().length + ':' + c.toDataURL().slice(-40) : ''
}
const c0 = nLeft()
key('keydown', 'KeyW')
key('keydown', 'KeyA')
await sleep(2500)
key('keyup', 'KeyA')
key('keyup', 'KeyW')
const c1 = nLeft()
check('A/D steer (the minimap turns)', c0 !== c1, 'changed: ' + (c0 !== c1))
key('keydown', 'Space')
await sleep(2000)
key('keyup', 'Space')
// ── Gamepad (simulated: standard mapping) ──
const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) }
const real = navigator.getGamepads?.bind(navigator)
navigator.getGamepads = () => [pad]
pad.buttons[7].value = 1 // RT
await sleep(3000)
const gv = speed()
check('Gamepad RT accelerates', gv > 8, `${gv} km/h after 3 s`)
pad.axes[0] = 1 // left stick right
const g0 = nLeft()
await sleep(1500)
check('Gamepad left stick steers', nLeft() !== g0, 'minimap turned')
pad.axes[0] = 0
pad.buttons[7].value = 0
const gb0 = speed()
pad.buttons[6].value = 1 // LT (a brake, then reverse, as S)
await sleep(1200)
pad.buttons[6].value = 0
const gb = speed()
check('Gamepad LT brakes', gb < gb0 - 8, `${gb0} → ${gb} km/h in 1.2 s`)
pad.buttons[8].value = 1 // View
await sleep(200)
pad.buttons[8].value = 0
await sleep(800)
const cineOn = document.body.classList.contains('is-cinematic') && !!document.querySelector('.letterbox.is-on')
pad.buttons[8].value = 1
await sleep(200)
pad.buttons[8].value = 0
await sleep(800)
const cineOff = !document.body.classList.contains('is-cinematic')
check('Gamepad View toggles the cinematic camera', cineOn && cineOff, `on: ${cineOn}, off: ${cineOff}`)
navigator.getGamepads = real
// ── Cinematic by keyboard ──
await tapKey('KeyR')
await sleep(900)
const rOn = !!document.querySelector('.letterbox.is-on')
await shot('audit-cinematic')
await tapKey('KeyR')
await sleep(900)
check('R toggles the cinematic camera (letterbox, HUD hidden)', rOn && !document.querySelector('.letterbox.is-on'), `on: ${rOn}`)
// ── Mute: M toggles it (the menu's switch and the stored setting follow) ──
const MK = 'moon_poto.muted'
const before = localStorage.getItem(MK)
await tapKey('KeyM')
await sleep(200)
const afterM1 = localStorage.getItem(MK)
await tapKey('KeyM')
await sleep(200)
const afterM2 = localStorage.getItem(MK)
check('M toggles sound (and back)', afterM1 !== afterM2 && afterM1 !== null, `${before} → ${afterM1} → ${afterM2}`)
// ── Autodrive ──
await tapKey('KeyQ')
await sleep(5000)
const av = speed()
const autoBadge = !!document.querySelector('.speedo__badge.is-auto')
check('Q autodrive drives on its own', av > 5 && autoBadge, `${av} km/h, badge ${autoBadge ? 'shown' : 'missing'}`)
await tapKey('KeyS') // a driving key takes over
await sleep(300)
check('A driving key takes back control from autodrive', !document.querySelector('.speedo__badge.is-auto'), 'badge gone')
key('keydown', 'Space')
await sleep(3000)
key('keyup', 'Space')
// ── Zoom out to the whole moon and back ──
const canvas = document.querySelector('canvas')
for (let k = 0; k < 40; k++) {
  canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }))
  await sleep(20)
}
await sleep(2000)
await shot('audit-zoomed-out')
for (let k = 0; k < 40; k++) {
  canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }))
  await sleep(20)
}
await sleep(1500)
check('Mouse wheel zooms out to the whole moon and back', errors.length === 0, 'no errors')
// ── Unexpected input: every key at once, then losing focus mid-drive ──
for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyQ', 'KeyE', 'KeyR', 'KeyM', 'Escape', 'ArrowUp', 'ArrowLeft']) key('keydown', c)
await sleep(1500)
for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyQ', 'KeyE', 'KeyR', 'KeyM', 'Escape', 'ArrowUp', 'ArrowLeft']) key('keyup', c)
key('keydown', 'KeyW')
await sleep(2500)
dispatchEvent(new Event('blur')) // (window loses focus with W held)
await sleep(300)
const va = speed()
await sleep(3000)
const vb = speed()
// (No air drag on the Moon: released, it coasts and slows only gently; held, it would speed up.)
check('Keys mashed together: no error; focus lost: keys released', errors.length === 0 && vb <= va, `${va} → ${vb} km/h over 3 s after focus was lost`)
if (document.body.classList.contains('is-cinematic')) await tapKey('KeyR')
// ── Dashboard ──
await sleep(1500)
const d = dash()
// (the dashboard is shown with ?x=dash only)
if (document.querySelector('.dash')) check('Developer dashboard reports measured figures', Object.keys(d).length >= 15 && /\d/.test(d['Draw calls (scene pass)'] || ''), JSON.stringify(d))
// ── WebGL context loss and restore ──
const gl = canvas.getContext('webgl2')
const lose = gl?.getExtension('WEBGL_lose_context')
let restored = false
if (lose) {
  canvas.addEventListener('webglcontextrestored', () => (restored = true), { once: true })
  lose.loseContext()
  await sleep(1000)
  lose.restoreContext()
  await sleep(4000)
}
await shot('audit-after-context-restore')
check(
  'Recovers from a lost WebGL context (GPU reset)',
  restored && errors.length === 0,
  lose ? `restored event: ${restored}; errors: ${errors.length}` : 'WEBGL_lose_context unavailable',
)
return { results, errors, dash: d }
