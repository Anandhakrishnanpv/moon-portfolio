import { useMusic } from './music'
import { audioCtx, audioOut } from './engine'

/**
 * Short musical stings for the missions (systems/missions/missions.ts), synthesised (no audio files): a
 * soft low swell when a mission starts, and a bright rising chord when one is passed. Quiet, under the
 * rover's own sounds; silent when muted. The audio context is made on first use (always after the
 * visitor has interacted: missions begin once the world is handed over).
 */
// (the shared engine: audio/engine.ts)
export function audio() {
  return audioCtx()
}

function tone(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator(),
    g = c.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(gain, at + Math.min(0.08, dur * 0.3))
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + dur + 0.05)
}

export function sting(kind: 'start' | 'passed' | 'gate' | 'count' | 'go') {
  if (useMusic.getState().muted) return
  const c = audio()
  if (!c) return
  if (c.state === 'suspended') void c.resume()
  const t = c.currentTime + 0.02
  const out = c.createGain()
  out.gain.value = 0.22
  // A little space: a short feedback delay.
  const d = c.createDelay(0.5),
    fb = c.createGain()
  d.delayTime.value = 0.23
  fb.gain.value = 0.28
  out.connect(audioOut())
  out.connect(d)
  d.connect(fb).connect(d)
  d.connect(audioOut())
  if (kind === 'gate') {
    // A time-trial gate: a quick bright double ping.
    tone(c, out, 880, t, 0.35, 0.22)
    tone(c, out, 1320, t + 0.07, 0.4, 0.16)
  } else if (kind === 'count') {
    // The countdown's beeps, and the higher GO.
    tone(c, out, 660, t, 0.25, 0.24, 'square')
  } else if (kind === 'go') {
    tone(c, out, 1320, t, 0.6, 0.26, 'square')
  } else if (kind === 'start') {
    // A low fifth swelling in, then a soft higher note.
    tone(c, out, 98, t, 1.6, 0.5, 'triangle')
    tone(c, out, 147, t + 0.05, 1.5, 0.35, 'triangle')
    tone(c, out, 392, t + 0.45, 1.1, 0.16)
  } else {
    // A rising major chord, struck in turn, with a bright top.
    tone(c, out, 262, t, 1.2, 0.32, 'triangle')
    tone(c, out, 330, t + 0.09, 1.2, 0.28, 'triangle')
    tone(c, out, 392, t + 0.18, 1.3, 0.28, 'triangle')
    tone(c, out, 523, t + 0.3, 1.6, 0.22)
    tone(c, out, 784, t + 0.42, 1.4, 0.08)
  }
}
