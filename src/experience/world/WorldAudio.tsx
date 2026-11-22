import { useFrame } from '@react-three/fiber'
import { updateWorldAudio } from '../../systems/audio/worldAudio'

/** Drives the world's sound each frame (systems/audio/worldAudio.ts). */
export function WorldAudio() {
  useFrame(({ camera }, dt) => updateWorldAudio(dt, camera))
  return null
}
