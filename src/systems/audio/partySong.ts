import { audioCtx, audioOut, noiseBuffer } from './engine'
import { soundLevel, useMusic } from './music'

/**
 * The alien party's song (experience/collect/AlienParty.tsx): an original tune in the style of Chinese festival
 * music, written for this game and synthesised here (no recordings). D major pentatonic (D E F♯ A B) at 120 BPM:
 * a plucked zither (a bright pluck that bends down into the note, tremolo on the long ones) plays the first
 * tune, a bamboo flute (breathy, with vibrato) the second, over a bass, a small drum, woodblock on the off-beats,
 * a cymbal every two bars; a gong opens and closes it, and the finale has firecrackers. 34 s; `PARTY_SONG` is its
 * length, so the dance can keep time with it.
 */
export const BEAT = 0.5 // s (120 BPM)
const INTRO = 2 // beats: the gong and a drum roll
// [midi note, beats]; 0 = rest
const D4 = 62,
  E4 = 64,
  Fs4 = 66,
  A4 = 69,
  B4 = 71,
  D5 = 74,
  E5 = 76,
  Fs5 = 78,
  A5 = 81
const TUNE_A: [number, number][] = [
  [A4, 1], [B4, 0.5], [A4, 0.5], [Fs4, 1], [E4, 1],
  [D4, 1], [E4, 0.5], [Fs4, 0.5], [A4, 2],
  [B4, 1], [D5, 0.5], [B4, 0.5], [A4, 1], [Fs4, 1],
  [E4, 1.5], [Fs4, 0.5], [E4, 2],
  [A4, 1], [B4, 0.5], [A4, 0.5], [D5, 1], [B4, 1],
  [A4, 1], [Fs4, 0.5], [E4, 0.5], [D4, 2],
  [E4, 0.5], [Fs4, 0.5], [A4, 0.5], [B4, 0.5], [D5, 1], [E5, 1],
  [D5, 3], [0, 1],
]
const TUNE_B: [number, number][] = [
  [Fs5, 1], [E5, 1], [D5, 1], [B4, 1],
  [A4, 1], [B4, 0.5], [D5, 0.5], [E5, 2],
  [Fs5, 0.5], [A5, 0.5], [Fs5, 0.5], [E5, 0.5], [D5, 1], [B4, 1],
  [A4, 2], [B4, 1], [D5, 1],
  [E5, 1], [D5, 0.5], [B4, 0.5], [A4, 1], [Fs4, 1],
  [E4, 1], [Fs4, 1], [A4, 1], [D5, 1],
]
const FINALE: [number, number][] = [
  [A4, 0.5], [D5, 0.5], [Fs5, 0.5], [A5, 0.5], [Fs5, 0.5], [D5, 0.5], [E5, 0.5], [Fs5, 0.5],
]
const beats = (t: [number, number][]) => t.reduce((s, n) => s + n[1], 0)
const A_AT = INTRO
const B_AT = A_AT + beats(TUNE_A) // 34
const F_AT = B_AT + beats(TUNE_B) // 58
const END_AT = F_AT + beats(FINALE) // 62: the last chord rings 4 beats more
export const PARTY_SONG = (END_AT + 6) * BEAT // s
/** Where the song's sections fall (s), for the dance. */
export const SONG = { a: A_AT * BEAT, b: B_AT * BEAT, finale: F_AT * BEAT, end: END_AT * BEAT }

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

let playing: { out: GainNode; unsub: () => void } | null = null

export function stopPartySong() {
  if (!playing) return
  const c = audioCtx()
  const p = playing
  playing = null
  p.unsub()
  if (c) {
    p.out.gain.cancelScheduledValues(c.currentTime)
    p.out.gain.setTargetAtTime(0, c.currentTime, 0.15)
    setTimeout(() => p.out.disconnect(), 900)
  }
}

export function playPartySong() {
  stopPartySong()
  const c = audioCtx()
  if (!c) return
  if (c.state === 'suspended') void c.resume()
  const out = c.createGain()
  const level = () => 0.3 * soundLevel()
  out.gain.value = level()
  // a little room
  const verb = c.createDelay(0.6)
  const fb = c.createGain()
  verb.delayTime.value = 0.19
  fb.gain.value = 0.22
  const wet = c.createGain()
  wet.gain.value = 0.25
  out.connect(audioOut())
  out.connect(verb)
  verb.connect(fb).connect(verb)
  verb.connect(wet).connect(audioOut())
  const unsub = useMusic.subscribe(() => out.gain.setTargetAtTime(level(), c.currentTime, 0.05))
  playing = { out, unsub }

  const t0 = c.currentTime + 0.08
  const at = (b: number) => t0 + b * BEAT
  const noise = noiseBuffer(c, 2)

  // ── instruments ──
  const pluck = (m: number, t: number, dur: number, g = 0.22) => {
    for (const [mul, type, gain] of [
      [1, 'triangle', 1],
      [2, 'sine', 0.35],
      [3, 'sine', 0.12],
    ] as const) {
      const o = c.createOscillator()
      const e = c.createGain()
      o.type = type
      const f = hz(m) * mul
      o.frequency.setValueAtTime(f * 1.03, t) // (the bend down into the note)
      o.frequency.exponentialRampToValueAtTime(f, t + 0.06)
      e.gain.setValueAtTime(0, t)
      e.gain.linearRampToValueAtTime(g * gain, t + 0.005)
      e.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(1.4, 0.35 + dur))
      o.connect(e).connect(out)
      o.start(t)
      o.stop(t + 1.5)
    }
  }
  const zither = (tune: [number, number][], from: number) => {
    let b = from
    for (const [m, d] of tune) {
      if (m) {
        if (d >= 2) {
          // tremolo: the long notes are rapid plucks
          for (let k = 0; k < d * 6; k++) pluck(m, at(b) + (k * BEAT) / 6, 0.1, k ? 0.11 : 0.22)
        } else pluck(m, at(b), d * BEAT)
      }
      b += d
    }
  }
  const flute = (m: number, t: number, dur: number) => {
    const o = c.createOscillator()
    const vib = c.createOscillator()
    const vg = c.createGain()
    const e = c.createGain()
    o.type = 'sine'
    o.frequency.value = hz(m)
    vib.frequency.value = 5.6
    vg.gain.setValueAtTime(0, t)
    vg.gain.linearRampToValueAtTime(hz(m) * 0.012, t + Math.min(0.3, dur))
    vib.connect(vg).connect(o.frequency)
    e.gain.setValueAtTime(0, t)
    e.gain.linearRampToValueAtTime(0.16, t + 0.04)
    e.gain.setValueAtTime(0.14, t + dur * 0.8)
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12)
    o.connect(e).connect(out)
    // breath
    const n = c.createBufferSource()
    n.buffer = noise
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = hz(m) * 2
    bp.Q.value = 6
    const ng = c.createGain()
    ng.gain.setValueAtTime(0.05, t)
    ng.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.1)
    n.connect(bp).connect(ng).connect(out)
    for (const s of [o, vib, n]) {
      s.start(t)
      s.stop(t + dur + 0.2)
    }
  }
  const bass = (m: number, t: number) => {
    const o = c.createOscillator()
    const e = c.createGain()
    o.type = 'sine'
    o.frequency.value = hz(m - 24)
    e.gain.setValueAtTime(0.3, t)
    e.gain.exponentialRampToValueAtTime(0.0001, t + BEAT * 1.6)
    o.connect(e).connect(out)
    o.start(t)
    o.stop(t + BEAT * 1.7)
  }
  const drum = (t: number, g = 0.5) => {
    const o = c.createOscillator()
    const e = c.createGain()
    o.frequency.setValueAtTime(170, t)
    o.frequency.exponentialRampToValueAtTime(55, t + 0.18)
    e.gain.setValueAtTime(g, t)
    e.gain.exponentialRampToValueAtTime(0.0001, t + 0.3)
    o.connect(e).connect(out)
    o.start(t)
    o.stop(t + 0.32)
  }
  const block = (t: number) => {
    const o = c.createOscillator()
    const e = c.createGain()
    o.frequency.value = 1180
    e.gain.setValueAtTime(0.18, t)
    e.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
    o.connect(e).connect(out)
    o.start(t)
    o.stop(t + 0.08)
  }
  const hiss = (t: number, dur: number, g: number, freq: number) => {
    const n = c.createBufferSource()
    n.buffer = noise
    n.loop = true
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = freq
    const e = c.createGain()
    e.gain.setValueAtTime(g, t)
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    n.connect(hp).connect(e).connect(out)
    n.start(t, Math.random())
    n.stop(t + dur + 0.05)
  }
  const gong = (t: number) => {
    for (const [f, g, d] of [
      [92, 0.35, 4.5],
      [139, 0.2, 3.5],
      [213, 0.14, 2.6],
      [297, 0.08, 1.8],
    ]) {
      const o = c.createOscillator()
      const e = c.createGain()
      o.frequency.setValueAtTime(f * 0.98, t)
      o.frequency.linearRampToValueAtTime(f, t + 0.4)
      e.gain.setValueAtTime(0, t)
      e.gain.linearRampToValueAtTime(g, t + 0.03)
      e.gain.exponentialRampToValueAtTime(0.0001, t + d)
      o.connect(e).connect(out)
      o.start(t)
      o.stop(t + d + 0.1)
    }
    hiss(t, 1.2, 0.08, 3000)
  }

  // ── the arrangement ──
  gong(at(0))
  for (let k = 0; k < 8; k++) drum(at(1 + k / 8), 0.15 + k * 0.04) // roll
  const roots = [D4, D4, A4 - 12, D4, B4 - 12, B4 - 12, A4 - 12, D4] // (a bar each, repeating)
  for (let b = A_AT; b < END_AT; b++) {
    const bar = Math.floor((b - A_AT) / 4)
    if (b % 2 === 0) bass(roots[bar % roots.length] + ((b % 4) === 2 ? 7 : 0), at(b))
    drum(at(b), b % 4 === 0 ? 0.5 : 0.28)
    block(at(b + 0.5))
    if ((b - A_AT) % 8 === 0) hiss(at(b), 1.1, 0.07, 6000) // cymbal
  }
  zither(TUNE_A, A_AT)
  // the flute takes the second tune, the zither answers under it an octave down on the long notes
  {
    let b = B_AT
    for (const [m, d] of TUNE_B) {
      if (m) flute(m, at(b), d * BEAT * 0.95)
      if (m && d >= 1) pluck(m - 12, at(b), d * BEAT, 0.1)
      b += d
    }
  }
  zither(FINALE, F_AT)
  for (let k = 0; k < 16; k++) drum(at(F_AT + k / 4), 0.2 + k * 0.02) // run-up
  // the last chord, the gong, firecrackers
  for (const m of [D4, A4, D5, Fs5]) for (let k = 0; k < 24; k++) pluck(m, at(END_AT) + k * (BEAT / 6), 0.1, (k ? 0.07 : 0.16) * (1 - k / 30))
  bass(D4, at(END_AT))
  gong(at(END_AT))
  for (let k = 0; k < 40; k++) {
    const t = at(F_AT) + Math.random() * (END_AT - F_AT + 4) * BEAT
    hiss(t, 0.05 + Math.random() * 0.05, 0.25 + Math.random() * 0.2, 1500) // crack
  }
}
