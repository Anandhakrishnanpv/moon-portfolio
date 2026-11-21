// The start sequence (components/StartScreen.tsx) on the production preview with ?x=withstart: the card,
// the loading montage (twice, to see the panels cut), the ready prompt, the press and the hand-off, with
// the times. Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5214/?x=withstart" scripts/qa/startseq.js shots/ss
const t = () => Math.round(performance.now())
const out = {}
await sleep(500)
await shot('1-card')
for (let i = 0; i < 100; i++) {
  if (document.querySelector('.start:not(.is-card)')) break
  await sleep(50)
}
out.montage = t()
await sleep(2600)
await shot('2-loading')
await sleep(5200)
await shot('3-loading-later')
out.status = document.querySelector('.start__loading')?.innerText.replace(/\n/g, ' ')
for (let i = 0; i < 1200; i++) {
  if (document.querySelector('.start__press')) break
  await sleep(50)
}
out.ready = t()
await sleep(800)
await shot('4-ready')
out.prompt = document.querySelector('.start__press')?.innerText
dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }))
await sleep(450)
await shot('5-launch')
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(50)
}
out.playable = t()
await sleep(3500)
await shot('6-game')
return out
