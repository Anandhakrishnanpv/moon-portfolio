import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { TerrainSystem } from './TerrainSystem'
import { SUN_DIR } from '../world/constants'
import { useWorld } from '../../stores/world'
import { useReveal } from '../../stores/reveal'

/** The streamed lunar terrain (TerrainSystem) as a scene object; publishes its build progress. */
export function Terrain() {
  const system = useMemo(() => new TerrainSystem(SUN_DIR), [])
  const setTerrain = useWorld((s) => s.setTerrain)
  useEffect(() => () => system.dispose(), [system])
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __terrain: system }) // (QA scripts)
  }, [system])
  useFrame(({ camera }) => {
    // While the loading screen is up, take every finished chunk at once (nothing moves yet); in play, one
    // a frame so streaming never causes a hitch.
    system.update(camera, performance.now(), useReveal.getState().stage === 'loading' ? 64 : 1)
    setTerrain(system.progress, system.chunkCount)
  })
  return <primitive object={system.group} />
}
