import { MOON_STORY } from '../../content/moonStory'
import { useMaze } from '../../stores/maze'
import { caveDuck } from '../../systems/audio/caveVoices'
import { soundLevel } from '../../systems/audio/music'

/**
 * The Heart's message: the owner's story of the moon (content/moonStory.ts), spoken by the browser's own voice
 * (speechSynthesis: no recording, no download) and captioned line by line (stores/maze.ts → CaveCaption.tsx).
 * Without a voice (none installed, or muted) the captions alone run, timed to the words. Played when the rover
 * comes to the hologram; E there plays it again.
 */
let run = 0
let playing = false
export const messagePlaying = () => playing

function pickVoice() {
  const vs = typeof speechSynthesis !== 'undefined' ? speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')) : []
  const pref = [/en-IN/i, /male|david|daniel|ravi|george|guy|mark/i, /en-GB/i, /en-US/i]
  for (const p of pref) {
    const v = vs.find((x) => p.test(x.lang) || p.test(x.name))
    if (v) return v
  }
  return vs[0] ?? null
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function say(text: string, voice: SpeechSynthesisVoice | null, mute: boolean) {
  const estimate = 600 + text.length * 62
  if (mute || !voice) return wait(estimate)
  return new Promise<void>((done) => {
    const u = new SpeechSynthesisUtterance(text)
    u.voice = voice
    u.lang = voice.lang
    u.rate = 0.92
    u.pitch = 0.82
    u.volume = Math.min(1, 0.5 + soundLevel() * 0.5)
    let over = false
    const end = () => {
      if (over) return
      over = true
      done()
    }
    u.onend = end
    u.onerror = end
    // (some engines never fire onend: a ceiling of twice the estimate)
    setTimeout(end, estimate * 2 + 2000)
    speechSynthesis.speak(u)
  })
}

export async function playMessage() {
  if (playing) return
  playing = true
  const me = ++run
  caveDuck.v = 1
  const mute = soundLevel() <= 0.001
  const voice = pickVoice()
  try {
    for (const line of MOON_STORY) {
      if (me !== run) return
      useMaze.setState({ caption: line.text })
      await say(line.text, voice, mute)
      if (me !== run) return
      await wait((line.pause ?? 0.6) * 1000)
    }
  } finally {
    if (me === run) {
      useMaze.setState({ caption: null })
      caveDuck.v = 0
      playing = false
    }
  }
}

/** Stops it (leaving the Heart, going up). */
export function stopMessage() {
  if (!playing) return
  run++
  playing = false
  caveDuck.v = 0
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
  useMaze.setState({ caption: null })
}
