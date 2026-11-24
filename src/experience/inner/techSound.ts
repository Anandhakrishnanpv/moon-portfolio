import * as THREE from 'three'
import { hollowAudio } from './sound'
import type { Hum, Machine } from './tech'

/** The machines' own sound: starting, running (louder the nearer, panned), stopping; and each chamber's room tone. */
type Loop = { g: GainNode; pan: StereoPannerNode; stop: (t: number) => void }
function loop(h: Hum): Loop | null {
  const A = hollowAudio()
  if (!A) return null
  const { ctx } = A
  const g = ctx.createGain()
  g.gain.value = 0
  const pan = ctx.createStereoPanner()
  g.connect(pan).connect(A.master)
  const send = ctx.createGain()
  send.gain.value = 0.3
  pan.connect(send).connect(A.verbIn)
  const body = ctx.createGain()
  body.gain.value = 0.6
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = Math.min(6000, h.f * 9 + 300)
  body.connect(lp).connect(g)
  const all: AudioScheduledSourceNode[] = []
  for (const [m, l] of [[1, 0.2], [h.ratio, 0.11], [h.ratio * 2.003, 0.045]]) {
    const o = ctx.createOscillator()
    o.type = h.type
    o.frequency.value = h.f * m
    const og = ctx.createGain()
    og.gain.value = l
    o.connect(og).connect(body)
    o.start()
    all.push(o)
  }
  const s = ctx.createBufferSource()
  s.buffer = A.noise
  s.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = h.band
  bp.Q.value = 2.5
  const ng = ctx.createGain()
  ng.gain.value = h.noise
  s.connect(bp).connect(ng).connect(body)
  s.start()
  all.push(s)
  const l = ctx.createOscillator()
  l.frequency.value = h.lfo
  const lg = ctx.createGain()
  lg.gain.value = 0.32
  l.connect(lg).connect(body.gain)
  l.start()
  all.push(l)
  return {
    g,
    pan,
    stop: (t) => {
      g.gain.setTargetAtTime(0, t, 0.4)
      for (const x of all) x.stop(t + 2.5)
      setTimeout(() => pan.disconnect(), 3200)
    },
  }
}
const running = new Map<string, Loop>()
const v = new THREE.Vector3(),
  right = new THREE.Vector3()
function place(l: Loop, at: THREE.Vector3, level: number, reach: number, cam: THREE.Camera, t: number) {
  v.copy(at).sub(cam.position)
  const d = v.length()
  right.setFromMatrixColumn(cam.matrixWorld, 0)
  l.pan.pan.setTargetAtTime(d > 1 ? (v.dot(right) / d) * 0.8 : 0, t, 0.15)
  const k = Math.max(0, 1 - d / reach)
  l.g.gain.setTargetAtTime(level * k * k, t, 0.2)
}
/** Keeps the loops of machines that are running and in earshot. */
export function machineLoops(ms: Iterable<Machine>, cam: THREE.Camera) {
  const A = hollowAudio()
  if (!A) return
  const t = A.ctx.currentTime
  for (const m of ms) {
    const d = m.pos.distanceTo(cam.position)
    let l = running.get(m.id)
    if (m.power > 0.02 && d < 45) {
      if (!l && running.size < 5) {
        const made = loop(m.hum)
        if (made) running.set(m.id, (l = made))
      }
      if (l) place(l, m.pos, 0.55 * m.power, 45, cam, t)
    } else if (l) {
      l.stop(t)
      running.delete(m.id)
    }
  }
}
/** A chamber's room tone: the nearest chamber's, one at a time. */
let room: { key: string; l: Loop } | null = null
const ROOMS: Record<string, Hum> = {
  command: { f: 62, type: 'triangle', ratio: 1.5, lfo: 0.23, noise: 0.05, band: 900 },
  navigation: { f: 220, type: 'sine', ratio: 1.335, lfo: 0.11, noise: 0.02, band: 3200 },
  core: { f: 41, type: 'sawtooth', ratio: 2, lfo: 0.7, noise: 0.12, band: 260 },
  engine: { f: 34, type: 'sawtooth', ratio: 1.5, lfo: 0.35, noise: 0.3, band: 140 },
  lifesupport: { f: 70, type: 'sine', ratio: 2, lfo: 0.28, noise: 0.35, band: 520 },
  comms: { f: 330, type: 'sine', ratio: 1.498, lfo: 4.1, noise: 0.1, band: 2400 },
  ai: { f: 49, type: 'square', ratio: 3.01, lfo: 0.09, noise: 0.06, band: 4200 },
  science: { f: 146, type: 'sine', ratio: 1.26, lfo: 0.5, noise: 0.05, band: 1500 },
  bio: { f: 88, type: 'sine', ratio: 1.06, lfo: 1.6, noise: 0.2, band: 380 },
  medical: { f: 440, type: 'sine', ratio: 1.5, lfo: 0.95, noise: 0.03, band: 1900 },
  cryo: { f: 55, type: 'sine', ratio: 1.02, lfo: 0.06, noise: 0.3, band: 5200 },
  surveillance: { f: 123, type: 'triangle', ratio: 2.01, lfo: 0.4, noise: 0.07, band: 2800 },
  intel: { f: 98, type: 'square', ratio: 1.335, lfo: 5.3, noise: 0.05, band: 3600 },
  weapons: { f: 58, type: 'sawtooth', ratio: 1.414, lfo: 0.8, noise: 0.06, band: 700 },
  shield: { f: 100, type: 'sine', ratio: 1.005, lfo: 0.5, noise: 0.04, band: 1200 },
  hangar: { f: 48, type: 'triangle', ratio: 1.33, lfo: 0.15, noise: 0.25, band: 330 },
  shuttle: { f: 52, type: 'triangle', ratio: 1.5, lfo: 0.19, noise: 0.22, band: 600 },
  dormitories: { f: 66, type: 'sine', ratio: 1.189, lfo: 0.13, noise: 0.12, band: 240 },
  alientech: { f: 77, type: 'sawtooth', ratio: 1.414, lfo: 0.31, noise: 0.05, band: 2100 },
  heart: { f: 36, type: 'sine', ratio: 1.059, lfo: 0.9, noise: 0.08, band: 180 },
}
export function roomTone(key: string | null, at: THREE.Vector3 | null, reach: number, cam: THREE.Camera) {
  const A = hollowAudio()
  if (!A) return
  const t = A.ctx.currentTime
  if (room && room.key !== key) {
    room.l.stop(t)
    room = null
  }
  if (!key || !at) return
  if (!room) {
    const l = ROOMS[key] && loop(ROOMS[key])
    if (!l) return
    room = { key, l }
  }
  place(room.l, at, 0.4, reach, cam, t)
}
/** One-shots. */
export function techCue(kind: 'start' | 'stop' | 'warp' | 'scan' | 'lift' | 'denied' | 'zap', pan = 0, level = 1) {
  const A = hollowAudio()
  if (!A) return
  const { ctx } = A
  const t = ctx.currentTime
  const g = ctx.createGain()
  const p = ctx.createStereoPanner()
  p.pan.value = THREE.MathUtils.clamp(pan, -1, 1)
  g.connect(p).connect(A.master)
  const send = ctx.createGain()
  send.gain.value = 0.6
  p.connect(send).connect(A.verbIn)
  const tone = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f0, t + at)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + at + dur)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.0001, t + at)
    og.gain.linearRampToValueAtTime(vol * level, t + at + Math.min(0.06, dur * 0.2))
    og.gain.exponentialRampToValueAtTime(0.0001, t + at + dur)
    o.connect(og).connect(g)
    o.start(t + at)
    o.stop(t + at + dur + 0.05)
  }
  const hiss = (f0: number, f1: number, dur: number, vol: number, at = 0) => {
    const s = ctx.createBufferSource()
    s.buffer = A.noise
    s.loop = true
    const b = ctx.createBiquadFilter()
    b.type = 'bandpass'
    b.Q.value = 1.4
    b.frequency.setValueAtTime(f0, t + at)
    b.frequency.exponentialRampToValueAtTime(f1, t + at + dur)
    const og = ctx.createGain()
    og.gain.setValueAtTime(0.0001, t + at)
    og.gain.linearRampToValueAtTime(vol * level, t + at + dur * 0.3)
    og.gain.exponentialRampToValueAtTime(0.0001, t + at + dur)
    s.connect(b).connect(og).connect(g)
    s.start(t + at, Math.random())
    s.stop(t + at + dur + 0.05)
  }
  if (kind === 'start') {
    tone('sawtooth', 46, 180, 1.4, 0.16)
    tone('sine', 330, 660, 0.5, 0.1, 0.5)
    tone('sine', 495, 990, 0.6, 0.08, 0.75)
    hiss(200, 2400, 1.5, 0.18)
  } else if (kind === 'stop') {
    tone('sawtooth', 170, 34, 1.6, 0.15)
    hiss(1800, 120, 1.5, 0.15)
  } else if (kind === 'warp') {
    tone('sine', 60, 1900, 1.1, 0.2)
    tone('sine', 63, 2100, 1.1, 0.16)
    hiss(150, 6000, 1.15, 0.45)
    tone('sine', 900, 40, 1.8, 0.3, 1.15)
    hiss(5000, 100, 1.6, 0.4, 1.15)
  } else if (kind === 'scan') {
    for (let i = 0; i < 5; i++) tone('square', 700 + i * 130, 1500 + i * 90, 0.13, 0.045, i * 0.14)
  } else if (kind === 'lift') {
    tone('triangle', 70, 420, 1.8, 0.22)
    hiss(90, 1400, 2, 0.25)
  } else if (kind === 'zap') {
    hiss(3500, 500, 0.25, 0.4)
    tone('sawtooth', 1400, 80, 0.3, 0.14)
  } else {
    tone('square', 140, 110, 0.18, 0.1)
    tone('square', 110, 85, 0.3, 0.1, 0.22)
  }
}
