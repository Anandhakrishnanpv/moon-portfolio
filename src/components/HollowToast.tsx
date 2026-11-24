import { useEffect, useState } from 'react'
import { useHollow } from '../experience/inner/progress'
import { machines, useTech } from '../experience/inner/tech'
import { useInteraction } from '../systems/interaction/interaction'
import { Key } from './Key'
import '../styles/collect.css'

/** "E Wake the helm": while a machine of theirs is in reach (experience/inner/tech.ts). */
export function MachinePrompt() {
  const near = useTech((s) => s.near)
  useTech((s) => s.tick)
  const station = useInteraction((s) => s.nearby)
  const m = near ? machines.get(near) : null
  if (!m || station) return null
  return (
    <p className="prompt" role="status">
      <Key action="interact" /> {m.verb[m.on && !m.act ? 1 : 0]} · {m.label}
    </p>
  )
}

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
