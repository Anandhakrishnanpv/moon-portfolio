import { useEffect } from 'react'
import { controls } from '../systems/input/controls'
import { useDayNight } from '../experience/world/daynight'

/** Day or night (also L): beside the sound button. */
export function NightButton() {
  const night = useDayNight((s) => s.night)
  const toggle = useDayNight((s) => s.toggle)
  useEffect(() => controls.onPress((a) => a === 'night' && useDayNight.getState().toggle()), [])
  const label = night ? 'Switch to day (L)' : 'Switch to night (L)'
  return (
    <button type="button" className="mute night" onClick={toggle} aria-pressed={night} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        {night ? (
          <path d="M12 7a5 5 0 100 10 5 5 0 000-10zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" fill="none" />
        )}
      </svg>
    </button>
  )
}
