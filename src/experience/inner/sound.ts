import * as THREE from 'three'
import { onWorldAudio, type WorldAudio } from '../../systems/audio/worldAudio'
import { cinema } from '../world/cinema'
import { CENTRE } from '../world/planet'
import { DISTRICTS, dirToChart, RINGS, type DistrictId } from './plan'

/**
 * The Hollow Moon's sound (docs/HOLLOW-MOON.md; the horror director plays its one-shots: inner/Director.tsx).
 * Beds, mixed by where you are (each district's character), all synthesized:
 *  - the Void: a wind that isn't wind, moving in the open dark; a vibration under everything (the ship).
 *  - machinery (Command, Hangar, Industrial, Military): low drones, a slow mechanical pulse.
 *  - life (Biological, Residential): wet, bubbling, close.
 *  - the Deep (past the Rift): a detuned cluster beating slowly, and tones that don't resolve.
 * One-shots: steps far off, metal groaning, a door somewhere, a signal, a drip — placed left/right.
 */
type Bed = { gain: GainNode; tick?: (t: number) => void }
type State = { beds: Record<string, Bed>; A: WorldAudio } | null
let S: State = null
/** How much each bed wants to be heard (0…1), set from the player's position each frame. */
const want: Record<string, number> = { draught: 0, swarm: 0, void: 0, machine: 0, life: 0, deep: 0, signal: 0 }

function build(A: WorldAudio) {
  const { ctx } = A
  const out = ctx.createGain()
  out.gain.value = 0.9
  out.connect(A.master)
  out.connect(A.verbIn)
  const src = (buf: AudioBuffer) => {
    const s = ctx.createBufferSource()
    s.buffer = buf
    s.loop = true
    s.start(0, Math.random() * 2)
    return s
  }
  const bed = (): GainNode => {
    const g = ctx.createGain()
    g.gain.value = 0
    g.connect(out)
    return g
  }
  const osc = (type: OscillatorType, f: number, gain: number, to: AudioNode) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = gain
    o.connect(g).connect(to)
    o.start()
    return o
  }
  const beds: Record<string, Bed> = {}
  // The Void: band-passed brown noise, its band wandering; a 31 Hz vibration.
  {
    const g = bed()
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 0.8
    src(A.brown).connect(bp).connect(g)
    osc('sine', 31, 0.35, g)
    osc('sine', 46.5, 0.08, g)
    beds.void = { gain: g, tick: (t) => bp.frequency.setTargetAtTime(180 + 120 * Math.sin(t * 0.07) + 60 * Math.sin(t * 0.23), t, 0.6) }
  }
  // Machinery: drones a fifth apart, a slow pulse.
  {
    const g = bed()
    const pulse = ctx.createGain()
    pulse.gain.value = 0.5
    pulse.connect(g)
    osc('sawtooth', 55, 0.05, pulse)
    osc('sawtooth', 82.4, 0.03, pulse)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 420
    src(A.noise).connect(lp).connect(g)
    beds.machine = { gain: g, tick: (t) => pulse.gain.setTargetAtTime(0.35 + 0.3 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.3), 4), t, 0.08) }
  }
  // Life: bubbling — noise through a resonant low-pass that jumps about.
  {
    const g = bed()
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 9
    src(A.noise).connect(lp).connect(g)
    beds.life = { gain: g, tick: (t) => lp.frequency.setTargetAtTime(300 + 500 * Math.abs(Math.sin(t * 5.3) * Math.sin(t * 2.1)), t, 0.03) }
  }
  // The Deep: a detuned cluster.
  {
    const g = bed()
    const os = [41.2, 43.65, 61.7, 65.4].map((f) => osc('triangle', f, 0.12, g))
    beds.deep = { gain: g, tick: (t) => os.forEach((o, i) => o.detune.setTargetAtTime(Math.sin(t * (0.05 + i * 0.03)) * 40, t, 0.5)) }
  }
  // The nest: a draught drawn through the tunnels, whistling where they are tight, booming where they open out.
  {
    const g = bed()
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 5
    const bp2 = ctx.createBiquadFilter()
    bp2.type = 'bandpass'
    bp2.Q.value = 11
    const g2 = ctx.createGain()
    g2.gain.value = 0.5
    src(A.noise).connect(bp).connect(g)
    src(A.noise).connect(bp2).connect(g2).connect(g)
    beds.draught = {
      gain: g,
      tick: (t) => {
        const f = nestAir.tight
        const breath = 0.5 + 0.5 * Math.sin(t * 0.31) * Math.sin(t * 0.13 + 1)
        bp.frequency.setTargetAtTime(110 + 330 * f + 40 * Math.sin(t * 0.4), t, 0.5)
        bp2.frequency.setTargetAtTime(260 + 760 * f + 70 * Math.sin(t * 0.9), t, 0.5)
        g2.gain.setTargetAtTime(0.15 + 0.6 * f * breath, t, 0.4)
      },
    }
  }
  // Something living in the walls: a fine, dry, uneven ticking, thousands of feet, never near.
  {
    const g = bed()
    const hp = ctx.createBiquadFilter()
    hp.type = 'bandpass'
    hp.frequency.value = 3400
    hp.Q.value = 1.6
    const am = ctx.createGain()
    am.gain.value = 0
    src(A.noise).connect(hp).connect(am).connect(g)
    beds.swarm = { gain: g, tick: (t) => am.gain.setTargetAtTime(Math.random() < 0.55 ? Math.random() * 0.5 * (0.4 + 0.6 * Math.abs(Math.sin(t * 0.37))) : 0, t, 0.006) }
  }
  S = { beds, A }
}

/** What the air does where you are: 0 a great cavern, 1 a tight tunnel; and how near their young. */
export const nestAir = { tight: 0.5, brood: 0 }
/** The audio graph, once the hollow's sound is built. */
export const hollowAudio = () => S?.A ?? null

/** One-shots for the horror director. `pan` −1…1. */
export function hollowSound(kind: 'steps' | 'groan' | 'door' | 'signal' | 'drip' | 'breath' | 'skitter' | 'dig' | 'fall' | 'chirr', pan = 0, level = 1) {
  if (!S) return
  const { ctx, noise } = S.A
  const t = ctx.currentTime
  const p = ctx.createStereoPanner()
  p.pan.value = THREE.MathUtils.clamp(pan, -1, 1)
  const g = ctx.createGain()
  g.gain.value = 0
  g.connect(p).connect(S.A.master)
  p.connect(S.A.verbIn)
  const env = (a: number, peak: number, d: number, at = t) => {
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(peak * level, at + a)
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + d)
  }
  const noiseThrough = (type: BiquadFilterType, f: number, q: number) => {
    const s = ctx.createBufferSource()
    s.buffer = noise
    const bf = ctx.createBiquadFilter()
    bf.type = type
    bf.frequency.value = f
    bf.Q.value = q
    s.connect(bf).connect(g)
    s.start(t)
    s.stop(t + 4)
    return bf
  }
  if (kind === 'skitter') {
    // feet, many, quick, crossing from one side to the other inside the rock
    p.pan.setValueAtTime(THREE.MathUtils.clamp(pan, -1, 1), t)
    p.pan.linearRampToValueAtTime(-THREE.MathUtils.clamp(pan, -1, 1), t + 1.6)
    noiseThrough('bandpass', 2600, 3)
    let at = t
    g.gain.setValueAtTime(0, t)
    for (let i = 0; i < 30; i++) {
      at += 0.028 + Math.random() * 0.045
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.3 * level * Math.sin((i / 30) * Math.PI) * (0.5 + Math.random() * 0.5), at + 0.004)
      g.gain.linearRampToValueAtTime(0, at + 0.022)
    }
    return
  }
  if (kind === 'dig') {
    // something digging, slowly, in the next tunnel
    noiseThrough('bandpass', 520, 1.2)
    g.gain.setValueAtTime(0, t)
    for (let i = 0; i < 4; i++) {
      const at = t + i * 0.8 + Math.random() * 0.1
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.4 * level, at + 0.18)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5)
    }
    return
  }
  if (kind === 'fall') {
    // pebbles off the roof, then a stone
    noiseThrough('lowpass', 900, 0.8)
    g.gain.setValueAtTime(0, t)
    let at = t
    for (let i = 0; i < 9; i++) {
      at += 0.05 + Math.random() * 0.13
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime((i === 7 ? 0.6 : 0.1 + Math.random() * 0.15) * level, at + 0.005)
      g.gain.exponentialRampToValueAtTime(0.0001, at + (i === 7 ? 0.5 : 0.05))
    }
    return
  }
  if (kind === 'chirr') {
    // the young: a wet trill
    const o = ctx.createOscillator()
    o.type = 'triangle'
    const l = ctx.createOscillator()
    l.frequency.value = 27 + Math.random() * 9
    const lg = ctx.createGain()
    lg.gain.value = 240
    l.connect(lg).connect(o.frequency)
    o.frequency.setValueAtTime(760 + Math.random() * 300, t)
    o.frequency.linearRampToValueAtTime(520, t + 0.9)
    o.connect(g)
    for (const x of [o, l]) {
      x.start(t)
      x.stop(t + 1.2)
    }
    env(0.08, 0.14, 0.8)
    return
  }
  if (kind === 'steps') {
    // four slow, heavy steps, far off
    const s = ctx.createBufferSource()
    s.buffer = noise
    const bf = ctx.createBiquadFilter()
    bf.type = 'lowpass'
    bf.frequency.value = 160
    s.connect(bf).connect(g)
    s.start(t)
    s.stop(t + 5)
    for (let i = 0; i < 4; i++) {
      const at = t + i * 0.95
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.5 * level, at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.35)
    }
  } else if (kind === 'groan') {
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(70, t)
    o.frequency.linearRampToValueAtTime(48, t + 3.5)
    const bf = ctx.createBiquadFilter()
    bf.type = 'bandpass'
    bf.frequency.value = 220
    bf.Q.value = 6
    o.connect(bf).connect(g)
    o.start(t)
    o.stop(t + 4)
    env(0.6, 0.35, 3)
  } else if (kind === 'door') {
    noiseThrough('bandpass', 900, 3)
    env(0.01, 0.5, 1.2)
  } else if (kind === 'signal') {
    const o = ctx.createOscillator()
    o.type = 'sine'
    for (let i = 0; i < 6; i++) o.frequency.setValueAtTime([1320, 990, 1480, 880, 1760, 1175][i], t + i * 0.12)
    o.connect(g)
    o.start(t)
    o.stop(t + 0.8)
    env(0.01, 0.12, 0.8)
  } else if (kind === 'drip') {
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(1800, t)
    o.frequency.exponentialRampToValueAtTime(600, t + 0.08)
    o.connect(g)
    o.start(t)
    o.stop(t + 0.3)
    env(0.002, 0.25, 0.25)
  } else {
    // breath: something large, close, exhaling
    noiseThrough('lowpass', 500, 1)
    env(1.2, 0.3, 1.8)
  }
}

const tmp = new THREE.Vector3()
/** The district (and so the bed mix) at a world point inside the hollow. */
export function districtAt(p: THREE.Vector3): DistrictId | null {
  tmp.copy(p).sub(CENTRE).normalize()
  const [rho, th] = dirToChart([tmp.x, tmp.y, tmp.z])
  for (const d of DISTRICTS) {
    if (rho < d.rho[0] || rho >= d.rho[1]) continue
    const [a, b] = d.theta
    const inT = a <= b ? th >= a && th < b : th >= a || th < b
    if (inT) return d.id
  }
  return rho > RINGS.rift[0] ? 'G' : null
}

onWorldAudio((A, t) => {
  if (!S) {
    if (cinema.inner <= 0 && cinema.lab < 0.3) return // (built on first entering the hollow)
    build(A)
  }
  const s = S!
  const inside = cinema.inner,
    open = cinema.innerOpen
  for (const [k, b] of Object.entries(s.beds)) {
    const v = (want[k] ?? 0) * inside
    b.gain.gain.setTargetAtTime(v, t, 1.2)
    if (v > 0.001) b.tick?.(t)
  }
  void open
})

/** Sets the beds' mix from the player's district (called each frame by the director). */
export function mixHollowBeds(d: DistrictId | null, open: number) {
  want.draught = 0.34
  want.swarm = 0.05 + 0.1 * nestAir.brood
  want.void = 0.3 * open + 0.1
  want.machine = d === 'C' || d === 'I' || d === 'F' || d === 'H' || d === 'A' ? 0.5 : d === 'J' || d === 'D' ? 0.25 : 0.06
  want.life = d === 'L' ? 0.45 : d === 'E' ? 0.2 : 0
  want.deep = d === 'G' ? 0.35 : d === 'K' ? 0.7 : 0
}
