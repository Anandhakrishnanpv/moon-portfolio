import { useDrive } from '../stores/drive'
import { useAutodrive } from '../systems/autodrive/autopilot'

/** Driving readout: speed (and turbo), and the controls until the rover has first been driven. */
export function Hud() {
  const { speed, turbo, driven } = useDrive()
  const auto = useAutodrive((s) => s.on)
  const kmh = Math.abs(speed) * 3.6
  return (
    <div className="hud" aria-live="off">
      <p className="hud__speed">
        <b>{kmh.toFixed(kmh < 10 ? 1 : 0)}</b> km/h{speed < -0.2 ? ' R' : ''}
        {turbo && <span className="hud__turbo">Turbo</span>}
        {auto && <span className="hud__turbo">Auto</span>}
      </p>
      <p className={`hud__keys${driven ? ' is-hidden' : ''}`}>
        <kbd>W</kbd>
        <kbd>A</kbd>
        <kbd>S</kbd>
        <kbd>D</kbd> drive · <kbd>Shift</kbd> turbo · <kbd>Space</kbd> brake · <kbd>Q</kbd> autodrive · <kbd>R</kbd> cinematic · click to look around
      </p>
    </div>
  )
}
