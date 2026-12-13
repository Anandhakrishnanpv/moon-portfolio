import { useEffect } from 'react'
import { useCave } from '../stores/cave'
import { Key } from './Key'
import '../styles/cave.css'

/**
 * The lift (experience/cave/lift.ts): no black, no card — the ride is the shot. While it runs, a small depth reading
 * low in the frame (and, going down, how much of the caves is built); on the pad below, the call to ride up.
 */
const DEPTH = 652

export function CaveTransit() {
  const phase = useCave((s) => s.phase)
  const depth = useCave((s) => s.depth)
  const built = useCave((s) => s.built)
  const here = useCave((s) => s.liftHere)
  const riding = phase === 'down' || phase === 'up'
  // (on the ride the surface's guides — map, objective, tips — step aside: styles/cave.css)
  useEffect(() => {
    document.body.classList.toggle('is-riding', riding)
    return () => document.body.classList.remove('is-riding')
  }, [riding])
  return (
    <>
      {riding && (
        <div className="cave-ride" role="status" aria-live="off">
          <span className="cave-ride__label">{phase === 'down' ? 'Descending' : 'Ascending'}</span>
          <span className="cave-ride__depth">
            {Math.round(DEPTH * depth)}
            <small> m</small>
          </span>
          {phase === 'down' && built < 1 && (
            <span className="cave-ride__bar">
              <i style={{ transform: `scaleX(${built})` }} />
            </span>
          )}
        </div>
      )}
      {phase === 'below' && here && (
        <p className="prompt cave-lift" role="status">
          <Key action="interact" /> Ride the lift up
        </p>
      )}
    </>
  )
}
