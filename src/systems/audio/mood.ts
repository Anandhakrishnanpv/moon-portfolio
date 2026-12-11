import { moodAt, type Mood } from '../../content/radioTracks'
import { mood, moodUniforms } from './moodState'
import { radioSong } from './radio'

/**
 * The music sets the mood (the two songs on Moon FM: content/radioTracks.ts). Two layers:
 *  - the section playing (from the song's analysis) picks a look and a way of driving, blended over a
 *    couple of seconds;
 *  - the sound itself, live from the radio's analyser: its loudness, its bass, and its hits (spectral flux
 *    jumping over its running average) — the grade breathes, the bloom flares and the turbo surges on them.
 *
 * The looks, in the grade (app/RenderPipeline.tsx), the sky (the stars), the camera and the rover:
 *  - dawn: cold and held — a blue balance, the colour drawn back a little, the stars up, a narrower lens.
 *  - rise: a build — cooler, clearer, the lens opening, the hits starting to push.
 *  - cruise: travelling — near neutral, a little richer.
 *  - drive: the body — warm and saturated, the lens wide, bloom and the turbo surging on every hit.
 *  - hush: the drop — near monochrome, dimmer, the stars at their brightest, the letterbox in, the lens
 *    long: everything holds its breath.
 *  - dusk: the heavy outro — amber against violet, the camera shivering on the bass.
 */
interface Look {
  tint: [number, number, number]
  sat: number
  exposure: number
  stars: number
  bars: number
  fov: number
  bloom: number // on a full hit
  kick: number // degrees of lens on a full hit
  surge: number // turbo push on a full hit
  shake: number // m on a full bass hit
}
const NEUTRAL: Look = { tint: [1, 1, 1], sat: 1, exposure: 1, stars: 1, bars: 0, fov: 0, bloom: 0, kick: 0, surge: 0, shake: 0 }
export const LOOKS: Record<Mood, Look> = {
  dawn: { tint: [0.93, 0.98, 1.09], sat: 0.9, exposure: 0.94, stars: 1.7, bars: 0, fov: -2, bloom: 0.12, kick: 0, surge: 0, shake: 0 },
  rise: { tint: [0.96, 0.99, 1.06], sat: 1.06, exposure: 1, stars: 1.3, bars: 0, fov: 1, bloom: 0.25, kick: 0.8, surge: 0.25, shake: 0 },
  cruise: { tint: [1, 1, 1.02], sat: 1.08, exposure: 1.01, stars: 1.1, bars: 0, fov: 0, bloom: 0.2, kick: 0.6, surge: 0.2, shake: 0 },
  drive: { tint: [1.06, 1, 0.96], sat: 1.2, exposure: 1.06, stars: 1, bars: 0, fov: 3, bloom: 0.45, kick: 1.6, surge: 0.5, shake: 0 },
  hush: { tint: [0.97, 0.99, 1.04], sat: 0.62, exposure: 0.86, stars: 2.1, bars: 0.75, fov: -5, bloom: 0, kick: 0, surge: 0, shake: 0 },
  dusk: { tint: [1.06, 0.965, 1.015], sat: 1.1, exposure: 0.95, stars: 1.4, bars: 0, fov: 0, bloom: 0.3, kick: 0.8, surge: 0.3, shake: 0.014 },
}

const cur: Look = structuredClone(NEUTRAL)
let bins: Uint8Array<ArrayBuffer> | null = null
let prev: Uint8Array<ArrayBuffer> | null = null
let fluxAvg = 0
let since = 1
let on = 0

/** One frame of the mood (called before the camera and the render). */
export function updateMood(dt: number) {
  const song = radioSong()
  const target = song ? LOOKS[moodAt(song.track, song.time)] : NEUTRAL
  mood.name = song ? moodAt(song.track, song.time) : null
  on += ((song ? (song.audible ? 1 : 0.6) : 0) - on) * (1 - Math.exp(-dt * 1.2))
  mood.on = on

  // the section's look, blended over ~2 s
  const k = 1 - Math.exp(-dt * 0.9)
  for (let i = 0; i < 3; i++) cur.tint[i] += (target.tint[i] - cur.tint[i]) * k
  for (const key of ['sat', 'exposure', 'stars', 'bars', 'fov', 'bloom', 'kick', 'surge', 'shake'] as const) cur[key] += (target[key] - cur[key]) * k

  // the sound itself
  let hit = 0
  since += dt
  if (song?.analyser) {
    const an = song.analyser
    if (!bins || bins.length !== an.frequencyBinCount) {
      bins = new Uint8Array(an.frequencyBinCount)
      prev = new Uint8Array(an.frequencyBinCount)
    }
    an.getByteFrequencyData(bins)
    const hz = an.context.sampleRate / an.fftSize
    const bassTop = Math.max(2, Math.round(150 / hz)),
      top = Math.min(bins.length, Math.round(8000 / hz))
    let b = 0,
      e = 0,
      flux = 0
    for (let i = 1; i < top; i++) {
      const v = bins[i]
      if (i < bassTop) b += v
      e += v
      const d = v - prev![i]
      if (d > 0) flux += d * (i < bassTop * 3 ? 2 : 1) // (the low end counts double: the pulse is there)
    }
    prev!.set(bins)
    mood.bass += (b / (bassTop - 1) / 255 - mood.bass) * Math.min(1, dt * 12)
    mood.energy += (e / (top - 1) / 255 - mood.energy) * Math.min(1, dt * 8)
    flux /= top * 255
    // a hit: the flux well over its running average, no closer than a fifth of a second to the last
    if (flux > fluxAvg * 1.55 + 0.002 && since > 0.2 && mood.energy > 0.08) {
      hit = Math.min(1, (flux / Math.max(fluxAvg, 1e-4) - 1.2) / 1.6)
      since = 0
    }
    fluxAvg += (flux - fluxAvg) * Math.min(1, dt * 2)
  } else {
    mood.bass *= Math.exp(-dt * 4)
    mood.energy *= Math.exp(-dt * 4)
  }
  const audible = song?.audible ? 1 : 0
  mood.hit = Math.max(mood.hit * Math.exp(-dt * 5), hit * audible)

  // out, scaled by how much the music has the world
  const h = mood.hit * on
  for (let i = 0; i < 3; i++) mood.tint[i] = 1 + (cur.tint[i] - 1) * on
  mood.sat = 1 + (cur.sat - 1) * on + 0.06 * h
  mood.exposure = 1 + (cur.exposure - 1) * on + 0.025 * h
  mood.bloom = cur.bloom * h
  mood.bars = cur.bars * on
  mood.fov = cur.fov * on + cur.kick * h
  mood.shake = cur.shake * h * Math.min(1, mood.bass * 2.5)
  mood.surge = cur.surge * h
  moodUniforms.uStarGain.value = 1 + (cur.stars - 1) * on * (1 + 0.15 * h)
}
