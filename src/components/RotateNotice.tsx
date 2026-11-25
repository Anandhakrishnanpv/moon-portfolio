import { canFullscreen, goLandscape, useTouchDevice, waitingToTurn } from '../systems/input/touchDevice'
import { useReveal } from '../stores/reveal'
import { useTour } from '../systems/tour/tour'

/** Upright on a phone, with the game started: turn it (the game waits meanwhile: Game.tsx). */
export function RotateNotice() {
  const turn = useTouchDevice(waitingToTurn)
  const started = useReveal((s) => s.started)
  const mode = useTour((s) => s.mode)
  if (!turn || !started || mode === 'work') return null
  return (
    <div className="rotate" role="dialog" aria-label="Turn your phone">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="21" y="8" width="22" height="48" rx="4" />
        <path d="M29 51h6" />
      </svg>
      <p className="rotate__title">Turn your phone sideways</p>
      <p className="rotate__sub">The rover drives in landscape. The game waits for you.</p>
      {canFullscreen() && (
        <button type="button" className="rotate__btn" onClick={() => void goLandscape()}>
          Play full screen
        </button>
      )}
    </div>
  )
}
