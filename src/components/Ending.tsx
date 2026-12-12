import { useEffect, useRef, useState } from 'react'
import { allRepaired, board, BOARD_DIST, IGNITION_S, keepExploring, launchTime, useEnding } from '../systems/story/ending'
import { useRepairs } from '../systems/story/repairs'
import { fly } from '../systems/flight/flight'
import { controls } from '../systems/input/controls'
import { useReveal } from '../stores/reveal'
import { useInteraction } from '../systems/interaction/interaction'
import { STATIONS } from '../content/stations'
import { Key } from './Key'
import '../styles/ending.css'

/**
 * The story's ending (systems/story/ending.ts): "E Board your ship" beside the rocket once every station is repaired;
 * the launch's words (ECHO's countdown, lift-off) over the letterboxed shot; then the closing card.
 */
const LINES: [number, string][] = [
  [0.8, 'ECHO: All systems green. Strap in, Commander.'],
  [2.5, 'T-minus 3'],
  [3.5, 'T-minus 2'],
  [4.5, 'T-minus 1'],
  [IGNITION_S, 'Ignition'],
  [IGNITION_S + 2.2, 'Lift-off'],
  [IGNITION_S + 5, 'ECHO: Earth is waiting for you. Welcome home.'],
]

export function Ending() {
  const phase = useEnding((s) => s.phase)
  const done = useRepairs((s) => s.done.length)
  const [near, setNear] = useState(false)
  const [line, setLine] = useState('')
  // near the ship, with every station repaired: E boards
  useEffect(() => {
    if (phase !== 'idle' || done < STATIONS.length) {
      setNear(false)
      return
    }
    const id = setInterval(() => setNear(fly.roverDist < BOARD_DIST && !useInteraction.getState().open), 200)
    const off = controls.onPress((a) => {
      if (a !== 'interact' || useReveal.getState().stage !== 'done' || useInteraction.getState().open) return
      if (fly.roverDist < BOARD_DIST && allRepaired()) board()
    })
    return () => {
      clearInterval(id)
      off()
    }
  }, [phase, done])
  // the launch: the rover's controls held, the words in time
  useEffect(() => {
    controls.setLock('ending', phase !== 'idle')
    if (phase !== 'launch') return setLine('')
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const t = launchTime()
      let cur = ''
      for (const [at, text] of LINES) if (t >= at && t < at + (at >= IGNITION_S + 5 ? 5 : 1.6)) cur = text
      setLine((v) => (v === cur ? v : cur))
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [phase])
  return (
    <>
      {near && phase === 'idle' && (
        <p className="prompt ending-prompt" role="status">
          <Key action="interact" /> Board your ship
        </p>
      )}
      {phase === 'launch' && line && (
        <p className="ending-line" key={line} role="status" aria-live="polite">
          {line}
        </p>
      )}
      {phase === 'end' && <EndCard />}
    </>
  )
}

function EndCard() {
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => btn.current?.focus({ preventScroll: true }), [])
  return (
    <div className="ending" role="dialog" aria-modal="true" aria-labelledby="ending-title">
      <div className="ending__card">
        <p className="ending__kicker">Mission complete</p>
        <h2 id="ending-title" className="ending__title">
          Welcome home, Commander
        </h2>
        <p className="ending__text">
          You came down hard on a silent moon. Station by station you rebuilt the chain — the star tracker, the power, the array, the uplink, the decoder, the
          dish, the tower and the great antenna — until Earth answered. ECHO stays in orbit, listening.
        </p>
        <ul className="ending__stats">
          <li>
            <b>{STATIONS.length}</b> stations repaired
          </li>
          <li>
            <b>1</b> call home
          </li>
        </ul>
        <div className="ending__row">
          <button ref={btn} type="button" className="rp-btn" onClick={keepExploring}>
            Keep exploring
          </button>
          <button
            type="button"
            className="ending__ghost"
            onClick={() => {
              useRepairs.getState().reset()
              keepExploring()
            }}
          >
            Play the story again
          </button>
          <a className="ending__ghost" href="#portfolio" onClick={keepExploring}>
            Read the portfolio
          </a>
        </div>
      </div>
    </div>
  )
}
