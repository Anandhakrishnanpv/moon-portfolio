const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
let stage = ''
for (let i = 0; i < 120; i++) { stage = document.querySelector('.loader__stage')?.textContent; if (document.querySelector('.loader.is-done')) break; await sleep(500) }
await sleep(1500)
await shot('scene')
return { errs, stage, done: !!document.querySelector('.loader.is-done') }
