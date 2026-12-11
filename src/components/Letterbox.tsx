import { useEffect } from 'react'
import { useCinematic } from '../experience/camera/cinematic'
import { useEnding } from '../systems/story/ending'

/** The cinematic camera's letterbox bars; the HUD fades out while it's on (styles: body.is-cinematic). */
export function Letterbox() {
  // (and the story's launch: systems/story/ending.ts)
  const cine = useCinematic((s) => s.on)
  const ending = useEnding((s) => s.phase !== 'idle')
  const on = cine || ending
  useEffect(() => {
    document.body.classList.toggle('is-cinematic', on)
  }, [on])
  return (
    <div className={`letterbox${on ? ' is-on' : ''}`} aria-hidden="true">
      <i />
      <i />
    </div>
  )
}
