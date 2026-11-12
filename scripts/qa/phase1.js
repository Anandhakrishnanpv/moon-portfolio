// Phase 1 checks (docs/AUDIT-2026-11-12.md C1–C3), by URL flags:
//  - default: the text portfolio is in the page but visually hidden; the skip link's target shows it; the
//    metadata is there;
//  - ?x=nowebgl: no canvas, the portfolio shown as the page with a notice;
//  - ?x=touch (run at phone size): the touch controls appear once the world is handed over; pushing the
//    stick drives the rover; dragging looks around; Auto toggles autodrive.
// Usage: QA_SIZE=390,844 node scripts/qa.mjs "http://localhost:5210/?x=skipstart,touch" scripts/qa/phase1.js shots/p1
const out = {}
const pf = document.getElementById('portfolio')
const rect = () => { const r = pf.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)] }
out.meta = {
  description: !!document.querySelector('meta[name=description]'),
  og: !!document.querySelector('meta[property="og:title"]'),
  jsonld: JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent || '{}')['@type'],
  sections: pf.querySelectorAll('section').length,
  h1: pf.querySelector('h1')?.textContent,
}
if (location.search.includes('nowebgl')) {
  await sleep(1500)
  out.nowebgl = { canvas: !!document.querySelector('canvas'), bodyClass: document.body.className, portfolio: rect(), notice: document.querySelector('.pf-notice')?.textContent }
  await shot('nowebgl')
  return out
}
out.hiddenSize = rect()
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
await sleep(4000)
// (the opening's end: the reveal hands over)
for (let i = 0; i < 120; i++) { if ((await import('/src/stores/reveal.ts')).useReveal.getState().stage === 'done') break; await sleep(250) }
location.hash = '#portfolio'
await sleep(500)
out.skipShown = rect()
await shot('text')
location.hash = ''
await sleep(500)
out.afterBack = rect()
if (location.search.includes('touch')) {
  const touch = document.querySelector('.touch')
  out.touch = { shown: !!touch, buttons: [...document.querySelectorAll('.touch__btn')].map((b) => b.textContent) }
  await shot('touch')
  const zone = document.querySelector('.touch__stickzone')
  const r = zone.getBoundingClientRect()
  const x = r.left + r.width * 0.5, y = r.top + r.height * 0.6
  const ev = (type, cx, cy, target = zone) => target.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: cx, clientY: cy, bubbles: true, pointerType: 'touch' }))
  const R = window.__rover
  const p0 = R.pose.current.position.clone()
  ev('pointerdown', x, y)
  ev('pointermove', x, y - 60)
  await sleep(2500)
  await shot('driving')
  out.speedWhilePushed = Math.round(R.pose.current.speed * 10) / 10
  ev('pointerup', x, y - 60)
  out.moved = Math.round(R.pose.current.position.distanceTo(p0) * 10) / 10
  // Look: a drag on the right half.
  const look = document.querySelector('.touch__look')
  const cam0 = window.__cam ? null : null
  ev('pointerdown', innerWidth * 0.8, innerHeight * 0.3, look)
  ev('pointermove', innerWidth * 0.8 - 120, innerHeight * 0.3, look)
  ev('pointerup', innerWidth * 0.8 - 120, innerHeight * 0.3, look)
  void cam0
  const auto = [...document.querySelectorAll('.touch__btn')].find((b) => b.textContent === 'Auto')
  auto.click()
  await sleep(300)
  out.autoOn = (await import('/src/systems/autodrive/autopilot.ts')).useAutodrive.getState().on
  auto.click()
}
return out
