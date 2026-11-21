import { create } from 'zustand'
import { useMusic } from './music'
import { audio } from './sting'

/**
 * The rover's radio (N, or the D-pad's right): three stations made up as it plays — nothing is
 * downloaded — and off. Like a car radio in an open-world game, it plays only in the rover (quietly fading
 * out when the astronaut gets out), under the rover's own sounds, and is silent when muted.
 *
 *  - Tranquility FM: slow, warm chords on soft detuned pads, a new chord every two bars.
 *  - Telemetry 88.1: a bright arpeggio of plucks over a soft kick, 112 beats a minute.
 *  - Deep Space: a low drone with a filtered wash of noise breathing in and out.
 *
 * Notes are scheduled a little ahead on the audio clock (a lookahead timer), so the timing never wavers
 * with the frame rate.
 */
export const STATIONS = ['Off', 'Tranquility FM', 'Telemetry 88.1', 'Deep Space'] as const
const VOLUME = 0.16

export const useRadio = create<{ station: number; changed: number; next: () => void }>((set, get) => ({
  station: 0,
  changed: 0, // (a counter: each change shows the station's name again)
  next: () => {
    set({ station: (get().station + 1) % STATIONS.length, changed: get().changed + 1 })
    tune()
  },
}))

let out: GainNode | null = null
let bus: GainNode | null = null // the current station's sound, faded out when changing
let timer = 0
let nextT = 0
let step = 0
let inRover = true

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)

function voice(c: AudioContext, dest: AudioNode, freq: number, at: number, dur: number, gain: number, type: OscillatorType, attack: number, cutoff = 4000) {
  const o = c.createOscillator(),
    g = c.createGain(),
    f = c.createBiquadFilter()
  o.type = type
  o.frequency.value = freq
  f.type = 'lowpass'
  f.frequency.value = cutoff
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(gain, at + attack)
  g.gain.setTargetAtTime(0, at + Math.max(attack, dur - 0.3), dur * 0.25)
  o.connect(f).connect(g).connect(dest)
  o.start(at)
  o.stop(at + dur * 2 + 0.5)
}

// Tranquility: Dmaj9 → Bm7 → Gmaj7 → Asus4, two bars each at 70 bpm.
const CHORDS = [
  [50, 57, 62, 64, 66, 69],
  [47, 54, 59, 62, 66, 69],
  [43, 50, 59, 62, 66, 71],
  [45, 52, 57, 62, 64, 69],
]
// Telemetry: a pattern of scale steps (A minor pentatonic), sixteenths.
const ARP = [0, 2, 4, 7, 4, 2, 9, 7, 0, 4, 7, 9, 12, 9, 7, 4]
const PENTA = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86]

function noiseBuffer(c: AudioContext) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}
let noise: AudioBuffer | null = null

/** Schedules the playing station's notes up to 0.4 s ahead. */
function schedule() {
  const c = audio()
  if (!c || !bus) return
  const s = useRadio.getState().station
  while (nextT < c.currentTime + 0.4) {
    const t = Math.max(nextT, c.currentTime + 0.02)
    if (s === 1) {
      const beat = 60 / 70
      const chord = CHORDS[Math.floor(step / 8) % CHORDS.length]
      if (step % 8 === 0)
        for (const n of chord) {
          voice(c, bus, midi(n), t, beat * 8, 0.05, 'sawtooth', 1.4, 900)
          voice(c, bus, midi(n) * 1.004, t, beat * 8, 0.04, 'triangle', 1.6, 2400)
        }
      // a soft high bell on some beats
      if (step % 4 === 2) voice(c, bus, midi(chord[2 + (step % 3)] + 12), t, 2.2, 0.035, 'sine', 0.01)
      nextT = t + beat
    } else if (s === 2) {
      const six = 60 / 112 / 4
      const n = PENTA[ARP[step % ARP.length]]
      voice(c, bus, midi(n), t, 0.22, 0.06, 'square', 0.004, 1800 + 1200 * Math.sin(step * 0.1))
      if (step % 4 === 0) {
        // a soft kick: a falling sine
        const o = c.createOscillator(),
          g = c.createGain()
        o.frequency.setValueAtTime(110, t)
        o.frequency.exponentialRampToValueAtTime(42, t + 0.18)
        g.gain.setValueAtTime(0.22, t)
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
        o.connect(g).connect(bus)
        o.start(t)
        o.stop(t + 0.35)
      }
      if (step % 32 === 0) voice(c, bus, midi(45), t, six * 32, 0.06, 'sawtooth', 0.3, 400)
      nextT = t + six
    } else if (s === 3) {
      const bar = 6
      if (step % 2 === 0) {
        voice(c, bus, midi(33), t, bar * 2.2, 0.09, 'sawtooth', 3, 220)
        voice(c, bus, midi(40) * 1.003, t, bar * 2.2, 0.05, 'sine', 3)
      }
      noise ??= noiseBuffer(c)
      const src = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain()
      src.buffer = noise
      src.loop = true
      f.type = 'bandpass'
      f.Q.value = 2
      f.frequency.setValueAtTime(300, t)
      f.frequency.linearRampToValueAtTime(1400, t + bar / 2)
      f.frequency.linearRampToValueAtTime(300, t + bar)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.05, t + bar / 2)
      g.gain.linearRampToValueAtTime(0, t + bar)
      src.connect(f).connect(g).connect(bus)
      src.start(t)
      src.stop(t + bar + 0.1)
      nextT = t + bar
    } else return
    step++
  }
}

function level() {
  return useMusic.getState().muted || !inRover ? 0 : VOLUME
}

/** Switches to the station now chosen: the old one fades out, the new one starts on the next beat. */
function tune() {
  const c = audio()
  if (!c) return
  if (c.state === 'suspended') void c.resume()
  if (!out) {
    out = c.createGain()
    out.gain.value = level()
    out.connect(c.destination)
    useMusic.subscribe(() => out && out.gain.setTargetAtTime(level(), c.currentTime, 0.1))
  }
  if (bus) {
    const old = bus
    old.gain.setTargetAtTime(0, c.currentTime, 0.15)
    setTimeout(() => old.disconnect(), 1500)
  }
  bus = c.createGain()
  bus.connect(out)
  step = 0
  nextT = c.currentTime + 0.05
  clearInterval(timer)
  if (useRadio.getState().station > 0) timer = window.setInterval(schedule, 100)
}

/** In the rover or out on foot: the radio plays only in the rover. */
export function radioInRover(on: boolean) {
  if (inRover === on) return
  inRover = on
  const c = audio()
  if (c && out) out.gain.setTargetAtTime(level(), c.currentTime, 0.4)
}
