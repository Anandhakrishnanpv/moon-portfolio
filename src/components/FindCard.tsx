import { FINDS } from '../content/finds'
import { useFinds } from '../systems/collect/finds'
import '../styles/finds.css'

/** At a place to find (content/finds.ts): what stands there, in a small card at the right. */
export function FindCard() {
  const here = useFinds((s) => s.here)
  const n = useFinds((s) => s.found.length)
  if (here === null) return null
  return (
    <aside className="find-card" aria-label="Discovery" aria-live="polite">
      <p className="find-card__kicker">
        Discovery {n} of {FINDS.length}
      </p>
      <h2 className="find-card__title">{FINDS[here].name}</h2>
      <p className="find-card__text">{FINDS[here].text}</p>
      <p className="find-card__credit">Model: NASA</p>
    </aside>
  )
}
