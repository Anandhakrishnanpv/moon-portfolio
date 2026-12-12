import { useEffect, useRef, useState } from 'react'
import { ECHO, ECHO_LINES, REPAIRS } from '../content/story'
import { STATIONS } from '../content/stations'
import { useEcho, echoSay, useRepairs } from '../systems/story/repairs'
import { useReveal } from '../stores/reveal'
import { useInteraction } from '../systems/interaction/interaction'
import '../styles/echo.css'

/**
 * ECHO, the relay satellite, on the radio (content/story.ts): a transmission card in the HUD's left column, between
 * the objective and the minimap — the satellite's mark with its signal pulsing, its call sign, a live level meter,
 * and the line typed out as it comes in. It speaks on arrival, as you reach a station still broken, and when one
 * is repaired (systems/story/repairs.ts).
 */
export function EchoCaptions() {
  const { text, key } = useEcho()
  const stage = useReveal((s) => s.stage)
  const greeted = useRef(false)
  useEffect(() => {
    if (stage !== 'done' || greeted.current) return
    greeted.current = true
    const done = useRepairs.getState().done.length
    const t = setTimeout(
      () => echoSay(done === 0 ? ECHO_LINES.arrive : done >= STATIONS.length ? [ECHO_LINES.ship] : ['ECHO here, Commander. Picking up where we left off.']),
      2600,
    )
    return () => clearTimeout(t)
  }, [stage])
  // reaching a station that's still broken
  useEffect(() => {
    const said = new Set<string>()
    return useInteraction.subscribe((s, o) => {
      const id = s.nearby
      if (!id || id === o.nearby || said.has(id) || useRepairs.getState().done.includes(id)) return
      said.add(id)
      echoSay([ECHO_LINES.near(REPAIRS[id].title)], id)
    })
  }, [])
  if (!text) return null
  return <Transmission key={key} text={text} />
}

/** One line coming in: typed out (all at once with reduced motion), the meter live while it types. */
function Transmission({ text }: { text: string }) {
  const [n, setN] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? text.length : 0))
  useEffect(() => {
    if (n >= text.length) return
    const t = setTimeout(() => setN((v) => Math.min(text.length, v + 2)), 28)
    return () => clearTimeout(t)
  }, [n, text])
  const live = n < text.length
  return (
    <div className={`echo${live ? ' is-live' : ''}`} role="status" aria-live="polite" aria-label={`${ECHO.name}: ${text}`}>
      <div className="echo__head" aria-hidden>
        <span className="echo__mark">
          <svg viewBox="-12 -12 24 24">
            <rect x="-2.6" y="-2.6" width="5.2" height="5.2" rx="0.8" />
            <path d="M-3.4 -1.6H-10.4V1.6H-3.4M3.4 -1.6H10.4V1.6H3.4M-7 -1.6V1.6M7 -1.6V1.6" />
          </svg>
          <i />
          <i />
        </span>
        <span className="echo__who">
          <b>{ECHO.name}</b>
          <span>Relay satellite · uplink</span>
        </span>
        <span className="echo__level">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
      <p className="echo__text" aria-hidden>
        {text.slice(0, n)}
        <span className="echo__rest">{text.slice(n)}</span>
      </p>
    </div>
  )
}
