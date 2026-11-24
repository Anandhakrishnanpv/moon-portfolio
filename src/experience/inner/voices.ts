import * as THREE from 'three'
import { hollowAudio } from './sound'

/**
 * The builders' voices, spoken live: the same lines they wrote (glyphs.ts), pronounced in a tongue made from
 * the letters — each one a pair of vowel resonances or a burst of breath — by a throat that isn't ours. A
 * small formant synthesiser (a rough pulse or breath through three resonators) renders each line once into a
 * buffer, about 15 ms of work; how it is played (slow, backwards, doubled an octave under, circling your
 * head) makes the rest. Nothing is recorded, and no voice is anyone's.
 */
export type Voice = 'whisper' | 'elder' | 'chitter' | 'choir' | 'child' | 'machine' | 'mimic'
export const VOICES: Voice[] = ['whisper', 'elder', 'chitter', 'choir', 'child', 'machine', 'mimic']
// letter → [F1, F2, F3, voiced 0–1, length s]
const V: Record<string, [number, number, number, number, number]> = {
  a: [730, 1090, 2440, 1, 0.16], e: [530, 1840, 2480, 1, 0.13], i: [290, 2290, 3010, 1, 0.14], o: [570, 840, 2410, 1, 0.17], u: [310, 870, 2240, 1, 0.17],
  b: [220, 900, 2200, 0.8, 0.05], d: [240, 1700, 2600, 0.7, 0.05], g: [250, 1400, 2100, 0.7, 0.06], k: [400, 1900, 2600, 0, 0.06], p: [350, 800, 2300, 0, 0.05], t: [450, 2600, 3600, 0, 0.05],
  s: [900, 3800, 4700, 0, 0.12], f: [700, 2400, 4200, 0, 0.1], h: [600, 1500, 2600, 0.1, 0.09], c: [500, 2200, 3300, 0, 0.08], x: [500, 2900, 4100, 0, 0.12], z: [400, 3200, 4300, 0.5, 0.1],
  m: [250, 1000, 2200, 0.9, 0.1], n: [250, 1500, 2500, 0.9, 0.09], l: [360, 1200, 2700, 0.9, 0.08], r: [420, 1200, 1600, 0.8, 0.09], w: [300, 700, 2200, 0.9, 0.08], y: [280, 2200, 2900, 0.9, 0.08], v: [300, 1300, 2300, 0.6, 0.08], j: [280, 2100, 2800, 0.6, 0.08], q: [320, 800, 2300, 0.4, 0.08],
}
const STYLE: Record<Voice, { f0: number; breath: number; shift: number; pace: number; growl: number; glide: number }> = {
  whisper: { f0: 0, breath: 1, shift: 1.05, pace: 1.25, growl: 0, glide: 0 },
  elder: { f0: 52, breath: 0.12, shift: 0.68, pace: 1.9, growl: 0.5, glide: -0.25 },
  chitter: { f0: 190, breath: 0.35, shift: 1.6, pace: 0.5, growl: 0.8, glide: 0.5 },
  choir: { f0: 98, breath: 0.2, shift: 0.9, pace: 2.6, growl: 0.05, glide: 0.06 },
  child: { f0: 250, breath: 0.3, shift: 1.35, pace: 1.15, growl: 0, glide: 0.12 },
  machine: { f0: 82, breath: 0.02, shift: 0.95, pace: 1.1, growl: 0, glide: 0 },
  mimic: { f0: 118, breath: 0.22, shift: 1, pace: 1.0, growl: 0.12, glide: -0.1 },
}
const SR = 22050
const cache = new Map<string, AudioBuffer>()
function render(ctx: AudioContext, text: string, voice: Voice) {
  const key = voice + text
  const hit = cache.get(key)
  if (hit) return hit
  const st = STYLE[voice]
  const seq = text.toLowerCase().slice(0, 44).split('')
  let dur = 0.2
  for (const c of seq) dur += (c === ' ' ? 0.13 : (V[c]?.[4] ?? 0.05)) * st.pace
  const n = Math.min(SR * 9, Math.ceil(dur * SR))
  const buf = ctx.createBuffer(1, n, SR)
  const out = buf.getChannelData(0)
  const y = [0, 0, 0, 0, 0, 0]
  let at = 0,
    phase = 0,
    gain = 0
  const F = [500, 1500, 2500]
  for (const [w, c] of seq.entries()) {
    const p = V[c]
    const len = Math.floor((c === ' ' ? 0.13 : (p?.[4] ?? 0.05)) * st.pace * SR)
    const jump = 0.9 + Math.random() * 0.2
    for (let i = 0; i < len && at < n; i++, at++) {
      const u = at / n
      // (the pitch wanders, and stumbles: something learning to speak)
      const f0 = st.f0 * jump * (1 + st.glide * u + 0.03 * Math.sin(at * 0.0016 + w) + 0.02 * Math.sin(at * 0.011))
      phase += f0 / SR
      if (phase > 1) phase -= 1 + (Math.random() - 0.5) * 0.06 * st.growl
      const saw = st.f0 ? (phase < 0.06 ? 1 : -phase * 0.35) : 0
      const sub = st.growl ? 1 - st.growl * 0.5 * (1 + Math.sin(at * 0.0093)) * 0.8 : 1
      const noise = Math.random() * 2 - 1
      const voiced = p ? p[3] : 0
      let x = (saw * voiced * sub + noise * (st.breath * 0.35 * (p ? 1 : 0) + (1 - voiced) * 0.35 * (p ? 1 : 0))) * 0.5
      gain += ((p ? 1 : 0) - gain) * 0.004
      x *= gain
      if (p) for (let k = 0; k < 3; k++) F[k] += (p[k] * st.shift - F[k]) * 0.0022
      let s = 0
      for (let k = 0; k < 3; k++) {
        const f = Math.min(F[k], SR * 0.42)
        const r = 1 - (k + 1) * 0.009
        const cs = 2 * r * Math.cos((6.28318 * f) / SR)
        const v = x * (1 - r) * 9 + cs * y[k * 2] - r * r * y[k * 2 + 1]
        y[k * 2 + 1] = y[k * 2]
        y[k * 2] = v
        s += v * (k === 0 ? 1 : k === 1 ? 0.7 : 0.45)
      }
      out[at] = s
    }
  }
  let m = 1e-4
  for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(out[i]))
  for (let i = 0; i < n; i++) out[i] *= (0.8 / m) * Math.min(1, i / 400, (n - i) / 1200)
  cache.set(key, buf)
  if (cache.size > 40) cache.delete(cache.keys().next().value!)
  return buf
}
let busyUntil = 0
export const voiceLog: { voice: Voice; text: string; at: number }[] = []
export const speaking = () => {
  const A = hollowAudio()
  return !!A && A.ctx.currentTime < busyUntil
}
/**
 * Says `text`. `pan` −1…1 where it starts; `near` 0 (far off, all echo) … 1 (at your ear); it drifts across as
 * it speaks. Returns how long it takes (s), 0 when sound hasn't started or one is already speaking.
 */
export function speak(text: string, voice: Voice, o: { pan?: number; near?: number; level?: number; backwards?: boolean; over?: boolean } = {}) {
  const A = hollowAudio()
  if (!A) return 0
  const { ctx } = A
  const t = ctx.currentTime
  if (!o.over && t < busyUntil) return 0
  const near = o.near ?? 0.5
  let buf = render(ctx, text, voice)
  if (o.backwards) {
    const r = ctx.createBuffer(1, buf.length, SR)
    r.getChannelData(0).set(Float32Array.from(buf.getChannelData(0)).reverse())
    buf = r
  }
  const rate = 0.92 + Math.random() * 0.14
  const dur = buf.duration / rate
  const g = ctx.createGain()
  g.gain.value = (o.level ?? 0.5) * (0.35 + 0.65 * near)
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 900 + 5200 * near
  const pan = ctx.createStereoPanner()
  const p0 = THREE.MathUtils.clamp(o.pan ?? 0, -1, 1)
  pan.pan.setValueAtTime(p0, t)
  pan.pan.linearRampToValueAtTime(near > 0.7 ? -p0 : p0 * 0.3, t + dur)
  g.connect(lp).connect(pan).connect(A.master)
  const wet = ctx.createGain()
  wet.gain.value = 1.4 - near
  pan.connect(wet).connect(A.verbIn)
  const layers: [number, number, number][] =
    voice === 'elder' ? [[1, 1, 0], [0.5, 0.8, 0.02], [0.748, 0.35, 0.07]] : voice === 'choir' ? [[1, 0.6, 0], [1.189, 0.45, 0.03], [1.498, 0.4, 0.05], [0.5, 0.6, 0.01]] : voice === 'whisper' ? [[1, 1, 0], [1.04, 0.6, 0.11]] : voice === 'mimic' ? [[1, 1, 0], [0.985, 0.5, 0.03]] : [[1, 1, 0]]
  let sink: AudioNode = g
  if (voice === 'machine' || voice === 'chitter') {
    // (ring-modulated: a throat of metal)
    const rm = ctx.createGain()
    rm.gain.value = 0.25
    const o2 = ctx.createOscillator()
    o2.frequency.value = voice === 'machine' ? 61 : 310
    const og = ctx.createGain()
    og.gain.value = 0.9
    o2.connect(og).connect(rm.gain)
    o2.start(t)
    o2.stop(t + dur + 1)
    rm.connect(g)
    sink = rm
  }
  for (const [r, lv, dl] of layers) {
    const s = ctx.createBufferSource()
    s.buffer = buf
    s.playbackRate.value = rate * r
    const lg = ctx.createGain()
    lg.gain.value = lv / layers.length + 0.25 * lv
    s.connect(lg).connect(sink)
    s.start(t + dl)
  }
  busyUntil = t + dur + 1.2
  voiceLog.push({ voice, text, at: t })
  if (voiceLog.length > 60) voiceLog.shift()
  return dur
}
