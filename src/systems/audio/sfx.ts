import { soundLevel } from './music'
import { audioCtx, audioOut } from './engine'

/**
 * The comic words' sounds (systems/callouts.ts): synthesised, no files — a pop, a whoosh, a chime, a thud. Quiet,
 * short, under the volume and mute (music.ts). The context is made on first use (always after a gesture).
 */
const ac = () => audioCtx()

export type Sfx = 'pop' | 'whoosh' | 'chime' | 'thud'

export function sfx(kind: Sfx) {
  const level = soundLevel()
  if (level <= 0) return
  try {
    const c = ac()
    if (!c) return
    if (c.state === 'suspended') void c.resume()
    const t = c.currentTime
    const out = c.createGain()
    out.gain.value = 0.22 * level
    out.connect(audioOut())
    const env = (g: GainNode, a: number, peak: number, d: number) => {
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(peak, t + a)
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
    }
    if (kind === 'pop' || kind === 'chime') {
      const notes = kind === 'pop' ? [880] : [784, 1175, 1568]
      notes.forEach((f, i) => {
        const o = c.createOscillator()
        const g = c.createGain()
        o.type = kind === 'pop' ? 'sine' : 'triangle'
        o.frequency.setValueAtTime(f * (kind === 'pop' ? 0.6 : 1), t + i * 0.07)
        if (kind === 'pop') o.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.08)
        g.gain.setValueAtTime(0.0001, t)
        g.gain.setValueAtTime(0.0001, t + i * 0.07)
        g.gain.exponentialRampToValueAtTime(0.8, t + i * 0.07 + 0.01)
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + (kind === 'pop' ? 0.12 : 0.45))
        o.connect(g).connect(out)
        o.start(t + i * 0.07)
        o.stop(t + i * 0.07 + 0.5)
      })
    } else if (kind === 'whoosh') {
      const n = c.createBufferSource()
      const b = c.createBuffer(1, c.sampleRate * 0.9, c.sampleRate)
      const d = b.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      n.buffer = b
      const f = c.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = 1.2
      f.frequency.setValueAtTime(300, t)
      f.frequency.exponentialRampToValueAtTime(2600, t + 0.6)
      const g = c.createGain()
      env(g, 0.18, 0.9, 0.6)
      n.connect(f).connect(g).connect(out)
      n.start(t)
      n.stop(t + 0.9)
    } else {
      const o = c.createOscillator()
      const g = c.createGain()
      o.type = 'sine'
      o.frequency.setValueAtTime(120, t)
      o.frequency.exponentialRampToValueAtTime(42, t + 0.25)
      env(g, 0.005, 1, 0.3)
      o.connect(g).connect(out)
      o.start(t)
      o.stop(t + 0.4)
    }
    setTimeout(() => out.disconnect(), 1500)
  } catch {
    // (no audio: silent)
  }
}
