import { useEffect, useState } from 'react'
import { controls } from '../systems/input/controls'
import { partyTime, useParty } from '../systems/party/party'
import '../styles/party.css'

/**
 * The alien party's captions (experience/collect/AlienParty.tsx): a title card, then a running commentary in time
 * with the dance, and a Skip button (or Esc / B).
 */
const LINES: [number, string][] = [
  [0, 'The locals heard you found every patch.'],
  [3.5, 'They have been rehearsing this for four billion years.'],
  [9, 'Shimmy mode: engaged.'],
  [13, 'And now, the move they practised most.'],
  [17.2, 'Spins. Nobody told number 4.'],
  [20.2, 'Number 4 is fine.'],
  [22.4, 'Number 4 is getting up. Number 4 is a professional.'],
  [24.5, 'The wave. Very advanced.'],
  [29, 'Big finish!'],
  [31.4, 'Thank you, thank you. They are here every lunar night.'],
]

export function PartyBanner() {
  const on = useParty((s) => s.on)
  const run = useParty((s) => s.run)
  const [line, setLine] = useState(0)
  useEffect(() => {
    if (!on) return
    setLine(0)
    const id = setInterval(() => {
      const t = partyTime()
      let k = 0
      for (let i = 0; i < LINES.length; i++) if (t >= LINES[i][0]) k = i
      setLine(k)
    }, 150)
    return () => clearInterval(id)
  }, [on, run])
  useEffect(
    () =>
      controls.onPress((a) => {
        if (a === 'exit' && useParty.getState().on) useParty.getState().stop()
      }),
    [],
  )
  if (!on) return null
  return (
    <div className="party" role="status" aria-live="polite">
      <p className="party__kind">All 12 mission patches</p>
      <h2 className="party__title">Alien party</h2>
      <p className="party__line" key={line}>
        {LINES[line][1]}
      </p>
      <button type="button" className="party__skip" onClick={() => useParty.getState().stop()}>
        Skip <kbd>Esc</kbd>
      </button>
    </div>
  )
}
