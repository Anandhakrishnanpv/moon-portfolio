import { useDrive } from '../stores/drive'
import { useAutodrive } from '../systems/autodrive/autopilot'
import { Key } from './Key'
import { useDevice } from '../systems/input/device'
import { useOnFoot } from '../systems/player/onFoot'
import '../styles/hud.css'

/**
 * The speedometer (bottom right; bottom centre on touch screens): the speed, an arc filling with it (to
 * 45 km/h: turbo tops out near 40), R in reverse, and TURBO / AUTO badges. Below the middle of the screen,
 * the controls, until the rover has first been driven. On foot, the walking keys instead, while out.
 */
const MAX_KMH = 45
const ARC = 2 * Math.PI * 34 * 0.75 // the gauge's arc: three quarters of a 34 px circle

export function Hud() {
  const { speed, turbo, driven } = useDrive()
  const auto = useAutodrive((s) => s.on)
  const pad = useDevice((s) => s.device === 'gamepad')
  const foot = useOnFoot((s) => s.onFoot)
  const kmh = Math.abs(speed) * 3.6
  const fill = Math.min(1, kmh / MAX_KMH)
  return (
    <>
      <div className={`hud speedo${turbo ? ' is-turbo' : ''}`} aria-live="off">
        <svg className="speedo__gauge" viewBox="0 0 80 80" aria-hidden="true">
          <circle className="speedo__track" cx="40" cy="40" r="34" strokeDasharray={`${ARC} 999`} />
          <circle className="speedo__fill" cx="40" cy="40" r="34" strokeDasharray={`${ARC * fill} 999`} />
        </svg>
        <p className="speedo__value">
          <b>{kmh.toFixed(kmh < 10 ? 1 : 0)}</b>
          <span>km/h{speed < -0.2 ? ' · R' : ''}</span>
        </p>
        <p className="speedo__badges">
          {turbo && <span className="speedo__badge">Turbo</span>}
          {auto && <span className="speedo__badge is-auto">Auto</span>}
        </p>
      </div>
      {foot && (
        <p className="hud hud__keys">
          <Key action="drive" /> walk · <Key action="turbo" /> run · <Key action="vehicle" /> get in (near the rover) · <Key action="view" /> first person / behind
          {!pad && ' · click to look around'}
        </p>
      )}
      <p className={`hud hud__keys${driven || foot ? ' is-hidden' : ''}`}>
        {pad ? (
          <>
            <Key action="drive" /> steer · <Key action="throttle" /> drive / reverse · <Key action="turbo" /> turbo · <Key action="brake" /> brake ·{' '}
            <Key action="autodrive" /> autodrive · <Key action="vehicle" /> get out · <Key action="look" /> look · <Key action="cinematic" /> cinematic · <Key action="map" /> map ·{' '}
            <Key action="reset" /> reset rover
          </>
        ) : (
          <>
            <Key action="drive" /> drive · <Key action="turbo" /> turbo · <Key action="brake" /> brake · <Key action="autodrive" /> autodrive ·{' '}
            <Key action="vehicle" /> get out and walk · <Key action="cinematic" /> cinematic · <Key action="map" /> map · <Key action="radio" /> radio · <Key action="photo" /> photo ·{' '}
            <Key action="garage" /> garage · <Key action="reset" /> reset rover · click to look around
          </>
        )}
      </p>
    </>
  )
}
