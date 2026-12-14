import { LORE } from '../content/lore'
import { SIDE_MISSIONS } from '../content/missions'
import { useSide } from '../systems/missions/side'
import { flag } from '../stores/profileFlags'
import { standings } from '../systems/crowd/racers'
import '../styles/side.css'

/**
 * The journal, on the pause map (components/PauseMap.tsx): folded to one line — tales heard, side missions done —
 * and open, the pages (each tale's claim, what's true, the verdict and the source: content/lore.ts), the mission
 * on now (and a way to drop it), the missions done and not, and the five racers' standings (laps and wins this
 * session: systems/crowd/racers.ts).
 */
export function Journal() {
  const lore = useSide((s) => s.lore)
  const done = useSide((s) => s.done)
  const active = useSide((s) => s.active)
  if (flag('nominis')) return null
  const pages = LORE.filter((p) => lore.includes(p.id))
  const a = active != null ? SIDE_MISSIONS.find((m) => m.n === active) : null
  return (
    <details className="journal">
      <summary>
        Journal · <b>{pages.length}</b>/{LORE.length} tales · <b>{done.length}</b>/{SIDE_MISSIONS.length} side missions
      </summary>
      {a && (
        <>
          <h3>On now</h3>
          <ul>
            <li className="journal__mission">
              {a.title} <span>{a.giver}</span>
            </li>
          </ul>
          <button type="button" onClick={() => useSide.getState().abandon()}>
            Drop this mission
          </button>
        </>
      )}
      <h3>Tales</h3>
      <ul>
        {pages.length === 0 && <li className="journal__page">Stop by a storyteller in a village and listen.</li>}
        {pages.map((p) => (
          <li key={p.id} className="journal__page">
            <b>{p.title}</b>
            <span className={'journal__verdict journal__verdict--' + p.verdict}>{p.verdict === 'open' ? 'open question' : p.verdict}</span>
            <p>{p.claim}</p>
            <p>{p.truth}</p>
            <small>{p.source}</small>
          </li>
        ))}
      </ul>
      <h3>The racers</h3>
      <ul>
        {[...standings]
          .sort((a, b) => b.wins - a.wins || b.laps - a.laps)
          .map((r) => (
            <li key={r.name} className="journal__mission">
              <span className="journal__racer" style={{ background: r.colour }} />
              {r.name}
              <span>
                {r.laps} laps · {r.wins} wins
              </span>
            </li>
          ))}
      </ul>
      <h3>Side missions</h3>
      <ul>
        {SIDE_MISSIONS.map((m) => (
          <li key={m.n} className={'journal__mission' + (done.includes(m.n) ? ' is-done' : '')}>
            {done.includes(m.n) || m.n === active ? m.title : 'Unknown'}
            <span>{done.includes(m.n) ? 'Done' : m.giver === '—' ? '' : m.giver}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}
