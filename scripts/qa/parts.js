for (let i = 0; i < 80 && !window.__ok; i++) await sleep(250)
await sleep(800)
for (const v of ['side', 'tq', 'top', 'front', 'back', 'tqb']) { view(v); await sleep(300); await shot(v) }
return 'ok'
