// "View the Work" end to end (dev or production): the start screen (loading, then the two ways in), the
// page at each section (the camera holding on its station) and mid-flight between two, the header's
// index, the closing, and back into the game through the switch.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=withstart" scripts/qa/tour.js shots/tour
await sleep(1200)
await shot('start-loading')
let ready = false
for (let i = 0; i < 900; i++) {
  if ((ready = !!document.querySelector('.start__ways'))) break
  await sleep(100)
}
if (!ready) return 'not ready'
await sleep(900)
await shot('start-ready')
document.querySelector('.start__way:not(.is-primary)').click()
for (let i = 0; i < 300 && !document.querySelector('.tour'); i++) await sleep(100)
await sleep(5000)
await shot('hero')
const el = document.querySelector('.tour')
const secs = [...el.querySelectorAll('.tour__sec')]
const out = { sections: secs.length, progress: [] }
for (let i = 1; i < secs.length; i++) {
  el.scrollTop = secs[i].offsetTop + 2
  await sleep(i === 1 ? 3500 : 2600)
  out.progress.push(+window.__tourProgress?.toFixed?.(2) || null)
  await shot(`sec-${i}`)
  if (i === 2) {
    el.scrollTop = secs[i].offsetTop + secs[i].offsetHeight * 0.82
    await sleep(700)
    await shot('flight')
  }
}
document.querySelector('.site__switch button').click()
await sleep(3500)
out.mode = document.body.classList.contains('is-work') ? 'work' : 'explore'
await shot('explore')
return out
