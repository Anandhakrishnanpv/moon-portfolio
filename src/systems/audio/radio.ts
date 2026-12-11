import { create } from 'zustand'
import { soundLevel, useMusic } from './music'
import { audio } from './sting'
import { audioOut, noiseBuffer as engineNoise } from './engine'
import { TRACKS, type Track } from '../../content/radioTracks'

/**
 * The rover's radio (N, or the D-pad's right): Moon FM, which plays the two songs (content/radioTracks.ts)
 * one after the other and tunes in by itself on arriving at the Moon (until the visitor picks another
 * station, remembered), three stations made up as they play, and off. Like a car radio in an open-world game, it plays only in the rover (quietly fading
 * out when the astronaut gets out), under the rover's own sounds, and is silent when muted.
 *
 *  - Moon FM: The Clockwork Moon and The Lunar Expedition, streamed, through an analyser that the world's
 *    mood follows (systems/audio/mood.ts).
 *  - Tranquility FM: slow, warm chords on soft detuned pads, a new chord every two bars.
 *  - Telemetry 88.1: a bright arpeggio of plucks over a soft kick, 112 beats a minute.
 *  - Deep Space: a low drone with a filtered wash of noise breathing in and out.
 *
 * Notes are scheduled a little ahead on the audio clock (a lookahead timer), so the timing never wavers
 * with the frame rate.
 */
export const STATIONS = ['Off', 'Moon FM', 'Tranquility FM', 'Telemetry 88.1', 'Deep Space'] as const
const MOON_FM = 1
const SONG_GAIN = 1.5 // (the songs are mastered loud next to the made-up stations' soft voices: this sits them alike)
const SAVED = 'moon_poto.radio'
const VOLUME = 0.16

export const useRadio = create<{ station: number; song: number; changed: number; next: () => void; tuneTo: (n: number) => void }>((set, get) => ({
  station: 0,
  song: 0, // Moon FM's song now (TRACKS)
  changed: 0, // (a counter: each change shows the station's name again)
  next: () => {
    const n = (get().station + 1) % STATIONS.length
    try {
      localStorage.setItem(SAVED, String(n))
    } catch {
      /* private mode */
    }
    get().tuneTo(n)
  },
  tuneTo: (n) => {
    set({ station: n, changed: get().changed + 1 })
    tune()
  },
}))

/** Arriving at the Moon: Moon FM comes on, unless the visitor chose another station on an earlier visit. */
let arrived = false
export function radioArrive() {
  if (arrived) return
  arrived = true
  let n = MOON_FM
  try {
    const v = localStorage.getItem(SAVED)
    if (v !== null && +v >= 0 && +v < STATIONS.length) n = +v
  } catch {
    /* private mode */
  }
  if (n !== useRadio.getState().station) useRadio.getState().tuneTo(n)
}

// ── Moon FM: the songs, streamed by an <audio> element into the graph (so nothing is fetched before it plays)
let el: HTMLAudioElement | null = null
let songGain: GainNode | null = null
let analyser: AnalyserNode | null = null
let ducked = false

function songUrl(t: Track) {
  return `${import.meta.env.BASE_URL}audio/radio/${t.file}`
}
function playSong(c: AudioContext) {
  if (!el) {
    el = new Audio()
    el.preload = 'none'
    if (import.meta.env.DEV) Object.assign(window, { __song: el }) // (QA: seek through the songs)
    el.addEventListener('ended', () => {
      // the next song, and its name shown
      useRadio.setState((s) => ({ song: (s.song + 1) % TRACKS.length, changed: s.changed + 1 }))
      startSong()
    })
    const src = c.createMediaElementSource(el)
    analyser = c.createAnalyser()
    analyser.fftSize = 2048
    analyser.smoothingTimeConstant = 0.45
    songGain = c.createGain()
    songGain.gain.value = 0
    src.connect(analyser) // (the analyser before the volume: the mood follows the song even when muted)
    src.connect(songGain).connect(out!)
  }
  startSong()
}
function startSong() {
  const c = audio()
  if (!el || !c || !songGain) return
  const want = songUrl(TRACKS[useRadio.getState().song])
  if (!el.src.endsWith(want)) el.src = want
  songGain.gain.cancelScheduledValues(c.currentTime)
  songGain.gain.setTargetAtTime(SONG_GAIN, c.currentTime, 0.6)
  el.play().catch(() => {
    // (no gesture yet — a link straight into the game: the first key or tap starts it)
    const go = () => {
      window.removeEventListener('pointerdown', go)
      window.removeEventListener('keydown', go)
      if (useRadio.getState().station === MOON_FM) {
        void c.resume()
        el?.play().catch(() => {})
      }
    }
    window.addEventListener('pointerdown', go)
    window.addEventListener('keydown', go)
  })
}
function stopSong() {
  const c = audio()
  if (!el || !c || !songGain) return
  songGain.gain.setTargetAtTime(0, c.currentTime, 0.15)
  const e = el
  setTimeout(() => useRadio.getState().station !== MOON_FM && e.pause(), 800)
}

/** Moon FM's song now, for the mood: which, how far in, its analyser, and whether it's heard. */
export function radioSong(): { track: Track; time: number; analyser: AnalyserNode | null; audible: boolean } | null {
  if (!el || useRadio.getState().station !== MOON_FM || el.paused) return null
  return { track: TRACKS[useRadio.getState().song], time: el.currentTime, analyser, audible: inRover && !ducked && soundLevel() > 0 }
}

/** Another music playing over it (the alien party's song): the radio steps aside. */
export function radioDuck(on: boolean) {
  ducked = on
  const c = audio()
  if (!c) return
  if (out) out.gain.setTargetAtTime(level(), c.currentTime, 0.3)
}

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

const noiseBuffer = (c: AudioContext) => engineNoise(c, 8)
let noise: AudioBuffer | null = null

/** Schedules the playing station's notes up to 0.4 s ahead. */
function schedule() {
  const c = audio()
  if (!c || !bus) return
  const s = useRadio.getState().station
  while (nextT < c.currentTime + 0.4) {
    const t = Math.max(nextT, c.currentTime + 0.02)
    if (s === 2) {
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
    } else if (s === 3) {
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
    } else if (s === 4) {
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
  return !inRover || ducked ? 0 : VOLUME * soundLevel()
}

/** Switches to the station now chosen: the old one fades out, the new one starts on the next beat. */
function tune() {
  const c = audio()
  if (!c) return
  if (c.state === 'suspended') void c.resume()
  if (!out) {
    out = c.createGain()
    out.gain.value = level()
    out.connect(audioOut())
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
  const st = useRadio.getState().station
  if (st === MOON_FM) playSong(c)
  else {
    stopSong()
    if (st > 0) timer = window.setInterval(schedule, 100)
  }
}

/** In the rover or out on foot: the radio plays only in the rover. */
export function radioInRover(on: boolean) {
  if (inRover === on) return
  inRover = on
  const c = audio()
  if (c && out) out.gain.setTargetAtTime(level(), c.currentTime, 0.4)
}
