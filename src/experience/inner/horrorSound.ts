import * as THREE from 'three'
import { hollowAudio } from './sound'

/**
 * The sound of being hunted, synthesised live: the Matron's breath, her clicking, her steps in the rock, her roar;
 * the strings and drum of the chase; your own heart; and the blow of a scare. Placed by where she is.
 */
const v = new THREE.Vector3(),
  rt = new THREE.Vector3()
const panOf = (at: THREE.Vector3, cam: THREE.Camera) => {
  v.copy(at).sub(cam.position)
  const d = v.length()
  rt.setFromMatrixColumn(cam.matrixWorld, 0)
  return { d, pan: d > 0.5 ? THREE.MathUtils.clamp(v.dot(rt) / d, -1, 1) * 0.85 : 0 }
}
type Loops = { breath: GainNode; bp: BiquadFilterNode; bp2: BiquadFilterNode; pan: StereoPannerNode; chase: GainNode; saw: OscillatorNode[]; dread: GainNode }
let L: Loops | null = null
let nextBeat = 0,
  nextDrum = 0,
  nextClick = 0
let curve: Float32Array<ArrayBuffer> | null = null
const dist = (ctx: AudioContext, k = 6) => {
  if (!curve) {
    curve = new Float32Array(1024)
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1
      curve[i] = Math.tanh(x * k)
    }
  }
  const w = ctx.createWaveShaper()
  w.curve = curve
  return w
}
function build() {
  const A = hollowAudio()
  if (!A) return null
  const { ctx } = A
  const src = (b: AudioBuffer) => {
    const s = ctx.createBufferSource()
    s.buffer = b
    s.loop = true
    s.start(0, Math.random() * 2)
    return s
  }
  const pan = ctx.createStereoPanner()
  const breath = ctx.createGain()
  breath.gain.value = 0
  const bp = ctx.createBiquadFilter(),
    bp2 = ctx.createBiquadFilter()
  bp.type = bp2.type = 'bandpass'
  bp.Q.value = 3.5
  bp2.Q.value = 6
  const n = src(A.noise)
  n.connect(bp).connect(breath)
  n.connect(bp2).connect(breath)
  breath.connect(pan).connect(A.master)
  const send = ctx.createGain()
  send.gain.value = 0.7
  pan.connect(send).connect(A.verbIn)
  // the chase: a cluster of strings, sawing
  const chase = ctx.createGain()
  chase.gain.value = 0
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 1400
  const saw = [110, 116.5, 123.5, 155.6, 164.8, 233.1].map((f) => {
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = 0.035
    o.connect(g).connect(lp)
    o.start()
    return o
  })
  lp.connect(chase).connect(A.master)
  chase.connect(A.verbIn)
  // dread: one low note that won't settle, and air
  const dread = ctx.createGain()
  dread.gain.value = 0
  for (const f of [36.7, 38.9, 55.2]) {
    const o = ctx.createOscillator()
    o.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = 0.2
    o.connect(g).connect(dread)
    o.start()
  }
  dread.connect(A.master)
  return (L = { breath, bp, bp2, pan, chase, saw, dread })
}
const hit = (f0: number, f1: number, dur: number, vol: number, pan = 0, type: OscillatorType = 'sine', at = 0) => {
  const A = hollowAudio()
  if (!A) return
  const t = A.ctx.currentTime + at
  const o = A.ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur)
  const g = A.ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  const p = A.ctx.createStereoPanner()
  p.pan.value = pan
  o.connect(g).connect(p).connect(A.master)
  p.connect(A.verbIn)
  o.start(t)
  o.stop(t + dur + 0.05)
}
const burst = (type: BiquadFilterType, f0: number, f1: number, q: number, dur: number, vol: number, pan = 0, at = 0, drive = 0) => {
  const A = hollowAudio()
  if (!A) return
  const t = A.ctx.currentTime + at
  const s = A.ctx.createBufferSource()
  s.buffer = A.noise
  s.loop = true
  const b = A.ctx.createBiquadFilter()
  b.type = type
  b.Q.value = q
  b.frequency.setValueAtTime(f0, t)
  b.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = A.ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.1))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  const p = A.ctx.createStereoPanner()
  p.pan.value = pan
  s.connect(b)
  if (drive) b.connect(dist(A.ctx)).connect(g)
  else b.connect(g)
  g.connect(p).connect(A.master)
  p.connect(A.verbIn)
  s.start(t, Math.random())
  s.stop(t + dur + 0.05)
}
/** Her foot coming down. */
export function matronStep(at: THREE.Vector3, cam: THREE.Camera, run: number) {
  const { d, pan } = panOf(at, cam)
  const k = Math.max(0, 1 - d / 60) ** 1.6
  if (k < 0.01) return
  hit(70, 28, 0.34, 0.75 * k * (0.7 + 0.3 * run), pan)
  burst('lowpass', 420, 90, 0.8, 0.22, 0.5 * k, pan)
  if (d < 28) burst('bandpass', 2600, 1600, 2, 0.09, 0.14 * k, pan, 0.03) // claws
}
/** Her throat. `kind`: the hunting roar, the scream at the end, a low growl. */
export function matronVoice(kind: 'roar' | 'scream' | 'growl', at: THREE.Vector3, cam: THREE.Camera, vol = 1) {
  const A = hollowAudio()
  if (!A) return
  const { ctx } = A
  const t = ctx.currentTime
  const { d, pan } = panOf(at, cam)
  const k = vol * Math.max(0.05, 1 - d / 75) ** 1.3
  const dur = kind === 'growl' ? 1.6 : kind === 'roar' ? 2.5 : 1.9
  const out = ctx.createGain()
  out.gain.setValueAtTime(0.0001, t)
  out.gain.linearRampToValueAtTime((kind === 'growl' ? 0.4 : 0.85) * k, t + (kind === 'scream' ? 0.03 : 0.16))
  out.gain.setValueAtTime((kind === 'growl' ? 0.4 : 0.85) * k, t + dur * 0.55)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  const p = ctx.createStereoPanner()
  p.pan.value = pan
  out.connect(p).connect(A.master)
  const send = ctx.createGain()
  send.gain.value = 1.1
  p.connect(send).connect(A.verbIn)
  const sh = dist(ctx)
  const pre = ctx.createGain()
  pre.gain.value = 1.6
  pre.connect(sh)
  // two throats: one low and torn, one high, a little out
  const base = kind === 'growl' ? 46 : kind === 'roar' ? 78 : 210
  for (const [m, g0, ty] of [[1, 0.6, 'sawtooth'], [1.49, 0.35, 'sawtooth'], [2.03, 0.3, 'square'], [kind === 'scream' ? 5.3 : 4.1, 0.2, 'sawtooth']] as [number, number, OscillatorType][]) {
    const o = ctx.createOscillator()
    o.type = ty
    const f = base * m
    o.frequency.setValueAtTime(f * 0.7, t)
    o.frequency.linearRampToValueAtTime(f * (kind === 'growl' ? 1 : 1.5), t + dur * 0.22)
    o.frequency.exponentialRampToValueAtTime(f * (kind === 'scream' ? 0.9 : 0.5), t + dur)
    const fm = ctx.createOscillator()
    fm.frequency.value = kind === 'growl' ? 17 + m * 3 : 29 + m * 11
    const fg = ctx.createGain()
    fg.gain.value = f * (kind === 'growl' ? 0.35 : 0.5)
    fm.connect(fg).connect(o.frequency)
    const g = ctx.createGain()
    g.gain.value = g0
    o.connect(g).connect(pre)
    for (const x of [o, fm]) {
      x.start(t)
      x.stop(t + dur + 0.1)
    }
  }
  const s = ctx.createBufferSource()
  s.buffer = A.noise
  s.loop = true
  const ng = ctx.createGain()
  ng.gain.value = kind === 'growl' ? 0.25 : 0.7
  s.connect(ng).connect(pre)
  s.start(t)
  s.stop(t + dur + 0.1)
  // formants that move as the maw opens
  for (const [f0, f1, q, g0] of kind === 'scream' ? [[900, 1900, 4, 0.8], [2400, 3400, 5, 0.6], [5200, 4200, 3, 0.25]] : [[220, 620, 3, 1], [700, 1500, 4, 0.6], [2100, 2700, 4, 0.22]]) {
    const b = ctx.createBiquadFilter()
    b.type = 'bandpass'
    b.Q.value = q
    b.frequency.setValueAtTime(f0, t)
    b.frequency.linearRampToValueAtTime(f1, t + dur * 0.3)
    b.frequency.linearRampToValueAtTime(f0 * 0.8, t + dur)
    const g = ctx.createGain()
    g.gain.value = g0
    sh.connect(b).connect(g).connect(out)
  }
  hit(kind === 'growl' ? 50 : 95, 26, dur * 0.8, 0.5 * k, pan)
}
/** A scare: everything at once. */
export function sting(level = 1, pan = 0) {
  hit(1900, 240, 0.9, 0.22 * level, pan, 'sawtooth')
  hit(2350, 310, 0.8, 0.2 * level, -pan, 'sawtooth')
  hit(92, 24, 1.5, 0.95 * level)
  burst('bandpass', 4200, 900, 1.1, 1.0, 0.85 * level, pan, 0, 1)
  burst('lowpass', 900, 60, 0.7, 1.6, 0.8 * level)
  for (let i = 0; i < 5; i++) hit(700 + i * 137, 1500 + i * 190, 0.55, 0.06 * level, (i - 2) * 0.35, 'sawtooth', i * 0.012)
}
/** A shriek from a small throat (the watchers). */
export function shriek(pan = 0, level = 1) {
  for (const [f, g] of [[640, 0.16], [1010, 0.12], [1530, 0.1]]) {
    hit(f * 0.8, f * 2.3, 0.75, g * level, pan, 'sawtooth')
    hit(f * 1.02, f * 2.1, 0.7, g * level * 0.7, pan, 'square', 0.01)
  }
  burst('bandpass', 2600, 4600, 3, 0.8, 0.55 * level, pan, 0, 1)
}
export function drag(pan = 0, level = 1) {
  burst('bandpass', 420, 260, 1.4, 1.1, 0.35 * level, pan)
}
export function blades(level = 1) {
  for (let i = 0; i < 3; i++) burst('bandpass', 3800 + i * 900, 2600, 9, 0.5, 0.22 * level, 0, i * 0.07)
  hit(310, 345, 1.6, 0.06 * level, 0, 'sawtooth')
}
export function flesh(level = 1) {
  burst('lowpass', 1400, 200, 1.4, 0.35, 0.9 * level, 0, 0, 1)
  burst('bandpass', 900, 380, 2, 0.5, 0.5 * level, 0, 0.12)
}
/** Every frame: her breath and clicks where she is, the chase, your heart. `near` 0…1, `chase` 0…1. */
export function horrorTick(at: THREE.Vector3 | null, cam: THREE.Camera, near: number, chase: number, dread: number) {
  const A = hollowAudio()
  if (!A) return
  if (!L && !build()) return
  const l = L!
  const t = A.ctx.currentTime
  l.chase.gain.setTargetAtTime(0.5 * chase, t, chase > 0.1 ? 0.25 : 1.2)
  l.saw.forEach((o, i) => o.detune.setTargetAtTime(Math.sin(t * (5.5 + i * 0.7)) * 22 + Math.sin(t * 0.9 + i) * 30, t, 0.04))
  l.dread.gain.setTargetAtTime(0.35 * dread, t, 0.8)
  if (at) {
    const { d, pan } = panOf(at, cam)
    const k = Math.max(0, 1 - d / 34) ** 2
    const w = 1.5 + chase * 1.6
    const s = Math.sin(t * w)
    l.breath.gain.setTargetAtTime(k * 1.5 * Math.max(0.04, s > 0 ? s : -s * 0.6), t, 0.05)
    l.bp.frequency.setTargetAtTime(s > 0 ? 260 : 420, t, 0.1)
    l.bp2.frequency.setTargetAtTime(s > 0 ? 900 : 1500, t, 0.1)
    l.pan.pan.setTargetAtTime(pan, t, 0.1)
    if (k > 0.015 && t > nextClick) {
      // clicks deep in the throat, in runs
      const n = 5 + Math.floor(Math.random() * 14)
      for (let i = 0; i < n; i++) burst('bandpass', 1500 - i * 40, 1100, 14, 0.03, 0.6 * k, pan, i * (0.034 + 0.003 * i))
      nextClick = t + 1.4 + Math.random() * (chase > 0.5 ? 1.6 : 4)
    }
  } else l.breath.gain.setTargetAtTime(0, t, 0.3)
  if (chase > 0.25 && t > nextDrum) {
    nextDrum = t + 0.44 - 0.12 * near
    hit(88, 34, 0.3, 0.6 * chase)
    burst('lowpass', 300, 80, 0.8, 0.16, 0.35 * chase)
  }
  if (near > 0.08 && t > nextBeat) {
    nextBeat = t + 1.05 - 0.6 * near
    hit(58, 34, 0.16, 0.5 * near)
    hit(50, 30, 0.18, 0.4 * near, 0, 'sine', 0.17)
  }
}
