/**
 * The one audio engine every sound goes through (rover, world, radio, stings, the game's words, the launch whoosh).
 *
 * Before: each made its own AudioContext — five, each mixing on its own straight to the speakers, nothing limiting
 * the sum (crackle and clipping when they overlapped), and on phones extra contexts failing to start or being cut.
 * Now: one context at 48 kHz with a low-latency hint, a master bus, a soft limiter (a fast compressor at −3 dB) in
 * front of the speakers, resumed on any touch or key (browsers suspend it until then) and when the tab comes back.
 */
let ctx: AudioContext | null = null
let bus: GainNode | null = null

export function audioCtx(): AudioContext | null {
  if (ctx) return ctx
  const AC = typeof window !== 'undefined' ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext : undefined
  if (!AC) return null
  try {
    ctx = new AC({ sampleRate: 48000, latencyHint: 'interactive' })
  } catch {
    ctx = new AC() // (a device that won't run at 48 kHz: its own rate)
  }
  const c = ctx
  bus = c.createGain()
  bus.gain.value = 0.9
  const limit = c.createDynamicsCompressor()
  limit.threshold.value = -3
  limit.knee.value = 2
  limit.ratio.value = 20
  limit.attack.value = 0.002
  limit.release.value = 0.12
  bus.connect(limit).connect(c.destination)
  const wake = () => {
    if (c.state === 'suspended') void c.resume()
  }
  addEventListener('pointerdown', wake)
  addEventListener('keydown', wake)
  addEventListener('touchend', wake)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake())
  return ctx
}

/** The master bus to connect a sound into (in place of `ctx.destination`). */
export function audioOut(): AudioNode {
  audioCtx()
  return bus!
}

/** Mono noise, long enough not to be heard repeating (8 s), white or brown. */
export function noiseBuffer(c: AudioContext, seconds = 8, brown = false): AudioBuffer {
  const n = Math.floor(c.sampleRate * seconds)
  const b = c.createBuffer(1, n, c.sampleRate)
  const d = b.getChannelData(0)
  let last = 0
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1
    if (brown) {
      last = (last + 0.02 * w) / 1.02
      d[i] = last * 3.5
    } else d[i] = w
  }
  // (a short crossfade at the seam: no click where the loop wraps)
  const f = Math.min(2400, n >> 4)
  for (let i = 0; i < f; i++) {
    const k = i / f
    d[i] = d[i] * k + d[n - f + i] * (1 - k)
  }
  return b
}
