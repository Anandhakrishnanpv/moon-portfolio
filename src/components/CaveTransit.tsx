import { useEffect, useRef, useState } from 'react'
import { useCave } from '../stores/cave'
import '../styles/cave.css'

/**
 * The lift's ride (experience/cave/CaveDirector.tsx): the picture goes to black, a depth reading counts
 * down to 652 m (or back up), and how much of the caves is built. On the pad below, a small hint as the
 * lift readies to go up. Nothing else: the dark is the effect.
 */
const DEPTH = 652

export function CaveTransit() {
  const phase = useCave((s) => s.phase)
  const black = useCave((s) => s.black)
  const built = useCave((s) => s.built)
  const onLift = useCave((s) => s.onLift)
  const [depth, setDepth] = useState(0)
  const raf = useRef(0)
  useEffect(() => {
    if (phase !== 'down' && phase !== 'up') return
    const t0 = performance.now()
    const down = phase === 'down'
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / (down ? 3600 : 2000))
      const e = k * k * (3 - 2 * k)
      setDepth(Math.round(DEPTH * (down ? e : 1 - e)))
      if (k < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [phase])
  const riding = phase === 'down' || phase === 'up'
  return (
    <>
      <div className={'cave-transit' + (black ? ' is-black' : '')} aria-hidden={!black}>
        {riding && (
          <div className="cave-transit__card">
            <span className="cave-transit__label">{phase === 'down' ? 'Descending' : 'Ascending'}</span>
            <span className="cave-transit__depth">
              {depth}
              <small> m</small>
            </span>
            {phase === 'down' && (
              <span className="cave-transit__bar">
                <i style={{ transform: `scaleX(${built})` }} />
              </span>
            )}
          </div>
        )}
      </div>
      {phase === 'below' && onLift > 0 && (
        <div className="cave-lift" role="status">
          <span>Lift · hold still to go up</span>
          <span className="cave-transit__bar">
            <i style={{ transform: `scaleX(${Math.min(1, onLift / 2)})` }} />
          </span>
        </div>
      )}
    </>
  )
}
