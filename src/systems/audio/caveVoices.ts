import { cinema } from '../../experience/world/cinema'
import { onWorldAudio, type WorldAudio } from './worldAudio'

/**
 * The Deep's own sound, on top of the cave bed in worldAudio.ts (synthesised, nothing recorded):
 *  - the deep dark noise: a sub-bass pressure in the rock (brown noise under 60 Hz, a 31 Hz tone breathing slowly)
 *    and a hollow mid-band rush that swells and falls like air moving through far tunnels;
 *  - voices: every 7–20 s, somewhere off in the dark and set back in the reverb, something that isn't a voice —
 *    a throat (a buzzing source through moving vowel formants, pitched too low or too high, ring-modulated), a
 *    chatter of whispered syllables, or a moan of three detuned tones sliding down. Never twice the same;
 *  - the keystones waking (caveVoice('wake')): a struck bell, inharmonic, with a low swell under it.
 * Quieted while the Heart's message plays (`duck`).
 */
let deep: { gain: GainNode; sub: OscillatorNode; rush: BiquadFilterNode; rushG: GainNode } | null = null
let next = 5
let pending: 'wake'[] = []
/** 0…1: how far the voices and the deep noise are pulled down (the message playing: components/CaveCaption.tsx). */
export const caveDuck = { v: 0 }

export function caveVoice(kind: 'wake') {
  pending.push(kind)
}

function setup(A: WorldAudio) {
  const c = A.ctx
  const gain = c.createGain()
  gain.gain.value = 0
  gain.connect(A.master)
  const send = c.createGain()
  send.gain.value = 0.3
  gain.connect(send).connect(A.verbIn)
  // sub pressure
  const b = c.createBufferSource()
  b.buffer = A.brown
  b.loop = true
  b.start(0, Math.random() * 4)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 60
  const bg = c.createGain()
  bg.gain.value = 1.6
  b.connect(lp).connect(bg).connect(gain)
  const sub = c.createOscillator()
  sub.frequency.value = 31
  const sg = c.createGain()
  sg.gain.value = 0.22
  sub.connect(sg).connect(gain)
  sub.start()
  // the far rush
  const n = c.createBufferSource()
  n.buffer = A.noise
  n.loop = true
  n.start(0, Math.random() * 4)
  const rush = c.createBiquadFilter()
  rush.type = 'bandpass'
  rush.frequency.value = 240
  rush.Q.value = 1.4
  const rushG = c.createGain()
  rushG.gain.value = 0.05
  n.connect(rush).connect(rushG).connect(gain)
  deep = { gain, sub, rush, rushG }
}

/** A voice's place: panned, mostly wet (far off in the stone). */
function place(A: WorldAudio, at: number, dur: number, level: number) {
  const c = A.ctx
  const out = c.createGain()
  const env = out.gain
  env.setValueAtTime(0, at)
  env.linearRampToValueAtTime(level, at + dur * 0.3)
  env.setValueAtTime(level, at + dur * 0.6)
  env.linearRampToValueAtTime(0, at + dur)
  const pan = c.createStereoPanner()
  pan.pan.value = Math.random() * 1.8 - 0.9
  const far = c.createBiquadFilter()
  far.type = 'lowpass'
  far.frequency.value = 900 + Math.random() * 2400
  out.connect(far).connect(pan)
  const dry = c.createGain()
  dry.gain.value = 0.25
  pan.connect(dry).connect(A.master)
  const wet = c.createGain()
  wet.gain.value = 1.1
  pan.connect(wet).connect(A.verbIn)
  return out
}

const VOWELS = [
  [300, 870, 2240], // oo
  [730, 1090, 2440], // ah
  [270, 2290, 3010], // ee
  [570, 840, 2410], // aw
  [440, 1020, 2240], // uh
]

function throat(A: WorldAudio, at: number) {
  const c = A.ctx
  const dur = 1.6 + Math.random() * 2.6
  const out = place(A, at, dur, 0.22)
  const low = Math.random() < 0.6
  const f0 = low ? 48 + Math.random() * 30 : 260 + Math.random() * 180
  const src = c.createOscillator()
  src.type = 'sawtooth'
  src.frequency.setValueAtTime(f0, at)
  src.frequency.linearRampToValueAtTime(f0 * (0.7 + Math.random() * 0.6), at + dur)
  const vib = c.createOscillator()
  vib.frequency.value = 4 + Math.random() * 4
  const vg = c.createGain()
  vg.gain.value = f0 * 0.03
  vib.connect(vg).connect(src.frequency)
  // ring modulation: the source times a slow sine (the not-quite-a-voice)
  const ring = c.createGain()
  ring.gain.value = 0
  const rm = c.createOscillator()
  rm.frequency.value = 20 + Math.random() * 70
  rm.connect(ring.gain)
  src.connect(ring)
  const a = VOWELS[Math.floor(Math.random() * VOWELS.length)]
  const b = VOWELS[Math.floor(Math.random() * VOWELS.length)]
  const k = low ? 0.8 : 1.3
  for (let i = 0; i < 3; i++) {
    const f = c.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 9 - i * 2
    f.frequency.setValueAtTime(a[i] * k, at)
    f.frequency.linearRampToValueAtTime(b[i] * k, at + dur * 0.8)
    const fg = c.createGain()
    fg.gain.value = [1, 0.6, 0.3][i]
    ring.connect(f).connect(fg).connect(out)
  }
  for (const o of [src, vib, rm]) {
    o.start(at)
    o.stop(at + dur + 0.1)
  }
  return dur
}

function chatter(A: WorldAudio, at: number) {
  const c = A.ctx
  const dur = 1.2 + Math.random() * 1.6
  const out = place(A, at, dur, 0.3)
  const n = c.createBufferSource()
  n.buffer = A.noise
  n.start(at, Math.random() * 3)
  n.stop(at + dur + 0.1)
  const syl = c.createGain()
  syl.gain.value = 0
  // syllables: a fast irregular chop
  let t = at
  while (t < at + dur) {
    const len = 0.06 + Math.random() * 0.14
    syl.gain.setValueAtTime(0, t)
    syl.gain.linearRampToValueAtTime(0.4 + Math.random() * 0.6, t + len * 0.3)
    syl.gain.linearRampToValueAtTime(0, t + len)
    t += len + Math.random() * 0.08
  }
  const f1 = c.createBiquadFilter()
  f1.type = 'bandpass'
  f1.Q.value = 6
  const f2 = c.createBiquadFilter()
  f2.type = 'bandpass'
  f2.Q.value = 8
  for (let s = 0; s < dur; s += 0.18) {
    const v = VOWELS[Math.floor(Math.random() * VOWELS.length)]
    f1.frequency.setValueAtTime(v[1], at + s)
    f2.frequency.setValueAtTime(v[2], at + s)
  }
  n.connect(syl)
  syl.connect(f1).connect(out)
  syl.connect(f2).connect(out)
  return dur
}

function moan(A: WorldAudio, at: number) {
  const c = A.ctx
  const dur = 3 + Math.random() * 3
  const out = place(A, at, dur, 0.12)
  const base = 110 + Math.random() * 90
  for (const d of [0, 7, -11]) {
    const o = c.createOscillator()
    o.type = 'triangle'
    o.detune.value = d * 10
    o.frequency.setValueAtTime(base, at)
    o.frequency.exponentialRampToValueAtTime(base * 0.6, at + dur)
    o.connect(out)
    o.start(at)
    o.stop(at + dur + 0.1)
  }
  return dur
}

function bell(A: WorldAudio, at: number) {
  const c = A.ctx
  const out = c.createGain()
  out.gain.value = 0.22
  out.connect(A.master)
  const wet = c.createGain()
  wet.gain.value = 0.9
  out.connect(wet).connect(A.verbIn)
  for (const [f, a, d] of [
    [392, 1, 5],
    [392 * 2.76, 0.5, 3],
    [392 * 5.4, 0.25, 2],
    [392 * 8.93, 0.12, 1.2],
    [98, 0.6, 6],
  ]) {
    const o = c.createOscillator()
    o.frequency.value = f
    const e = c.createGain()
    e.gain.setValueAtTime(0, at)
    e.gain.linearRampToValueAtTime(a, at + (f < 200 ? 1.2 : 0.005))
    e.gain.exponentialRampToValueAtTime(0.0001, at + d)
    o.connect(e).connect(out)
    o.start(at)
    o.stop(at + d + 0.1)
  }
}

onWorldAudio((A, t, dt) => {
  const cave = cinema.cave
  if (!deep) {
    if (cave < 0.01) return
    setup(A)
  }
  const d = deep!
  const duck = 1 - 0.75 * caveDuck.v
  d.gain.gain.setTargetAtTime(0.5 * cave * duck, t, 0.8)
  // the far rush, swelling and falling
  d.rushG.gain.setTargetAtTime(0.03 + 0.06 * Math.max(0, Math.sin(t * 0.11) * Math.sin(t * 0.047 + 1)), t, 1)
  d.rush.frequency.setTargetAtTime(200 + 90 * Math.sin(t * 0.07), t, 1)
  d.sub.frequency.setTargetAtTime(31 + 2 * Math.sin(t * 0.05), t, 1)
  for (const k of pending) if (k === 'wake') bell(A, t + 0.02)
  pending = []
  if (cave < 0.5) return
  next -= dt
  if (next <= 0 && caveDuck.v < 0.5) {
    const r = Math.random()
    const len = (r < 0.45 ? throat : r < 0.8 ? chatter : moan)(A, t + 0.05)
    next = len + (caveDuck.v > 0.5 ? 12 : 6) + Math.random() * 12
  }
})
