/**
 * The rover's sounds, synthesised live (Web Audio) from what the physics is doing, so every sound follows
 * the drive exactly. The game's licence: there's no air on the Moon, but this is what you'd hear through
 * the rover's frame and your seat.
 *  - Motor: a soft electric hum (a sine, a quiet octave, a faint gear tone, low-passed) rising gently with
 *    wheel speed, a little fuller under load; an airy high tone under turbo.
 *  - Ground: a rumble (filtered noise) with speed, rougher as the springs work.
 *  - Brakes: a squeal and a gritty scrape while braking at speed.
 *  - Big hits: a thump and a short spring creak when a spring is struck hard or the rover lands a jump.
 *  - Small parts: clicks and rattles of loose parts, more often the rougher the ground.
 * Muted with M or the speaker button.
 */
import { soundLevel, useMusic, whenSoundAllowed } from './music'
import { callout } from '../callouts'
import { roverInput, wheelContacts } from '../../experience/rover/telemetry'

const MASTER = 0.45

type Graph = {
  ctx: AudioContext
  master: GainNode
  motor: { a: OscillatorNode; b: OscillatorNode; gear: OscillatorNode; gain: GainNode; filter: BiquadFilterNode }
  turbo: { o: OscillatorNode; gain: GainNode }
  rumble: { gain: GainNode; filter: BiquadFilterNode }
  brake: { sq: GainNode; scrape: GainNode }
  noise: AudioBuffer
}
let g: Graph | null = null

function noiseBuffer(ctx: AudioContext, seconds: number, brown: boolean) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
  const d = b.getChannelData(0)
  let last = 0
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1
    if (brown) {
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5
    } else d[i] = w
  }
  return b
}

function loop(ctx: AudioContext, buf: AudioBuffer) {
  const s = ctx.createBufferSource()
  s.buffer = buf
  s.loop = true
  s.start()
  return s
}

function build(): Graph | null {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  const ctx = new AC()
  const master = ctx.createGain()
  master.gain.value = MASTER * soundLevel()
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
  const osc = (type: OscillatorType, f: number, level: number, to: AudioNode) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = f
    const lg = ctx.createGain()
    lg.gain.value = level
    o.connect(lg).connect(to)
    o.start()
    return o
  }

  // Motor: a soft electric hum — a pure fundamental, a quiet octave and a faint gear tone, low-passed
  // (2026-11-22: the old sawtooth whine grated; this sits under everything).
  const motorFilter = ctx.createBiquadFilter()
  motorFilter.type = 'lowpass'
  motorFilter.frequency.value = 400
  motorFilter.Q.value = 0.5
  const motorGain = ctx.createGain()
  motorGain.gain.value = 0
  motorFilter.connect(motorGain).connect(master)
  const a = osc('sine', 55, 0.6, motorFilter)
  const b = osc('triangle', 110, 0.12, motorFilter)
  const gear = osc('sine', 192, 0.05, motorFilter)
  // Turbo: an airy high tone, barely there.
  const turboGain = ctx.createGain()
  turboGain.gain.value = 0
  turboGain.connect(master)
  const turbo = osc('sine', 600, 0.012, turboGain)

  // Ground rumble: brown noise, band-passed.
  const noise = noiseBuffer(ctx, 2, false)
  const rumbleFilter = ctx.createBiquadFilter()
  rumbleFilter.type = 'lowpass'
  rumbleFilter.frequency.value = 110
  rumbleFilter.Q.value = 0.5
  const rumbleGain = ctx.createGain()
  rumbleGain.gain.value = 0
  loop(ctx, noiseBuffer(ctx, 3, true))
    .connect(rumbleFilter)
    .connect(rumbleGain)
    .connect(master)

  // Brakes: a squeal (a sine with vibrato) and a scrape (high-passed noise).
  const sq = ctx.createGain()
  sq.gain.value = 0
  sq.connect(master)
  const squeal = osc('sine', 1150, 0.08, sq)
  const vib = ctx.createOscillator()
  vib.frequency.value = 7
  const vibDepth = ctx.createGain()
  vibDepth.gain.value = 12
  vib.connect(vibDepth).connect(squeal.frequency)
  vib.start()
  const scrape = ctx.createGain()
  scrape.gain.value = 0
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 900
  loop(ctx, noise).connect(hp).connect(scrape).connect(master)

  return {
    ctx,
    master,
    motor: { a, b, gear, gain: motorGain, filter: motorFilter },
    turbo: { o: turbo, gain: turboGain },
    rumble: { gain: rumbleGain, filter: rumbleFilter },
    brake: { sq, scrape },
    noise,
  }
}

whenSoundAllowed(() => {
  if (!g) g = build()
  void g?.ctx.resume()
})
useMusic.subscribe(() => {
  if (g) g.master.gain.setTargetAtTime(MASTER * soundLevel(), g.ctx.currentTime, 0.1)
})

/** A big hit: a thump (a falling low sine), the spring's creak and the impact's crack. */
function thump(strength: number) {
  if (!g) return
  const { ctx, master } = g
  const t = ctx.currentTime
  const o = ctx.createOscillator()
  o.type = 'sine'
  o.frequency.setValueAtTime(90 + 30 * Math.random(), t)
  o.frequency.exponentialRampToValueAtTime(38, t + 0.25)
  const og = ctx.createGain()
  og.gain.setValueAtTime(0.0001, t)
  og.gain.exponentialRampToValueAtTime(0.5 * strength + 0.001, t + 0.01)
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
  o.connect(og).connect(master)
  o.start(t)
  o.stop(t + 0.4)
  creak(strength * 0.6)
  burst(0.25 * strength, 700, 0.08)
}

/** A spring's creak: a short resonant metallic sweep. */
function creak(strength: number) {
  if (!g || strength < 0.05) return
  const { ctx, master } = g
  const t = ctx.currentTime + 0.03
  const src = ctx.createBufferSource()
  src.buffer = g.noise
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 8
  f.frequency.setValueAtTime(900 + 500 * Math.random(), t)
  f.frequency.exponentialRampToValueAtTime(500, t + 0.18)
  const gg = ctx.createGain()
  gg.gain.setValueAtTime(0.0001, t)
  gg.gain.exponentialRampToValueAtTime(0.35 * strength + 0.001, t + 0.02)
  gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
  src.connect(f).connect(gg).connect(master)
  src.start(t, Math.random())
  src.stop(t + 0.22)
}

/** A short filtered noise burst: a click or rattle of a loose part (high), or an impact (low). */
function burst(level: number, freq: number, dur: number) {
  if (!g) return
  const { ctx, master } = g
  const t = ctx.currentTime
  const src = ctx.createBufferSource()
  src.buffer = g.noise
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = 4
  const gg = ctx.createGain()
  gg.gain.setValueAtTime(level, t)
  gg.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(gg).connect(master)
  src.start(t, Math.random() * 1.5)
  src.stop(t + dur + 0.02)
}

const last = new Float32Array(6)
let primed = false
let lastOn = 6
let air = 0
let rattleOwed = 0

/** Per frame (the rover's useFrame): follows the drive. */
export function updateRoverAudio(dt: number) {
  if (!g || g.ctx.state !== 'running' || dt <= 0) return
  const t = g.ctx.currentTime
  dt = Math.min(dt, 0.1)
  const v = Math.abs(wheelContacts[0].speed)
  // How hard the springs are working (m/s of spring travel, all wheels) and the biggest single hit.
  let work = 0,
    hit = 0,
    on = 0
  for (let i = 0; i < 6; i++) {
    const w = wheelContacts[i]
    if (w.contact) on++
    const sv = primed ? (last[i] - w.susp) / dt : 0 // + compressing
    last[i] = w.susp
    work += Math.abs(sv)
    if (w.contact) hit = Math.max(hit, sv)
  }
  primed = true
  const load = Math.min(1, Math.abs(roverInput.throttle) * (0.5 + Math.min(1, v / 4)))
  const k = 0.06 // smoothing (s)

  // Motor: pitch with wheel speed, louder under load.
  const f = 55 + v * 16
  g.motor.a.frequency.setTargetAtTime(f, t, k)
  g.motor.b.frequency.setTargetAtTime(f * 2.004, t, k)
  g.motor.gear.frequency.setTargetAtTime(f * 3.5, t, k)
  g.motor.filter.frequency.setTargetAtTime(300 + v * 60 + load * 220, t, k)
  g.motor.gain.gain.setTargetAtTime(Math.min(0.09, 0.006 + v * 0.007 + load * 0.04), t, 0.12)
  g.turbo.o.frequency.setTargetAtTime(560 + v * 25, t, k)
  g.turbo.gain.gain.setTargetAtTime(roverInput.turbo && roverInput.throttle > 0 ? 0.35 : 0, t, 0.3)

  // Ground rumble: speed and roughness; silent in the air.
  const rough = Math.min(1, work / 6)
  g.rumble.gain.gain.setTargetAtTime(on ? Math.min(0.3, v * 0.035 + rough * 0.15) : 0, t, 0.15)
  g.rumble.filter.frequency.setTargetAtTime(90 + v * 14 + rough * 80, t, 0.15)

  // Brakes: braking (or throttle against the motion) at speed.
  const braking = (roverInput.brake || roverInput.throttle * Math.sign(wheelContacts[0].speed) < 0) && v > 0.6 && on > 0
  g.brake.sq.gain.setTargetAtTime(braking ? Math.min(0.05, v * 0.008) : 0, t, braking ? 0.05 : 0.12)
  g.brake.scrape.gain.setTargetAtTime(braking ? Math.min(0.12, v * 0.02) : 0, t, 0.06)

  // Landing a jump, or a big hit to a spring.
  if (on === 0) air += dt
  if (on > 0 && lastOn === 0 && air > 0.25) {
    thump(Math.min(1, 0.4 + air * 0.5))
    // a real jump landed: the word for it (components/Callouts.tsx)
    if (air > 0.7) callout(air > 1.6 ? 'KA-BOOM!' : 'THUD!', air > 1.6 ? 'coral' : 'yellow', { size: Math.min(1.4, 0.9 + air * 0.2) })
  }
  else if (hit > 0.9) thump(Math.min(1, (hit - 0.9) * 0.6 + 0.25))
  else if (hit > 0.45 && Math.random() < 0.3) creak(Math.min(0.5, hit * 0.4))
  if (on > 0) air = 0
  lastOn = on

  // Loose parts: clicks and rattles, more often over rough ground and at speed.
  rattleOwed += dt * (rough * 3 + (v > 0.5 ? v * 0.08 : 0))
  while (rattleOwed >= 1) {
    rattleOwed -= 1 + Math.random() * 0.5
    burst(0.008 + rough * 0.02 * Math.random(), 1200 + Math.random() * 1400, 0.02 + Math.random() * 0.03)
  }
}
