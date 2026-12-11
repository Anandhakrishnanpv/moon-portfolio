import { useFrame } from '@react-three/fiber'
import { updateMood } from '../../systems/audio/mood'

/** The radio's music sets the world's mood each frame, before the camera and the render (systems/audio/mood.ts). */
export function MoodDirector() {
  useFrame((_, dt) => updateMood(Math.min(dt, 0.1)), -1)
  return null
}
