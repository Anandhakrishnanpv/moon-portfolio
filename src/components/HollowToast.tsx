import { useEffect, useState } from 'react'
import { useHollow } from '../experience/inner/progress'
import '../styles/collect.css'

/**
 * Inside the hollow moon: a gate opening, a place found (experience/inner/progress.ts) — a small card under
 * the objective, in the mission patches' style, for a few seconds.
 */
export function HollowToast() {
  const note = useHollow((s) => s.note)
  const [show, setShow] = useState<typeof note>(null)
  useEffect(() => {
    if (!note) return
    setShow(note)
    const t = setTimeout(() => setShow(null), 5200)
    return () => clearTimeout(t)
  }, [note])
  if (!show) return null
  return (
    <div className="collect" key={show.id} role="status" aria-live="polite">
      <i className="collect__badge" aria-hidden="true" />
      <p className="collect__text">
        <span className="collect__label">{show.title}</span>
        <b className="collect__count">{show.text}</b>
      </p>
    </div>
  )
}
