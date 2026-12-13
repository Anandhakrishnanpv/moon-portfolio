import { useCave } from '../stores/cave'
import { useMaze } from '../stores/maze'
import { Key } from './Key'
import '../styles/cave.css'

/**
 * Below, in the Deep: the keystones found (a small count, top right), a caption under the picture (a keystone
 * waking, the Heart's message line by line: experience/cave/heartMessage.ts) and, at the hologram, E for the
 * message again.
 */
export function CaveCaption() {
  const phase = useCave((s) => s.phase)
  const awake = useMaze((s) => s.awake)
  const caption = useMaze((s) => s.caption)
  const here = useMaze((s) => s.holoHere)
  if (phase !== 'below') return null
  const n = awake.filter(Boolean).length
  return (
    <>
      <div className="cave-keys" aria-label={`Keystones awake: ${n} of 3`}>
        <span className="cave-keys__label">{n < 3 ? 'Keystones' : 'The Heart is open'}</span>
        <span className="cave-keys__pips">
          {awake.map((a, i) => (
            <i key={i} className={a ? 'is-on' : ''} />
          ))}
        </span>
      </div>
      {caption && (
        <p className="cave-caption" role="status" aria-live="polite">
          {caption}
        </p>
      )}
      {here && !caption && (
        <p className="prompt cave-lift" role="status">
          <Key action="interact" /> Play the message
        </p>
      )}
    </>
  )
}
