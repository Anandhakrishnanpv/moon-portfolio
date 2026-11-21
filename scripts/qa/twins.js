// The twins (dev server): the rig close up (suspension, wheels), the arm out and the laser at a survey site,
// Opti, and a meeting with its radio caption.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/twins.js shots/tw
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(3000)
const { percy, opti, story } = await import('/src/systems/npc/twins.ts')
const C = window.__cam
const b = window.__rover.sim.current.body
const park = (p) => b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
const shotAt = async (n, who, f, u, s, tu = 0.8, wait = 700) => {
  const r = who.fwd.clone().cross(who.up)
  const p = who.pos.clone().addScaledVector(who.fwd, f).addScaledVector(who.up, u).addScaledVector(r, s)
  C.set(p.toArray(), who.pos.clone().addScaledVector(who.up, tu).toArray())
  await sleep(wait)
  await shot(n)
}
// The player out of the way (but within earshot), so they drive.
story.playerCool.percy = story.playerCool.opti = 999
park(percy.pos.clone().addScaledVector(percy.up, 2).addScaledVector(percy.fwd, -30))
await sleep(4000)
await shotAt('percy-side', percy, 0.3, 0.7, 5.2)
await shotAt('percy-front', percy, 5.5, 1.2, 2.5)
await shotAt('percy-wheels', percy, 1.0, 0.35, 3.0, 0.25)
// Science: jump Percy to the end of his route.
if (percy.route) { percy.pos.copy(percy.route.points[percy.route.points.length - 1]); percy.at = percy.route.length - 0.5 }
for (let i = 0; i < 60 && !(percy.mode === 'science' && percy.modeT > 7); i++) await sleep(250)
await shotAt('percy-arm', percy, 4.5, 1.3, 4.0)
for (let i = 0; i < 20 && percy.laser < 0.4; i++) await sleep(150)
await shotAt('percy-laser', percy, 3, 2.0, 5.5, 0.8, 50)
// Opti.
await shotAt('opti', opti, 5, 1.4, 4.5)
// A meeting: bring Opti near Percy.
opti.pos.copy(percy.pos).addScaledVector(percy.fwd, 18)
story.meetCool = 0
park(percy.pos.clone().addScaledVector(percy.up, 2).addScaledVector(percy.fwd.clone().cross(percy.up), 22))
for (let i = 0; i < 80 && !(story.beat.kind === 'meet' && story.beat.endAt > 0); i++) await sleep(250)
await sleep(2500)
const mid = percy.pos.clone().add(opti.pos).multiplyScalar(0.5)
const side = percy.fwd.clone().cross(percy.up)
C.set(mid.clone().addScaledVector(side, 11).addScaledVector(percy.up, 3).toArray(), mid.clone().addScaledVector(percy.up, 1).toArray())
await sleep(600)
await shot('meeting')
return { beat: story.beat.kind, radio: document.querySelector(".twin-radio")?.innerText }
