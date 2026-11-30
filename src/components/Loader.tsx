import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { useWorld } from '../stores/world'
import { useReveal } from '../stores/reveal'
import { flag } from '../stores/profileFlags'
import { devStats } from '../app/devStats'
import { orbit } from '../stores/orbit'

/**
 * Loading: the rover model and textures (drei's loader progress) and the first ring of terrain chunks.
 * Phase 8 turns this into the cinematic holographic reveal; for now it just reports honestly. Once
 * loaded it stays gone: while driving, new terrain streams in behind the scenes.
 */
export function Loader() {
  const { progress, active } = useProgress()
  const terrain = useWorld((s) => s.terrainProgress)
  const total = Math.round((progress / 100) * 40 + terrain * 60)
  const [done, setDone] = useState(false)
  const started = useReveal((s) => s.started)
  const compiled = useReveal((s) => s.compiled) || flag('norover') // (no rover, no shader warm-up)
  const ready = !active && terrain > 0.98 && started && compiled // (the world loads behind the start page; hand over after PLAY)
  const setStage = useReveal((s) => s.setStage)
  useEffect(() => {
    // Once: while driving, terrain streaming dips the progress below `ready` and back, which handed over
    // again (re-entering the opening for a frame, a moment's lock on the controls).
    if (!ready || done) return
    setDone(true)
    setStage('reveal') // hand over to the holographic reveal (experience/reveal)
    devStats.loadSeconds = performance.now() / 1000
  }, [ready, done, setStage])
  return (
    // (before the start, and when the world was there before PLAY, it never shows: the opening is one shot from orbit)
    <div className={`loader${done || !started || ready || orbit.ready ? ' is-done' : ''}`} aria-hidden={done}>
      <p className="loader__label">MOON_POTO</p>
      <div className="loader__bar">
        <i style={{ width: `${total}%` }} />
      </div>
      <p className="loader__stage">{progress < 100 ? `Rover model ${Math.round(progress)}%` : `Lunar surface ${Math.round(terrain * 100)}%`}</p>
    </div>
  )
}
