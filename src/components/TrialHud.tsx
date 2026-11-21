import { useEffect, useRef, useState } from 'react'
import { COURSES, formatTime, medalFor } from '../content/trials'
import { chartPoint, arcDistance } from '../experience/world/planet'
import { trialClock } from '../systems/trials/clock'
import { useTrials } from '../systems/trials/trials'
import { view } from '../systems/interaction/view'
import { useReveal } from '../stores/reveal'
import '../styles/trials.css'

/**
 * The time trial on screen (experience/trials/Trials.tsx): near a course's start, a card — its name, the
 * best time and medal, the gold time to beat; the countdown, big in the middle; and in a run, at the top,
 * the running time, the gate and the best, and each gate's split against the best (green ahead, red
 * behind) for a moment. The running numbers are written straight into the DOM each frame.
 */
const STARTS = COURSES.map((c) => chartPoint(c.gates[0][0], c.gates[0][1]))

export function TrialHud() {
  const stage = useReveal((s) => s.stage)
  const course = useTrials((s) => s.course)
  const phase = useTrials((s) => s.phase)
  const gate = useTrials((s) => s.gate)
  const delta = useTrials((s) => s.delta)
  const best = useTrials((s) => s.best)
  const timeRef = useRef<HTMLSpanElement>(null)
  const [count, setCount] = useState(0)
  const [near, setNear] = useState(-1)
  const [go, setGo] = useState(false)

  useEffect(() => {
    let raf = 0
    let lastNear = -2
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const s = useTrials.getState()
      if (s.phase === 'running' && timeRef.current) {
        const t = formatTime(trialClock.now - s.start)
        if (timeRef.current.textContent !== t) timeRef.current.textContent = t
      }
      if (s.phase === 'countdown') setCount(Math.max(0, Math.ceil(s.countdownEnd - trialClock.now)))
      // The nearest course start within 30 m (only when no run is on).
      let n = -1
      if (s.phase === 'idle' && view.ready) {
        let bestD = 30
        STARTS.forEach((p, i) => {
          const d = arcDistance(view.pos, p)
          if (d < bestD) {
            bestD = d
            n = i
          }
        })
      }
      if (n !== lastNear) {
        lastNear = n
        setNear(n)
      }
    }
    frame()
    return () => cancelAnimationFrame(raf)
  }, [])
  // "GO" for a moment as the run starts.
  useEffect(() => {
    if (phase !== 'running') return
    setGo(true)
    const t = setTimeout(() => setGo(false), 800)
    return () => clearTimeout(t)
  }, [phase])

  if (stage !== 'done') return null
  const c = course >= 0 ? COURSES[course] : null
  const b = c ? best[c.id] : null
  const nearC = near >= 0 ? COURSES[near] : null
  const nearBest = nearC ? best[nearC.id] : null
  const nearMedal = nearC && nearBest ? medalFor(nearC, nearBest.time) : null
  const showDelta = delta && trialClock.now - delta.at < 2.2
  return (
    <>
      {nearC && phase === 'idle' && (
        <div className="trial-card" role="status">
          <p className="trial-card__kind">Time trial</p>
          <p className="trial-card__name">{nearC.name}</p>
          <p className="trial-card__meta">
            {nearBest ? (
              <>
                Best <b>{formatTime(nearBest.time)}</b> {nearMedal && <i className={`medal medal--${nearMedal}`} aria-label={`${nearMedal} medal`} />}
              </>
            ) : (
              'No time yet'
            )}
            <span>Gold {formatTime(nearC.medals[0])}</span>
          </p>
          <p className="trial-card__how">Drive through the gold arch to start</p>
        </div>
      )}
      {phase === 'countdown' && count > 0 && (
        <p className="trial-count" key={count}>
          {count}
        </p>
      )}
      {go && <p className="trial-count trial-count--go">GO</p>}
      {c && phase === 'running' && (
        <div className="trial-hud" aria-live="off">
          <p className="trial-hud__name">{c.name}</p>
          <span className="trial-hud__time" ref={timeRef}>
            0:00.00
          </span>
          <p className="trial-hud__meta">
            {gate >= c.gates.length ? 'Finish' : `Gate ${gate} / ${c.gates.length - 1}`}
            {b && <span>Best {formatTime(b.time)}</span>}
          </p>
          {showDelta && (
            <p className={`trial-hud__delta ${delta!.value <= 0 ? 'is-ahead' : 'is-behind'}`} key={delta!.at}>
              {delta!.value <= 0 ? '−' : '+'}
              {Math.abs(delta!.value).toFixed(2)}
            </p>
          )}
        </div>
      )}
    </>
  )
}
