/**
 * The two songs on the rover's radio (Moon FM), and what the analysis of each found. The world and the
 * driving follow the section playing (systems/audio/mood.ts).
 *
 * How they were analysed (in the browser, from the decoded audio: 2048-point FFT, 1024 hop):
 *  - loudness per half second, spectral centroid (brightness), bass (< 150 Hz) and air (> 4 kHz) energy,
 *    spectral flux (onsets) and stereo width;
 *  - tempo by autocorrelating the onset envelope (full band and bass alone);
 *  - key by correlating the summed chroma with the Krumhansl–Kessler profiles, per section too;
 *  - sections by novelty: a Gaussian checkerboard kernel slid along a self-similarity of loudness,
 *    brightness, bass, onset density and chroma, peaks taken as boundaries.
 *
 * What it found. Both are cinematic electronic pieces in F♯ major, near 125 bpm, with soft percussion (the
 * pulse is in the bass and the arpeggios more than in drums) and a wide stereo image. Both have the
 * same arc:
 *  - an open, dark intro whose chroma leans minor;
 *  - a build;
 *  - a long, bright main body;
 *  - a sudden drop to near silence (≈ −29 dB, against about −16 dB);
 *  - a return;
 *  - a heavy outro, with the most bass and the least brightness of the song.
 *
 * The two differ:
 *  - The Clockwork Moon is the driving one: brighter (its centroid climbs from 1.6 to 3.2 kHz through the
 *    main section) and steady (about −16 dB for two and a half minutes).
 *  - The Lunar Expedition is the travelling one: mellower, wider, its main body in two halves (an even
 *    cruise, then a brighter lift from 1:41).
 *
 * The moods (how the world answers each, in mood.ts):
 *  - dawn: the intro, held and cold.
 *  - rise: a build, anticipation.
 *  - cruise: the even middle.
 *  - drive: the bright, loud body.
 *  - hush: the drop.
 *  - dusk: the heavy outro.
 */
export type Mood = 'dawn' | 'rise' | 'cruise' | 'drive' | 'hush' | 'dusk'

export interface Track {
  title: string
  file: string // under public/audio/radio
  duration: number // s
  bpm: number
  key: string
  sections: { from: number; mood: Mood }[] // each to the next one's start
}

export const TRACKS: Track[] = [
  {
    title: 'The Clockwork Moon',
    file: 'clockwork-moon.mp3',
    duration: 244.4,
    bpm: 122,
    key: 'F♯ major',
    sections: [
      { from: 0, mood: 'dawn' }, // −56 → −25 dB, centroid 1.2 kHz, almost no bass
      { from: 17.7, mood: 'rise' }, // the bass enters, −20 dB
      { from: 33.4, mood: 'drive' }, // the body: −16 dB, brightening 1.6 → 3.2 kHz
      { from: 186, mood: 'hush' }, // the drop: −29 dB, 1.1 kHz
      { from: 196.3, mood: 'rise' }, // back in, darker (1.2 kHz)
      { from: 217.9, mood: 'dusk' }, // the most bass (0.33), the darkest (0.9 kHz)
    ],
  },
  {
    title: 'The Lunar Expedition',
    file: 'lunar-expedition.mp3',
    duration: 233.7,
    bpm: 128,
    key: 'F♯ major',
    sections: [
      { from: 0, mood: 'dawn' }, // the widest stereo of either song
      { from: 11.3, mood: 'rise' },
      { from: 27.5, mood: 'cruise' }, // even, 1.5 kHz
      { from: 101.1, mood: 'drive' }, // the lift: 2.3 kHz, the most bass of the body
      { from: 169.3, mood: 'hush' }, // −29 dB
      { from: 178.6, mood: 'rise' },
      { from: 199.2, mood: 'dusk' },
    ],
  },
]

/** The mood at a time in a track. */
export function moodAt(track: Track, t: number): Mood {
  let m = track.sections[0].mood
  for (const s of track.sections) if (t >= s.from) m = s.mood
  return m
}
