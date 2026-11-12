// Controller vibration (systems/input/haptics.ts) with a simulated gamepad whose vibration actuator
// records every effect sent: idle, driving, turbo, braking, a drop from 3 m (landing), autodrive on.
// For each phase: how many effects, the strongest heavy/light motor and trigger values, the average
// light motor. Usage: node scripts/qa.mjs "http://localhost:5210/?x=skipstart" scripts/qa/haptics.js x
const log = []
const act = {
  effects: ['dual-rumble', 'trigger-rumble'],
  playEffect: (type, p) => { log.push({ t: performance.now(), type, s: p.strongMagnitude, w: p.weakMagnitude, lt: p.leftTrigger ?? 0, rt: p.rightTrigger ?? 0 }); return Promise.resolve('complete') },
  reset: () => { log.push({ t: performance.now(), type: 'reset', s: 0, w: 0, lt: 0, rt: 0 }); return Promise.resolve('complete') },
}
const fake = { connected: true, id: 'Simulated controller', index: 0, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false, touched: false })), vibrationActuator: act }
navigator.getGamepads = () => [fake, null, null, null]
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
const { useReveal } = await import('/src/stores/reveal.ts')
for (let i = 0; i < 200; i++) { if (useReveal.getState().stage === 'done') break; dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); await sleep(250) }
await sleep(1500)
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
const phases = {}
const phase = async (name, ms, fn) => {
  const a = log.length
  await fn?.()
  await sleep(ms)
  const e = log.slice(a).filter((x) => x.type !== 'reset')
  const mx = (k) => Math.round(Math.max(0, ...e.map((x) => x[k])) * 100) / 100
  phases[name] = { effects: e.length, resets: log.slice(a).length - e.length, maxStrong: mx('s'), maxWeak: mx('w'), avgWeak: e.length ? Math.round((e.reduce((s, x) => s + x.w, 0) / e.length) * 100) / 100 : 0, maxLT: mx('lt'), maxRT: mx('rt'), types: [...new Set(e.map((x) => x.type))] }
}
const R = window.__rover
await phase('idle', 1500)
await phase('drive', 3000, () => key('KeyW', true))
await phase('turbo', 2500, () => key('ShiftLeft', true))
key('ShiftLeft', false)
await phase('brake', 1500, () => { key('KeyW', false); key('Space', true) })
key('Space', false)
await sleep(2500)
await phase('drop3m', 2500, async () => {
  const b = R.sim.current.body
  const t = b.translation()
  const p = R.pose.current.position
  const up = p.clone().sub({ x: 0, y: -1e9, z: 0 }) // (placeholder, replaced below)
  void up
  const { frameAt } = await import('/src/experience/world/planet.ts')
  const f = frameAt(p)
  b.setTranslation({ x: t.x + f.up.x * 3, y: t.y + f.up.y * 3, z: t.z + f.up.z * 3 }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true)
})
await phase('autodriveOn', 600, () => { key('KeyQ', true); key('KeyQ', false) })
key('KeyQ', true); key('KeyQ', false)
await phase('settle', 2000)
// V switches it off: nothing more is sent.
await phase('vibrationOff', 1500, () => { key('KeyV', true); key('KeyV', false); key('KeyW', true) })
key('KeyW', false); key('KeyV', true); key('KeyV', false)
return phases
