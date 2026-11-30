// Every station's panel, pictured (test build, ?x=skipstart): opened with every signal received.
for (let i = 0; i < 900; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(3000)
const ids = (new URLSearchParams(location.search).get('ids') || 'start,about,skills,projects,experience,education,certifications,contact').split(',')
for (const id of ids) { window.__openStation(id); await sleep(3600); await shot(id) }
return ids.length
