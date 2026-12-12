import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { RoverPose } from '../rover/pose'
import { useCave } from '../../stores/cave'
import { controls } from '../../systems/input/controls'
import { roverControl } from '../rover/roverControl'
import { useOnFoot } from '../../systems/player/onFoot'
import { cinema } from '../world/cinema'
import { echoSay } from '../../systems/story/repairs'
import { mouthFrame, MOUTH_TRIGGER_Z } from './CaveMouth'

/**
 * Going down and coming back (stores/cave.ts). Drive into the cave's mouth and the lift takes you: the
 * picture goes to black, the caves are loaded and built (Experience.tsx mounts them lazily; CaveWorld.tsx),
 * the rover is set on the lift's pad at the Shaft Foot, and the picture comes back underground. Stop on the
 * pad again (having driven off it first) and hold still: the lift takes you back up to the mouth, and the
 * caves are dropped.
 *
 * Nothing of the caves is loaded before you go in: their layout comes with them (a dynamic import here).
 */
type Layout = typeof import('./layout')
const MIN_DOWN = 3.6 // s of black on the way down, however fast it builds (the ride is 650 m)
const HOLD = 2 // s still on the pad to ride up

export function CaveDirector({ pose }: { pose: React.RefObject<RoverPose> }) {
  const s = useRef({ t: 0, moved: false, t1: 0, armed: false, lay: null as Layout | null, mouth: null as ReturnType<typeof mouthFrame> | null })
  const v = useRef({ a: new THREE.Vector3(), q: new THREE.Quaternion(), iq: new THREE.Quaternion() })
  useFrame((_, dt) => {
    dt = Math.min(dt, 0.1)
    const st = useCave.getState()
    const p = pose.current
    const S = s.current
    if (!p?.ready) return
    switch (st.phase) {
      case 'surface': {
        if (useOnFoot.getState().onFoot) return
        if (!S.mouth) S.mouth = mouthFrame()
        // the rover in the mouth's frame
        const l = v.current.a.copy(p.position).sub(S.mouth.origin).applyQuaternion(v.current.iq.copy(S.mouth.q).invert())
        if (Math.abs(l.x) < 3.6 && l.z < MOUTH_TRIGGER_Z && l.z > -12 && l.y > -3 && l.y < 6) {
          useCave.setState({ phase: 'down', black: true })
          controls.setLock('cave', true)
          S.t = 0
          S.moved = false
          import('./layout').then((m) => (s.current.lay = m))
        }
        return
      }
      case 'down': {
        S.t += dt
        if (!S.moved && S.t > 1 && st.ready && S.lay) {
          const { LIFT_PAD, U0, ARRIVAL, TUNNELS } = S.lay
          // set down on the pad, facing the first way out
          const t = TUNNELS[ARRIVAL.links[0]]
          const far = t.a === ARRIVAL.id ? t.path[t.path.length - 1] : t.path[0]
          const heading = Math.atan2(-(far[2] - LIFT_PAD.z), far[0] - LIFT_PAD.x)
          const at = new THREE.Vector3(U0[0] + LIFT_PAD.x, U0[1] + LIFT_PAD.y + 0.6, U0[2] + LIFT_PAD.z)
          roverControl.teleport?.(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading))
          setDeep(true)
          S.moved = true
          S.t1 = S.t
          S.armed = false
        }
        if (S.moved && S.t - S.t1 > 0.9 && S.t > MIN_DOWN) {
          useCave.setState({ phase: 'below', black: false })
          controls.setLock('cave', false)
          echoSay([
            'Commander, your signal is breaking up… I have you six hundred metres down.',
            'The relay can’t reach you there. Find a way to send — and come back up the way you went.',
          ])
        }
        return
      }
      case 'below': {
        setDeep(true)
        const lay = S.lay
        if (!lay) return
        const { LIFT_PAD, U0 } = lay
        const d = Math.hypot(p.position.x - U0[0] - LIFT_PAD.x, p.position.z - U0[2] - LIFT_PAD.z)
        if (d > LIFT_PAD.r + 4) S.armed = true
        const on = S.armed && d < LIFT_PAD.r - 0.8 && Math.abs(p.speed) < 0.6 && !useOnFoot.getState().onFoot
        const k = on ? st.onLift + dt : 0
        if (k !== st.onLift) useCave.setState({ onLift: k })
        if (k > HOLD) {
          useCave.setState({ phase: 'up', black: true, onLift: 0 })
          controls.setLock('cave', true)
          S.t = 0
          S.moved = false
        }
        return
      }
      case 'up': {
        S.t += dt
        if (!S.moved && S.t > 1) {
          const m = S.mouth ?? (S.mouth = mouthFrame())
          // out in front of the arch, facing out (south)
          const at = new THREE.Vector3(0, 1.2, 9).applyQuaternion(m.q).add(m.origin)
          const q = m.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2))
          roverControl.teleport?.(at, q)
          setDeep(false)
          S.moved = true
          S.t1 = S.t
        }
        if (S.moved && S.t - S.t1 > 1.2) {
          useCave.setState({ phase: 'surface', black: false })
          controls.setLock('cave', false)
          echoSay(['There you are. Signal’s back, Commander.'])
        }
        return
      }
    }
  })
  return null
}

/** The look underground: the Sun and sky gone, the surface undrawn (world/SurfaceOnly.tsx), the cave air. */
function setDeep(on: boolean) {
  const k = on ? 1 : 0
  cinema.cave = k
  cinema.innerOpen = k
  cinema.innerLight = on ? 0 : 1
  // (a trace of fill, so the rover isn't a black cut-out against the lit rock; the dark grade eased a little)
  cinema.lab = on ? 0.15 : 0
  if (typeof document !== 'undefined') document.body.classList.toggle('is-deep', on)
}
