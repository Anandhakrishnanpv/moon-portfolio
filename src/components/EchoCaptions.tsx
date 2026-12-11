import { useEffect, useRef } from 'react'
import { ECHO, ECHO_LINES, REPAIRS } from '../content/story'
import { STATIONS } from '../content/stations'
import { useEcho, echoSay, useRepairs } from '../systems/story/repairs'
import { useReveal } from '../stores/reveal'
import { useInteraction } from '../systems/interaction/interaction'
import '../styles/radio.css'

/**
 * ECHO, the relay satellite, on the radio (content/story.ts): its lines as captions low in the middle of the
 * screen, as the rovers' chatter is shown (components/RadioCaptions.tsx). It speaks on arrival, as you reach a
 * station still broken, and when one is repaired (systems/story/repairs.ts).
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
  return (
    <p className="twin-radio echo-radio" key={key} role="status" aria-live="polite">
      <span className="twin-radio__who">
        <i style={{ background: ECHO.dot }} aria-hidden />
        {ECHO.name}
      </span>
      <span className="twin-radio__text">{text}</span>
    </p>
  )
}
