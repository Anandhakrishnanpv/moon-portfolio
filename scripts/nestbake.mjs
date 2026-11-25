// Writes src/experience/inner/nestBaked.ts: the nest's routes, lights and placements, which are always the same.
// Run after changing nest.ts's nodes, links or routing, or fieldSpots.ts: npx vite-node scripts/nestbake.mjs
import fs from 'node:fs'
globalThis.__NEST_COMPUTE = true
const { nestEdges, glows } = await import('../src/experience/inner/nest.ts')
const { fieldSpots, testingSpot } = await import('../src/experience/inner/fieldSpots.ts')
const r = (x, n = 4) => +x.toFixed(n)
const routes = nestEdges().map((e) => [e.a, e.b, e.gate ?? null, e.seal ?? null, e.pts.flatMap((p) => [r(p.rho), r(p.th), r(p.lift, 3), r(p.w, 3), r(p.h, 3)])])
const gl = glows().map((g) => [[...g.p.toArray(), ...g.c, g.r, ...g.wall.toArray(), ...g.n.toArray()].map((x) => r(x, 3)), g.node ?? null])
const spots = JSON.parse(JSON.stringify({ field: fieldSpots(), testing: testingSpot() }))
const json = JSON.stringify({ routes, glows: gl, spots })
fs.writeFileSync('src/experience/inner/nestBaked.ts', `/* written by scripts/nestbake.mjs */\nexport type Baked = { routes: [string, string, string | null, number | null, number[]][]; glows: [number[], string | null][]; spots: unknown }\nexport const BAKED: Baked | null = JSON.parse(${JSON.stringify(json)}) as Baked\n`)
console.log('routes', routes.length, 'lights', gl.length, Math.round(json.length / 1024), 'kB')
