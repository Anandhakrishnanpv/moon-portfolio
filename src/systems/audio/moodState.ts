import type { Mood } from '../../content/radioTracks'

/**
 * Where the music has the world now (written by systems/audio/mood.ts each frame, read by the grade, the
 * sky, the camera and the rover's drive). Neutral when no song is playing. No imports beyond a type, so the
 * physics and the shaders can read it without pulling in the audio.
 */
export const mood = {
  name: null as Mood | null,
  /** 0…1: how much the music has the world (0 with no song; lower when it can't be heard) */
  on: 0,
  /** the grade: a colour balance (multiplier) and a saturation */
  tint: [1, 1, 1] as [number, number, number],
  sat: 1,
  exposure: 1,
  /** extra bloom (on the music's hits) */
  bloom: 0,
  /** 0…1 letterbox */
  bars: 0,
  /** degrees added to the camera's lens */
  fov: 0,
  /** m: the camera's shiver on bass hits */
  shake: 0,
  /** 0…1, a hit of the music, decaying (live: from the radio's analyser) */
  hit: 0,
  /** loudness and bass now, 0…1 */
  energy: 0,
  bass: 0,
  /** the turbo's extra push, as a fraction of its force: the music's hits push the rover on */
  surge: 0,
}

/** Uniforms the sky shares (the stars' brightness). */
export const moodUniforms = { uStarGain: { value: 1 } }
