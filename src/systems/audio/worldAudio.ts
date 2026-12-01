/**
 * The world's sound, synthesised live (Web Audio), beside the rover's own (roverAudio.ts). The game's
 * licence, as there: no air on the Moon, but this is what the suit's radio, the rover's frame and your
 * nerves give you.
 *  - Outside: a low, slow bed (a deep drone, the mothership's hum, the hiss of the suit's air), and life
 *    going on round you — radio chatter from somewhere, metal creaking as it cools, a servo turning, a far
 *    thump — each now and then, panned, set back in a long reverb. The moon is inhabited.
 *  - The cave: the bed falls away; a rumble in the rock, a thin whistle, ticks and drips in a big reverb,
 *    groans as the rock settles. Nearer the end, something else: a dissonance, whispers, a heartbeat.
 *  - The story (world/story.ts): a trailer horn as the light leaves the mothership; the ship's pass
 *    overhead (a thrum and a whoosh, pitch-shifted as it comes and goes); its jets on landing and lift-off;
 *    a scare as it looks at you in the cave; the hallucination's warped choir and the rush before white.
 * Silent when muted (M); starts once the visitor has interacted with the page.
 */
import * as THREE from 'three'
import { soundLevel, useMusic } from './music'
import { story, type Phase } from '../../experience/world/story'
import { cinema } from '../../experience/world/cinema'

const MASTER = 0.5
type G = {
  ctx: AudioContext
  master: GainNode
  verb: ConvolverNode
  verbIn: GainNode
  bed: GainNode
  cave: GainNode
  noise: AudioBuffer
  brown: AudioBuffer
  caveWhistle: BiquadFilterNode
  presence: GainNode
  cluster: OscillatorNode[]
  whisper: { gain: GainNode; f1: BiquadFilterNode; f2: BiquadFilterNode }
  trip: { gain: GainNode; oscs: OscillatorNode[]; filter: BiquadFilterNode }
  ship: {
    gain: GainNode
    pan: StereoPannerNode
    o: OscillatorNode
    o2: OscillatorNode
    whoosh: BiquadFilterNode
    whooshGain: GainNode
    jets: GainNode
    jetFilter: BiquadFilterNode
  }
}
let g: G | null = null
let failed = false

function noiseBuf(ctx: AudioContext, seconds: number, brown: boolean) {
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
/** A reverb's impulse: decaying noise, darker as it dies (a big stone space). */
function impulse(ctx: AudioContext, seconds: number) {
  const n = ctx.sampleRate * seconds
  const b = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c)
    let lp = 0
    for (let i = 0; i < n; i++) {
      const t = i / n
      lp += (Math.random() * 2 - 1 - lp) * (0.9 - 0.75 * t)
      d[i] = lp * Math.pow(1 - t, 2.6)
    }
  }
  return b
}

function build(): G | null {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  const ctx = new AC()
  const master = ctx.createGain()
  master.gain.value = MASTER * soundLevel()
  master.connect(ctx.destination)
  useMusic.subscribe(() => master.gain.setTargetAtTime(MASTER * soundLevel(), ctx.currentTime, 0.1))
  const verb = ctx.createConvolver()
  verb.buffer = impulse(ctx, 3.2)
  const verbIn = ctx.createGain()
  verbIn.gain.value = 0.5
  verbIn.connect(verb).connect(master)
  const noise = noiseBuf(ctx, 3, false)
  const brown = noiseBuf(ctx, 4, true)
  const loop = (buf: AudioBuffer) => {
    const s = ctx.createBufferSource()
    s.buffer = buf
    s.loop = true
    s.loopStart = Math.random()
    s.start(0, Math.random() * 2)
    return s
  }
  const osc = (type: OscillatorType, f: number, gain: number, to: AudioNode) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = f
    const lg = ctx.createGain()
    lg.gain.value = gain
    o.connect(lg).connect(to)
    o.start()
    return o
  }
  const filt = (type: BiquadFilterType, f: number, q = 0.7) => {
    const b = ctx.createBiquadFilter()
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    return b
  }

  // ── The outside bed ──
  const bed = ctx.createGain()
  bed.gain.value = 0
  bed.connect(master)
  const droneF = filt('lowpass', 320)
  droneF.connect(bed)
  osc('sine', 55, 0.5, droneF)
  osc('sine', 82.6, 0.28, droneF)
  osc('triangle', 110.4, 0.08, droneF)
  const hum = filt('lowpass', 130)
  hum.connect(bed)
  osc('sawtooth', 36.7, 0.25, hum)
  osc('sawtooth', 36.95, 0.25, hum) // (beating slowly against it: the mothership's engines, far off)
  const hiss = filt('bandpass', 2400, 0.6)
  const hissG = ctx.createGain()
  hissG.gain.value = 0.05
  loop(noise).connect(hiss).connect(hissG).connect(bed)

  // ── The cave ──
  const cave = ctx.createGain()
  cave.gain.value = 0
  cave.connect(master)
  cave.connect(verbIn)
  const rumbleF = filt('lowpass', 85)
  const rumbleG = ctx.createGain()
  rumbleG.gain.value = 1.4
  loop(brown).connect(rumbleF).connect(rumbleG).connect(cave)
  const caveWhistle = filt('bandpass', 420, 9)
  const whG = ctx.createGain()
  whG.gain.value = 0.25
  loop(noise).connect(caveWhistle).connect(whG).connect(cave)

  // ── Presence: what waits in the chamber ──
  const presence = ctx.createGain()
  presence.gain.value = 0
  presence.connect(master)
  presence.connect(verbIn)
  const clusterF = filt('lowpass', 900)
  clusterF.connect(presence)
  const cluster = [146.8, 155.6, 220, 233.1].map((f, i) => osc(i < 2 ? 'sine' : 'triangle', f, 0.18, clusterF))
  const wG = ctx.createGain()
  wG.gain.value = 0
  const f1 = filt('bandpass', 700, 6),
    f2 = filt('bandpass', 1250, 7)
  const wsrc = loop(noise)
  wsrc.connect(f1).connect(wG)
  wsrc.connect(f2).connect(wG)
  wG.connect(presence)

  // ── The hallucination's choir ──
  const tripF = filt('lowpass', 600, 4)
  const tripG = ctx.createGain()
  tripG.gain.value = 0
  tripF.connect(tripG).connect(master)
  tripG.connect(verbIn)
  const oscs = [110, 130.8, 164.8, 196, 246.9, 293.7].map((f) => osc('sawtooth', f, 0.08, tripF))

  // ── The ship ──
  const shipG = ctx.createGain()
  shipG.gain.value = 0
  const pan = ctx.createStereoPanner()
  shipG.connect(pan).connect(master)
  pan.connect(verbIn)
  const thrumF = filt('lowpass', 220, 3)
  thrumF.connect(shipG)
  const so = osc('sawtooth', 48, 0.5, thrumF)
  const so2 = osc('square', 96.5, 0.12, thrumF)
  const whoosh = filt('bandpass', 700, 1.2)
  const whooshGain = ctx.createGain()
  whooshGain.gain.value = 0
  loop(noise).connect(whoosh).connect(whooshGain).connect(shipG)
  const jetFilter = filt('bandpass', 900, 0.8)
  const jets = ctx.createGain()
  jets.gain.value = 0
  loop(noise).connect(jetFilter).connect(jets).connect(pan)

  return {
    ctx,
    master,
    verb,
    verbIn,
    bed,
    cave,
    noise,
    brown,
    caveWhistle,
    presence,
    cluster,
    whisper: { gain: wG, f1, f2 },
    trip: { gain: tripG, oscs, filter: tripF },
    ship: { gain: shipG, pan, o: so, o2: so2, whoosh, whooshGain, jets, jetFilter },
  }
}

// ── One-shot sounds ──
function env(gn: GainNode, at: number, a: number, peak: number, d: number) {
  gn.gain.setValueAtTime(0, at)
  gn.gain.linearRampToValueAtTime(peak, at + a)
  gn.gain.exponentialRampToValueAtTime(0.0001, at + a + d)
}
function oneShot(build: (c: AudioContext, out: AudioNode, at: number) => number, pan = 0, wet = 0.5, level = 1) {
  if (!g) return
  const c = g.ctx
  const out = c.createGain()
  out.gain.value = level
  const p = c.createStereoPanner()
  p.pan.value = pan
  out.connect(p).connect(g.master)
  const send = c.createGain()
  send.gain.value = wet
  p.connect(send).connect(g.verbIn)
  const dur = build(c, out, c.currentTime + 0.02)
  setTimeout(() => (out.disconnect(), p.disconnect(), send.disconnect()), (dur + 4) * 1000)
}
function noiseSrc(c: AudioContext, at: number, dur: number) {
  const s = c.createBufferSource()
  s.buffer = g!.noise
  s.start(at, Math.random() * 2)
  s.stop(at + dur)
  return s
}
const SOUNDS = {
  /** Radio chatter from somewhere: beeps, then a voice that isn't quite words. */
  chatter(c: AudioContext, out: AudioNode, at: number) {
    let t = at
    for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
      const o = c.createOscillator(),
        e = c.createGain()
      o.frequency.value = 1200 + Math.random() * 1400
      o.connect(e).connect(out)
      env(e, t, 0.005, 0.05, 0.05)
      o.start(t)
      o.stop(t + 0.1)
      t += 0.09
    }
    const n = noiseSrc(c, t + 0.1, 1.1)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1100
    bp.Q.value = 3
    const am = c.createGain()
    const lfo = c.createOscillator()
    lfo.frequency.value = 7 + Math.random() * 6
    const lg = c.createGain()
    lg.gain.value = 0.5
    lfo.connect(lg).connect(am.gain)
    am.gain.value = 0.5
    const e = c.createGain()
    n.connect(bp).connect(am).connect(e).connect(out)
    env(e, t + 0.1, 0.05, 0.06, 1.0)
    lfo.start(t)
    lfo.stop(t + 1.3)
    return 1.5
  },
  /** Metal creaking as it cools, and a ring. */
  creak(c: AudioContext, out: AudioNode, at: number) {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(90 + Math.random() * 60, at)
    o.frequency.linearRampToValueAtTime(140 + Math.random() * 80, at + 0.7)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 500
    bp.Q.value = 5
    const e = c.createGain()
    o.connect(bp).connect(e).connect(out)
    env(e, at, 0.15, 0.05, 0.7)
    o.start(at)
    o.stop(at + 1)
    const r = c.createOscillator(),
      re = c.createGain()
    r.frequency.value = 600 + Math.random() * 700
    r.connect(re).connect(out)
    env(re, at + 0.6, 0.002, 0.03, 1.8)
    r.start(at + 0.6)
    r.stop(at + 2.6)
    return 2.8
  },
  /** A servo turning somewhere: a gliding whir. */
  servo(c: AudioContext, out: AudioNode, at: number) {
    const o = c.createOscillator()
    o.type = 'triangle'
    o.frequency.setValueAtTime(280, at)
    o.frequency.linearRampToValueAtTime(420, at + 1.1)
    const e = c.createGain()
    o.connect(e).connect(out)
    env(e, at, 0.2, 0.025, 1.0)
    o.start(at)
    o.stop(at + 1.4)
    return 1.5
  },
  /** A thump, far off. */
  thump(c: AudioContext, out: AudioNode, at: number) {
    const o = c.createOscillator()
    o.frequency.setValueAtTime(70, at)
    o.frequency.exponentialRampToValueAtTime(38, at + 0.4)
    const e = c.createGain()
    o.connect(e).connect(out)
    env(e, at, 0.01, 0.12, 0.5)
    o.start(at)
    o.stop(at + 0.6)
    return 0.8
  },
  /** In the cave: a tick, a drip of grit, a ringing tink. */
  tick(c: AudioContext, out: AudioNode, at: number) {
    const o = c.createOscillator(),
      e = c.createGain()
    o.frequency.value = 1800 + Math.random() * 1800
    o.connect(e).connect(out)
    env(e, at, 0.001, 0.05, 0.25)
    o.start(at)
    o.stop(at + 0.3)
    const n = noiseSrc(c, at, 0.03)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 3000
    const ne = c.createGain()
    n.connect(hp).connect(ne).connect(out)
    env(ne, at, 0.001, 0.08, 0.03)
    return 0.4
  },
  /** The rock settling: a groan. */
  groan(c: AudioContext, out: AudioNode, at: number) {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(48, at)
    o.frequency.linearRampToValueAtTime(36, at + 2.2)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 160
    const e = c.createGain()
    o.connect(lp).connect(e).connect(out)
    env(e, at, 0.6, 0.18, 1.8)
    o.start(at)
    o.stop(at + 2.6)
    return 2.8
  },
  /** The trailer's horn: a low brass-like swell, the filter opening and closing. */
  braam(c: AudioContext, out: AudioNode, at: number) {
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.Q.value = 2
    lp.frequency.setValueAtTime(150, at)
    lp.frequency.linearRampToValueAtTime(1300, at + 0.9)
    lp.frequency.linearRampToValueAtTime(260, at + 5)
    const e = c.createGain()
    lp.connect(e).connect(out)
    env(e, at, 0.5, 0.22, 5)
    for (const [f, d] of [
      [43.65, -6],
      [43.65, 7],
      [65.4, 3],
      [87.3, -4],
      [130.8, 5],
    ]) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.detune.value = d
      o.connect(lp)
      o.start(at)
      o.stop(at + 6)
    }
    return 6
  },
  /** The scare: a deep hit and a high, rising screech. */
  scare(c: AudioContext, out: AudioNode, at: number) {
    const hit = c.createOscillator()
    hit.frequency.setValueAtTime(90, at)
    hit.frequency.exponentialRampToValueAtTime(30, at + 1.2)
    const he = c.createGain()
    hit.connect(he).connect(out)
    env(he, at, 0.005, 0.5, 1.4)
    hit.start(at)
    hit.stop(at + 1.6)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 8
    bp.frequency.setValueAtTime(1400, at)
    bp.frequency.linearRampToValueAtTime(2600, at + 1.6)
    const se = c.createGain()
    bp.connect(se).connect(out)
    env(se, at, 1.2, 0.06, 1.2)
    for (const d of [-25, 0, 18]) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = 1400
      o.detune.value = d
      o.frequency.linearRampToValueAtTime(1900, at + 1.8)
      o.connect(bp)
      o.start(at)
      o.stop(at + 2.6)
    }
    return 2.8
  },
  /** A heartbeat: lub-dub. */
  heart(c: AudioContext, out: AudioNode, at: number) {
    for (const [d, k] of [
      [0, 1],
      [0.22, 0.7],
    ]) {
      const o = c.createOscillator()
      o.frequency.setValueAtTime(62, at + d)
      o.frequency.exponentialRampToValueAtTime(40, at + d + 0.15)
      const e = c.createGain()
      o.connect(e).connect(out)
      env(e, at + d, 0.008, 0.35 * k, 0.18)
      o.start(at + d)
      o.stop(at + d + 0.3)
    }
    return 0.6
  },
  /** The rush into white: noise swelling, cut. */
  rush(c: AudioContext, out: AudioNode, at: number) {
    const n = noiseSrc(c, at, 1.6)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 0.7
    bp.frequency.setValueAtTime(300, at)
    bp.frequency.exponentialRampToValueAtTime(5000, at + 1.4)
    const e = c.createGain()
    n.connect(bp).connect(e).connect(out)
    e.gain.setValueAtTime(0.0001, at)
    e.gain.exponentialRampToValueAtTime(0.25, at + 1.4)
    e.gain.linearRampToValueAtTime(0, at + 1.45)
    return 1.6
  },
  /** Waking: a high, thin shimmer, fading. */
  wake(c: AudioContext, out: AudioNode, at: number) {
    for (const f of [1318.5, 1975.5, 2637]) {
      const o = c.createOscillator(),
        e = c.createGain()
      o.frequency.value = f
      o.connect(e).connect(out)
      env(e, at, 0.8, 0.02, 5)
      o.start(at)
      o.stop(at + 6)
    }
    return 6.5
  },
}

/** The moon's hidden events (world/MoonEvents.tsx). */
const EVENT_SOUNDS = {
  /** A whisper on the radio: breath shaped into vowels that are not words, under static. */
  whisper(c: AudioContext, out: AudioNode, at: number) {
    const n = noiseSrc(c, at, 2.8)
    const e = c.createGain()
    for (const [f, q] of [
      [600, 9],
      [1150, 10],
      [2400, 8],
    ]) {
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.Q.value = q
      bp.frequency.setValueAtTime(f, at)
      for (let k = 1; k < 8; k++) bp.frequency.linearRampToValueAtTime(f * (0.75 + Math.random() * 0.5), at + k * 0.33)
      n.connect(bp).connect(e)
    }
    const am = c.createGain()
    am.gain.setValueAtTime(0, at)
    for (let k = 0; k < 9; k++) am.gain.linearRampToValueAtTime(Math.random() < 0.35 ? 0 : 0.35 + Math.random() * 0.65, at + 0.1 + k * 0.3)
    am.gain.linearRampToValueAtTime(0, at + 2.8)
    e.connect(am).connect(out)
    e.gain.value = 0.5
    const st2 = noiseSrc(c, at, 2.8)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 3500
    const se = c.createGain()
    st2.connect(hp).connect(se).connect(out)
    env(se, at, 0.1, 0.03, 2.6)
    return 3
  },
  /** The ground shivering: a deep rumble swelling and gone. */
  tremor(c: AudioContext, out: AudioNode, at: number) {
    const s = c.createBufferSource()
    s.buffer = g!.brown
    s.start(at, Math.random())
    s.stop(at + 3.4)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 70
    const e = c.createGain()
    s.connect(lp).connect(e).connect(out)
    e.gain.setValueAtTime(0.0001, at)
    e.gain.exponentialRampToValueAtTime(1.6, at + 1.2)
    e.gain.exponentialRampToValueAtTime(0.0001, at + 3.3)
    return 3.6
  },
  /** Lights over the horizon: two high tones beating slowly against each other. */
  lights(c: AudioContext, out: AudioNode, at: number) {
    for (const f of [1760, 1763.5, 2637]) {
      const o = c.createOscillator(),
        e = c.createGain()
      o.frequency.value = f
      o.connect(e).connect(out)
      env(e, at, 2.5, f > 2000 ? 0.006 : 0.014, 9)
      o.start(at)
      o.stop(at + 12)
    }
    return 12
  },
  /** A saucer crossing the sky: a hiss sweeping past. */
  streak(c: AudioContext, out: AudioNode, at: number) {
    const n = noiseSrc(c, at, 3.4)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 2
    bp.frequency.setValueAtTime(400, at)
    bp.frequency.exponentialRampToValueAtTime(2200, at + 1.6)
    bp.frequency.exponentialRampToValueAtTime(300, at + 3.2)
    const e = c.createGain()
    n.connect(bp).connect(e).connect(out)
    env(e, at, 1.5, 0.12, 1.8)
    return 3.6
  },
  /** Something is near: a low, uneasy chord swelling up and away. */
  presence(c: AudioContext, out: AudioNode, at: number) {
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 500
    const e = c.createGain()
    lp.connect(e).connect(out)
    env(e, at, 2.5, 0.08, 4)
    for (const f of [73.4, 77.8, 110, 116.5]) {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.value = f
      o.connect(lp)
      o.start(at)
      o.stop(at + 7)
    }
    return 7
  },
  /** It's gone: a breath sucked backward, a high ring. */
  vanish(c: AudioContext, out: AudioNode, at: number) {
    const n = noiseSrc(c, at, 1.3)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(5000, at)
    bp.frequency.exponentialRampToValueAtTime(400, at + 1.2)
    const e = c.createGain()
    n.connect(bp).connect(e).connect(out)
    e.gain.setValueAtTime(0.0001, at)
    e.gain.exponentialRampToValueAtTime(0.2, at + 1.15)
    e.gain.linearRampToValueAtTime(0, at + 1.2)
    const o = c.createOscillator(),
      oe = c.createGain()
    o.frequency.value = 2093
    o.connect(oe).connect(out)
    env(oe, at + 1.2, 0.01, 0.04, 3)
    o.start(at + 1.2)
    o.stop(at + 4.5)
    return 4.6
  },
}
/** Plays one of the moon's hidden events' sounds (panned a little, set back in the reverb). */
export function worldEvent(kind: keyof typeof EVENT_SOUNDS) {
  oneShot(EVENT_SOUNDS[kind], Math.random() * 1.2 - 0.6, 1.1, kind === 'tremor' ? 0.9 : 0.8)
}

const st = { next: 3, caveNext: 2, groanNext: 9, heartNext: 0, phase: 'quiet' as Phase, flashSent: false }
const tmp = { v: new THREE.Vector3(), r: new THREE.Vector3() }

/** Per frame: follows the world, the cave and the story. `camera` for panning and the ship's distance. */
// ── The base's machines (stations/Sites.tsx): each site's own sound, heard within ~35 m, panned ──
export type SiteSoundKind = 'hum' | 'life' | 'servo' | 'drill' | 'grind' | 'pump'
type SiteSrc = { kind: SiteSoundKind; at: THREE.Object3D; level: () => number; gain?: GainNode; pan?: StereoPannerNode; mod?: OscillatorNode }
const siteSrc: SiteSrc[] = []
/** A machine's sound at `at` (follows it if it moves); `level` 0…1 its activity now. */
export function registerSiteSound(kind: SiteSoundKind, at: THREE.Object3D, level: () => number = () => 1) {
  if (siteSrc.some((x) => x.at === at && x.kind === kind)) return
  siteSrc.push({ kind, at, level })
}
const SITE_BASE: Record<SiteSoundKind, number> = { hum: 0.22, life: 0.26, servo: 0.1, drill: 0.32, grind: 0.3, pump: 0.14 }
function buildSiteSound(src: SiteSrc) {
  if (!g) return
  const c = g.ctx
  const gain = c.createGain()
  gain.gain.value = 0
  const pan = c.createStereoPanner()
  gain.connect(pan).connect(g.master)
  const send = c.createGain()
  send.gain.value = 0.25
  pan.connect(send).connect(g.verbIn)
  const osc = (type: OscillatorType, f: number, lvl: number, to: AudioNode) => {
    const o = c.createOscillator()
    o.type = type
    o.frequency.value = f
    const l = c.createGain()
    l.gain.value = lvl
    o.connect(l).connect(to)
    o.start()
    return o
  }
  const noise = (buf: AudioBuffer, type: BiquadFilterType, f: number, q: number, lvl: number, to: AudioNode) => {
    const n = c.createBufferSource()
    n.buffer = buf
    n.loop = true
    n.start(0, Math.random() * 2)
    const bq = c.createBiquadFilter()
    bq.type = type
    bq.frequency.value = f
    bq.Q.value = q
    const l = c.createGain()
    l.gain.value = lvl
    n.connect(bq).connect(l).connect(to)
    return l
  }
  /** An amplitude-modulated bus: `rate` Hz, `depth` 0…1. */
  const am = (rate: number, depth: number) => {
    const bus = c.createGain()
    bus.gain.value = 1 - depth / 2
    const lfo = c.createOscillator()
    lfo.frequency.value = rate
    const d = c.createGain()
    d.gain.value = depth / 2
    lfo.connect(d).connect(bus.gain)
    lfo.start()
    bus.connect(gain)
    return bus
  }
  switch (src.kind) {
    case 'hum': // a transformer's deep hum, a little buzz in it
      osc('sine', 50, 0.6, gain)
      osc('sine', 100, 0.3, gain)
      noise(g.noise, 'bandpass', 120, 4, 0.25, gain)
      break
    case 'life': // fans (filtered air noise) and a pump's slow pulse
      noise(g.noise, 'lowpass', 480, 0.7, 0.35, gain)
      osc('sine', 55, 0.5, am(0.7, 0.9))
      break
    case 'servo': {
      // a motor's whir, its pitch wandering as it works
      const f = c.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 1100
      f.connect(gain)
      src.mod = osc('triangle', 260, 0.5, f)
      break
    }
    case 'drill': // a grinding rumble: the motor and the bit's chatter
      osc('sawtooth', 46, 0.35, gain)
      noise(g.brown, 'lowpass', 300, 0.7, 0.9, gain)
      noise(g.noise, 'bandpass', 900, 1.2, 0.35, am(14, 0.8))
      break
    case 'grind': // the excavator's drums biting regolith
      noise(g.noise, 'bandpass', 420, 0.8, 0.6, am(7, 0.85))
      osc('sawtooth', 70, 0.2, gain)
      break
    case 'pump':
      osc('sine', 40, 0.6, am(1.1, 0.9))
      noise(g.brown, 'lowpass', 200, 0.7, 0.5, gain)
      break
  }
  src.gain = gain
  src.pan = pan
}
const sitePos = new THREE.Vector3(),
  siteDir = new THREE.Vector3(),
  siteRight = new THREE.Vector3()
function updateSiteSounds(camera: THREE.Camera, t: number) {
  if (!g) return
  siteRight.set(1, 0, 0).applyQuaternion(camera.quaternion)
  for (const s of siteSrc) {
    if (!s.gain) buildSiteSound(s)
    if (!s.gain || !s.pan) continue
    s.at.getWorldPosition(sitePos)
    const d = sitePos.distanceTo(camera.position)
    const near = Math.max(0, 1 - d / 35)
    const lvl = near * near * SITE_BASE[s.kind] * THREE.MathUtils.clamp(s.level(), 0, 1) * (1 - cinema.cave)
    s.gain.gain.setTargetAtTime(lvl, t, 0.25)
    siteDir.copy(sitePos).sub(camera.position).normalize()
    s.pan.pan.setTargetAtTime(THREE.MathUtils.clamp(siteDir.dot(siteRight), -1, 1) * 0.85, t, 0.1)
    if (s.mod) s.mod.frequency.setTargetAtTime(240 + 120 * Math.sin(t * 0.35 + s.at.id) * Math.sin(t * 0.9), t, 0.2)
  }
}

/** What another module's sound needs from the world's audio graph (experience/inner/sound.ts). */
export type WorldAudio = { ctx: AudioContext; master: GainNode; verbIn: GainNode; noise: AudioBuffer; brown: AudioBuffer }
const extra: ((A: WorldAudio, t: number, dt: number, camera: THREE.Camera) => void)[] = []
/** Runs `fn` every audio update once sound has started (after the visitor's first interaction). */
export function onWorldAudio(fn: (A: WorldAudio, t: number, dt: number, camera: THREE.Camera) => void) {
  extra.push(fn)
}

export function updateWorldAudio(dt: number, camera: THREE.Camera) {
  if (!g) {
    // Sound only after the visitor has interacted (browsers' rule).
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
    if (failed || !ua?.hasBeenActive) return
    try {
      g = build()
    } catch {
      failed = true
    }
    if (!g) return
  }
  const c = g.ctx
  if (c.state === 'suspended') void c.resume()
  if (c.state !== 'running') return
  const t = c.currentTime
  dt = Math.min(dt, 0.1)
  const cave = cinema.cave
  const S = story

  updateSiteSounds(camera, t)
  for (const fn of extra) fn({ ctx: c, master: g.master, verbIn: g.verbIn, noise: g.noise, brown: g.brown }, t, dt, camera)
  // Beds.
  // (the constant outdoor bed — drone, hum, the suit's air hiss — is off: the owner heard it as background noise)
  g.bed.gain.setTargetAtTime(0, t, 0.4)
  g.cave.gain.setTargetAtTime(0.45 * cave * (1 - S.trip * 0.5), t, 0.5)
  g.verbIn.gain.setTargetAtTime(0.35 + 0.65 * cave, t, 0.5)
  g.caveWhistle.frequency.setTargetAtTime(380 + 120 * Math.sin(t * 0.13) + 60 * Math.sin(t * 0.37), t, 0.5)

  // Life outside: something, somewhere, every few seconds.
  st.next -= dt
  if (st.next <= 0 && cave < 0.3) {
    st.next = 4 + Math.random() * 9
    const kinds = ['chatter', 'chatter', 'creak', 'servo', 'thump'] as const
    const k = kinds[Math.floor(Math.random() * kinds.length)]
    oneShot(SOUNDS[k], Math.random() * 1.6 - 0.8, 0.8, 0.55 * (1 - cave))
  }
  // The cave's own small sounds.
  if (cave > 0.3) {
    st.caveNext -= dt
    if (st.caveNext <= 0) {
      st.caveNext = 1.2 + Math.random() * 3.5
      oneShot(SOUNDS.tick, Math.random() * 1.6 - 0.8, 1.6, 0.6 * cave)
    }
    st.groanNext -= dt
    if (st.groanNext <= 0) {
      st.groanNext = 10 + Math.random() * 14
      oneShot(SOUNDS.groan, Math.random() - 0.5, 1.4, 0.8 * cave)
    }
  }

  // Presence: nearer the chamber, the dissonance and the whispers.
  const near = cave * (1 - THREE.MathUtils.smoothstep(S.creature.dist, 8, 30))
  const alive = S.phase === 'trip' || S.phase === 'wake' || S.phase === 'depart' || S.phase === 'done' ? 0 : 1
  g.presence.gain.setTargetAtTime(0.35 * near * alive + (S.phase === 'encounter' ? 0.25 : 0), t, 0.6)
  g.cluster.forEach((o, i) => o.detune.setTargetAtTime(Math.sin(t * (0.2 + i * 0.07)) * 30, t, 0.3))
  const wh = near * (0.4 + 0.6 * Math.max(0, Math.sin(t * 2.3) * Math.sin(t * 0.71)))
  g.whisper.gain.gain.setTargetAtTime(wh * 0.5, t, 0.08)
  g.whisper.f1.frequency.setTargetAtTime(600 + 300 * Math.sin(t * 3.1), t, 0.1)
  g.whisper.f2.frequency.setTargetAtTime(1100 + 500 * Math.sin(t * 2.3 + 1), t, 0.1)
  // The heartbeat: when it's near, and through the encounter and the trip.
  const beat = S.phase === 'encounter' || S.phase === 'trip' ? 1 : near > 0.5 ? 0.6 : 0
  if (beat > 0) {
    st.heartNext -= dt
    if (st.heartNext <= 0) {
      st.heartNext = S.phase === 'trip' ? 0.62 : 0.85
      oneShot(SOUNDS.heart, 0, 0.3, beat)
    }
  }

  // The hallucination's choir: chords bending down, the filter opening.
  g.trip.gain.gain.setTargetAtTime(S.trip * 0.22, t, 0.3)
  g.trip.filter.frequency.setTargetAtTime(400 + 2200 * S.trip * (0.5 + 0.5 * Math.sin(t * 0.6)), t, 0.2)
  g.trip.oscs.forEach((o, i) => o.detune.setTargetAtTime(-S.trip * (60 + i * 25) * (0.5 + 0.5 * Math.sin(t * 0.3 + i)), t, 0.4))

  // Story beats.
  if (S.phase !== st.phase) {
    if (S.phase === 'launch') oneShot(SOUNDS.braam, 0, 0.9, 0.3) // (far off, low: something happening, not a cue)
    if (S.phase === 'encounter') oneShot(SOUNDS.scare, 0, 1.2, 1)
    if (S.phase === 'wake') oneShot(SOUNDS.wake, 0, 1.2, 1)
    if (S.phase === 'depart') oneShot(SOUNDS.braam, 0, 0.9, 0.6)
    st.phase = S.phase
    st.flashSent = false
  }
  if (S.phase === 'trip' && S.t > 7 && !st.flashSent) {
    st.flashSent = true
    oneShot(SOUNDS.rush, 0, 0.6, 1)
  }

  // The ship: louder near, panned to where it is, its pitch bent by its speed toward or away from us.
  if (S.ship.on) {
    const d = S.ship.pos.distanceTo(camera.position)
    tmp.v.copy(S.ship.pos).sub(camera.position).normalize()
    tmp.r.set(1, 0, 0).applyQuaternion(camera.quaternion)
    g.ship.pan.pan.setTargetAtTime(THREE.MathUtils.clamp(tmp.v.dot(tmp.r), -1, 1) * 0.8, t, 0.1)
    const closing = -S.ship.vel.dot(tmp.v) // + toward us
    const bend = THREE.MathUtils.clamp(1 + closing / 220, 0.7, 1.4)
    const level = Math.min(1, 160 / (40 + d))
    g.ship.gain.gain.setTargetAtTime(0.5 * level, t, 0.2)
    g.ship.o.frequency.setTargetAtTime(48 * bend, t, 0.1)
    g.ship.o2.frequency.setTargetAtTime(96.5 * bend, t, 0.1)
    g.ship.whoosh.frequency.setTargetAtTime(700 * bend, t, 0.1)
    g.ship.whooshGain.gain.setTargetAtTime(Math.min(1.2, S.ship.vel.length() / 60), t, 0.2)
    g.ship.jets.gain.setTargetAtTime(S.ship.jet > 0.5 ? 0.35 * level * S.ship.jet : 0, t, 0.3)
    g.ship.jetFilter.frequency.setTargetAtTime(600 + 500 * S.ship.jet, t, 0.2)
  } else {
    g.ship.gain.gain.setTargetAtTime(0, t, 0.5)
    g.ship.jets.gain.setTargetAtTime(0, t, 0.5)
  }
}
