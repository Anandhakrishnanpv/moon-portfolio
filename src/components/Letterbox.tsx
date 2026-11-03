import { useEffect } from 'react'
import { useCinematic } from '../experience/camera/cinematic'

/** The cinematic camera's letterbox bars; the HUD fades out while it's on (styles: body.is-cinematic). */
export function Letterbox() {
  const on = useCinematic((s) => s.on)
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
