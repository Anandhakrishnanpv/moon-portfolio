import * as THREE from 'three'
import { onWorldAudio, type WorldAudio } from './worldAudio'
import { voices, type Mini, type Voice } from '../crowd/minis'

/**
 * The mini workers' voices (systems/crowd/minis.ts queues them): a little language of their own, made here and
 * nothing recorded — a buzzing source (a sawtooth, its pitch by size: high for children, low for elders) through
 * two formant filters gliding between vowels, a syllable every ~90 ms with a breath between words. There's no air
 * on the moon: they're heard as the rover hears them, over its radio — a band-pass, a touch of grit — and only
 * near (within ~30 m), louder the nearer, panned to where they are.
 *
 *  chat: a word or three of chatter · giggle: quick high syllables falling · squeak: one sharp rising chirp ·
 *  cheer: a bright rising run · sigh: a low falling hum · hum: a soft tune · chirp: two notes, up.
 */
const RANGE = 30
const VOWELS: [number, number][] = [
  [800, 1200], // a
  [400, 2000], // e
  [300, 2300], // i
  [450, 800], // o
  [330, 900], // u
]
let bus: { input: GainNode; pan: StereoPannerNode } | null = null
let busy = 0

function setup(A: WorldAudio) {
  const c = A.ctx
  const input = c.createGain()
  input.gain.value = 0.9
  // the radio: band-limited, a little grit
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 280
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 3600
  const grit = c.createWaveShaper()
  const curve = new Float32Array(256)
  for (let i = 0; i < 256; i++) {
    const x = (i / 255) * 2 - 1
    curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2)
  }
  grit.curve = curve
  const pan = c.createStereoPanner()
  input.connect(hp).connect(lp).connect(grit).connect(pan).connect(A.master)
  bus = { input, pan }
}

/** One voice event as a burst of syllables. */
function speak(A: WorldAudio, m: Mini, v: Voice, level: number, pan: number) {
  const c = A.ctx
  const t0 = c.currentTime + 0.01
  const base = m.role === 'child' ? 620 : m.role === 'elder' ? 210 : 340 + (m.id % 7) * 18
  const out = c.createGain()
  out.gain.value = level
  const p = c.createStereoPanner()
  p.pan.value = pan
  out.connect(p).connect(bus!.input)
  const src = c.createOscillator()
  src.type = 'sawtooth'
  const f1 = c.createBiquadFilter(),
    f2 = c.createBiquadFilter()
  f1.type = f2.type = 'bandpass'
  f1.Q.value = 7
  f2.Q.value = 9
  const env = c.createGain()
  env.gain.value = 0
  src.connect(f1).connect(env)
  src.connect(f2).connect(env)
  env.connect(out)
  let t = t0
  const syl = (pitch: number, dur: number, vowel: number, peak = 0.5) => {
    const [a, b] = VOWELS[vowel % VOWELS.length]
    src.frequency.setTargetAtTime(pitch, t, 0.012)
    f1.frequency.setTargetAtTime(a * (m.role === 'child' ? 1.25 : 1), t, 0.02)
    f2.frequency.setTargetAtTime(b * (m.role === 'child' ? 1.2 : 1), t, 0.02)
    env.gain.setTargetAtTime(peak, t, 0.008)
    env.gain.setTargetAtTime(0, t + dur * 0.7, 0.02)
    t += dur
  }
  const r = Math.random
  if (v === 'chat') {
    const n = 2 + Math.floor(r() * 5)
    for (let i = 0; i < n; i++) {
      syl(base * (0.9 + r() * 0.35) * (i === n - 1 ? 1.15 : 1), 0.07 + r() * 0.06, Math.floor(r() * 5))
      if (r() < 0.25) t += 0.06
    }
  } else if (v === 'giggle') {
    for (let i = 0; i < 5; i++) syl(base * (1.7 - i * 0.1), 0.06, 1 + (i % 2), 0.4)
  } else if (v === 'squeak') {
    src.frequency.setValueAtTime(base * 1.4, t)
    syl(base * 2.6, 0.16, 2, 0.6)
  } else if (v === 'cheer') {
    for (let i = 0; i < 4; i++) syl(base * (1 + i * 0.22), 0.09, 0, 0.6)
    syl(base * 2, 0.22, 2, 0.6)
  } else if (v === 'sigh') {
    syl(base * 0.9, 0.12, 3, 0.35)
    syl(base * 0.7, 0.35, 4, 0.25)
  } else if (v === 'hum') {
    const tune = [1, 1.12, 1.26, 1.12, 1.5]
    const start = Math.floor(r() * 3)
    for (let i = 0; i < 3; i++) syl(base * tune[(start + i) % tune.length], 0.18, 4, 0.25)
  } else if (v === 'chirp') {
    syl(base * 1.3, 0.08, 1, 0.5)
    syl(base * 1.8, 0.12, 2, 0.5)
  }
  src.start(t0)
  src.stop(t + 0.15)
  busy++
  src.onended = () => {
    busy--
    out.disconnect()
  }
}

const rel = new THREE.Vector3(),
  right = new THREE.Vector3()
onWorldAudio((A, _t, _dt, camera) => {
  if (!bus) setup(A)
  // the nearest few each frame; the rest let go (they're too far, or too many at once)
  right.set(1, 0, 0).applyQuaternion(camera.quaternion)
  let n = 0
  for (const e of voices) {
    if (n >= 3 || busy > 10) break
    rel.copy(e.m.pos).sub(camera.position)
    const d = rel.length()
    if (d > RANGE) continue
    const level = 0.32 * Math.pow(1 - d / RANGE, 1.6) * (e.m.role === 'child' ? 0.8 : 1)
    if (level < 0.01) continue
    speak(A, e.m, e.v, level, THREE.MathUtils.clamp(rel.dot(right) / Math.max(d, 1), -1, 1) * 0.8)
    n++
  }
  voices.length = 0
})
