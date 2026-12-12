// The station panels (components/StationUI.tsx): the first station (the owner's name and Moon Shards) and a résumé
// section; then Play opens Moon Shards. Usage: node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf" scripts/qa/stations.js shots/st
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(4000)
const out = {}
window.__openStation('start'); await sleep(2500)
out.start = document.querySelector('.tx__main')?.innerText.slice(0, 300)
await shot('start')
window.__openStation('skills'); await sleep(2500)
out.skills = document.querySelector('.tx__main')?.innerText.slice(0, 200)
await shot('skills')
window.__openStation('start'); await sleep(2000)
document.querySelector('.tx__start button')?.click(); await sleep(3000)
const { useShards } = await import('/src/systems/shards/shards.ts')
out.shardsOpen = useShards.getState().open
await shot('shards')
out.echo = !!document.querySelector('.echo, .tx-card, [class*=echo]')
out.objective = document.querySelector('.objective')?.innerText.slice(0, 120)
return out
