// Headless Chrome QA over the DevTools protocol (no packages): node qa.mjs <url> <steps.js> [out-prefix]
// steps.js holds the body of an async function run in the page; `shot('name')` inside it saves a PNG.
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [url, stepsFile, prefix = 'qa'] = process.argv.slice(2)
const steps = readFileSync(stepsFile, 'utf8')
const CHROME = process.env.QA_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9333 + Math.floor(Math.random() * 400)
const prof = mkdtempSync(join(tmpdir(), 'qa-chrome-'))
const proc = spawn(CHROME, [`--remote-debugging-port=${port}`, ...(process.env.QA_HEADED ? [] : ['--headless=new']), `--user-data-dir=${prof}`, '--window-size=' + (process.env.QA_SIZE || '1280,760'), '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.env.QA_HIGHGPU ? ['--force_high_performance_gpu'] : []), ...(process.env.QA_LOWGPU ? ['--force_low_power_gpu'] : []), ...(process.env.QA_DPR ? [`--force-device-scale-factor=${process.env.QA_DPR}`] : []), '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-first-run', ...(process.env.QA_ARGS ? process.env.QA_ARGS.split(' ') : []), 'about:blank'], { stdio: 'ignore' })
// (a run that hangs ends itself, its browser with it: cut off from outside, it left the browser running)
setTimeout(() => { console.log('qa: out of time'); proc.kill(); setTimeout(() => { try { rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* held */ } process.exit(1) }, 1500) }, 1000 * (+process.env.QA_LIMIT || 900)).unref()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let wsUrl
for (let i = 0; i < 50 && !wsUrl; i++) {
  await sleep(200)
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl
  } catch {}
}
const ws = new WebSocket(wsUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const pending = new Map()
const logs = []
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m)
    pending.delete(m.id)
  } else if (m.method === 'Runtime.consoleAPICalled') logs.push(`[${m.params.type}] ` + m.params.args.map((a) => a.value ?? a.description).join(' '))
  else if (m.method === 'Runtime.exceptionThrown') logs.push('[exception] ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text))
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
await send('Runtime.enable')
await send('Page.enable')
// QA_PHONE=844x390x3: a phone of that size (its pointer, its touches: touch('touchStart', [[x, y], …])); QA_SLOW=4: its slower processor.
if (process.env.QA_PHONE) {
  const [w, h, d = 2] = process.env.QA_PHONE.split('x').map(Number)
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: d, mobile: true, screenOrientation: w > h ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36' })
}
if (process.env.QA_SLOW) await send('Emulation.setCPUThrottlingRate', { rate: +process.env.QA_SLOW })
await send('Runtime.addBinding', { name: '__qaTouch' })
ws.addEventListener('message', async (e) => {
  const m = JSON.parse(e.data)
  if (m.method !== 'Runtime.bindingCalled' || m.params.name !== '__qaTouch') return
  const [type, pts, turn] = JSON.parse(m.params.payload)
  if (turn) await send('Emulation.setDeviceMetricsOverride', { width: turn[0], height: turn[1], deviceScaleFactor: 3, mobile: true })
  else await send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  await send('Runtime.evaluate', { expression: 'window.__qaTouchDone && window.__qaTouchDone()' })
})
await send('Page.navigate', { url })
await sleep(1500)
// shot(name): the page asks us for a screenshot through a binding.
await send('Runtime.addBinding', { name: '__qaShot' })
await send('Runtime.addBinding', { name: '__qaProf' })
async function report() {
  const prof = (await send('Profiler.stop')).result.profile
  const self = new Map(), byId = new Map(prof.nodes.map((n) => [n.id, n]))
  const dt = new Map()
  prof.samples.forEach((sid, k) => dt.set(sid, (dt.get(sid) || 0) + (prof.timeDeltas[k] || 0)))
  for (const [sid, us] of dt) {
    const f = byId.get(sid).callFrame
    const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`
    self.set(key, (self.get(key) || 0) + us)
  }
  const total = [...self.values()].reduce((a, b) => a + b, 0)
  console.log('PROFILE (self time, top 30 of ' + (total / 1000).toFixed(0) + ' ms):')
  for (const [k, us] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(((us / total) * 100).toFixed(1).padStart(5) + '%  ' + (us / 1000).toFixed(0).padStart(6) + ' ms  ' + k)
  // …and with what each calls (top 45, functions under half the total)
  const inc = new Map()
  const sum = (n, seen) => { let t = dt.get(n.id) || 0; const key = `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber + 1}`; const first = !seen.has(key); if (first) seen.add(key); for (const c of n.children || []) t += sum(byId.get(c), seen); if (first) { seen.delete(key); inc.set(key, (inc.get(key) || 0) + t) } return t }
  sum(prof.nodes[0], new Set())
  console.log('INCLUSIVE:'); for (const [k, us] of [...inc].sort((a, b) => b[1] - a[1]).slice(0, 60)) console.log(((us / total) * 100).toFixed(1).padStart(5) + '%  ' + k)
}

const shots = []
ws.addEventListener('message', async (e) => {
  const m = JSON.parse(e.data)
  if (m.method === 'Runtime.bindingCalled' && m.params.name === '__qaProf') {
    // profile('start') / profile('stop'): sample the main thread's CPU between the two, print where it went.
    if (m.params.payload === 'start') {
      await send('Profiler.enable')
      await send('Profiler.setSamplingInterval', { interval: 500 })
      await send('Profiler.start')
    } else await report()
    await send('Runtime.evaluate', { expression: 'window.__qaProfDone && window.__qaProfDone()' })
  }
  if (m.method === 'Runtime.bindingCalled' && m.params.name === '__qaShot') {
    const r = await send('Page.captureScreenshot', { format: 'png' })
    const f = `${prefix}-${m.params.payload}.png`
    writeFileSync(f, Buffer.from(r.result.data, 'base64'))
    shots.push(f)
    await send('Runtime.evaluate', { expression: `window.__qaDone && window.__qaDone(${JSON.stringify(m.params.payload)})` })
  }
})
const wrapped = `(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = (n) => new Promise((r) => { window.__qaDone = () => r(); __qaShot(n) });
  const touch = (type, pts = [], turn) => new Promise((r) => { window.__qaTouchDone = () => r(); __qaTouch(JSON.stringify([type, pts, turn])) });
  const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await sleep(60); await touch('touchEnd') };
  const profile = (what) => new Promise((r) => { window.__qaProfDone = () => r(); __qaProf(what) });
  const kd = (k, hold = 0) => { dispatchEvent(new KeyboardEvent('keydown', { key: k })); if (hold >= 0) setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { key: k })), hold) };
  ${steps}
})()`
const r = await send('Runtime.evaluate', { expression: wrapped, awaitPromise: true, returnByValue: true, timeout: 600000 })

console.log(JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description ?? r, null, 1))
console.log(logs.filter((l) => !l.includes('pointer lock')).slice(-25).join('\n'))
console.log('shots:', shots.join(' '))
ws.close()
proc.kill()
// (its profile with it: left behind, they filled the disk)
await new Promise((r) => (proc.exitCode !== null ? r() : (proc.on('exit', r), setTimeout(r, 3000))))
try { rmSync(prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }) } catch { /* still held: left */ }
