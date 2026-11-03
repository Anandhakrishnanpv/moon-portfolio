import { toggleMute, useMusic } from '../systems/audio/music'

/** Sound on/off (also M). Bottom right, out of the way of the driving HUD. */
export function MuteButton() {
  const muted = useMusic((s) => s.muted)
  return (
    <button
      type="button"
      className="mute"
      onClick={() => toggleMute()}
      aria-pressed={muted}
      aria-label={muted ? 'Unmute sound (M)' : 'Mute sound (M)'}
      title={muted ? 'Unmute sound (M)' : 'Mute sound (M)'}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {muted ? (
          <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
        )}
      </svg>
    </button>
  )
}
