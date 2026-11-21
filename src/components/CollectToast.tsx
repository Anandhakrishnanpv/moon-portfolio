import { useEffect, useState } from 'react'
import { PATCHES } from '../content/patches'
import { usePatches } from '../systems/collect/patches'
import '../styles/collect.css'

/**
 * The find of a mission patch (experience/collect/Patches.tsx): a small card under the objective —
 * "Mission patch found · 3 / 12" — for a few seconds; with all twelve, a line to say so.
 */
export function CollectToast() {
  const last = usePatches((s) => s.last)
  const count = usePatches((s) => s.found.length)
  const [show, setShow] = useState(0)
  useEffect(() => {
    if (!last) return
    setShow(last)
    const t = setTimeout(() => setShow(0), 3600)
    return () => clearTimeout(t)
  }, [last])
  if (!show) return null
  const all = count === PATCHES.length
  return (
    <div className="collect" key={show} role="status" aria-live="polite">
      <i className="collect__badge" aria-hidden="true" />
      <p className="collect__text">
        <span className="collect__label">{all ? 'Every patch found' : 'Mission patch found'}</span>
        <b className="collect__count">
          {count} / {PATCHES.length}
        </b>
      </p>
    </div>
  )
}
