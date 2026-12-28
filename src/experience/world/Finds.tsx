import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FINDS, FIND_R, type Find } from '../../content/finds'
import { useFinds } from '../../systems/collect/finds'
import { PropField, type Placed } from '../props/PropField'
import { SpaceModel } from '../props/SpaceModel'
import { chartPoint, frameAt, frameQuaternion, groundPoint, newFrame } from './planet'
import type { RoverPose } from '../rover/pose'

/** The work lamps' lit faces. */
const BULB = new THREE.PlaneGeometry(0.17, 0.11)
const LIT = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.4, 2.6) })

/** A point (x east, z south, m) beside a find, on the ground: in the find's own frame. */
function onGround(c: THREE.Vector3, q: THREE.Quaternion, inv: THREE.Quaternion, x: number, z: number) {
  return groundPoint(new THREE.Vector3(x, 0, z).applyQuaternion(q).add(c))
    .sub(c)
    .applyQuaternion(inv)
}

function FindSite({ find }: { find: Find }) {
  const { c, q, models, props } = useMemo(() => {
    const c = chartPoint(find.x, find.z)
    const q = frameQuaternion(frameAt(c, newFrame()))
    const inv = q.clone().invert()
    const at = (x: number, z: number) => onGround(c, q, inv, x, z)
    const models = find.models.map((m) => {
      // (on the lowest ground under its feet)
      const r = Math.min(4, m.height * 0.7)
      const y = Math.min(
        ...[
          [0, 0],
          [r, 0],
          [-r, 0],
          [0, r],
          [0, -r],
        ].map(([a, b]) => at(m.at[0] + a * 0.7, m.at[1] + b * 0.7).y),
      )
      return { ...m, p: [m.at[0], y - 0.04, m.at[1]] as [number, number, number] }
    })
    const props: Placed[] = (find.props ?? []).map((i) => ({
      prop: i.prop,
      p: [i.at[0], at(...i.at).y + (i.y ?? 0) - 0.03, i.at[1]],
      yaw: i.yaw,
      s: i.s,
      lean: i.lean,
    }))
    return { c, q, models, props }
  }, [find])
  return (
    <group position={c} quaternion={q}>
      {models.map((m, i) => (
        <group key={i} position={m.p} rotation-y={m.yaw}>
          <SpaceModel model={m.model} height={m.height} stand={m.stand} />
        </group>
      ))}
      {props
        .filter((i) => i.prop === 'floodlight')
        .map((i, k) => (
          <group key={k} position={i.p} rotation-y={i.yaw ?? 0} scale={i.s ?? 1}>
            {[-0.235, 0.235].map((x) => (
              <mesh key={x} geometry={BULB} material={LIT} position={[x, 1.565, 0.1]} />
            ))}
          </group>
        ))}
      {props.length > 0 && <PropField items={props} show={120} shadows />}
    </group>
  )
}

/** The places to find (content/finds.ts), and which one the player is at. */
export function Finds({ pose }: { pose: React.RefObject<RoverPose> }) {
  const at = useMemo(() => FINDS.map((f) => chartPoint(f.x, f.z)), [])
  const next = useRef(0)
  useFrame(({ clock }) => {
    if (clock.elapsedTime < next.current) return
    next.current = clock.elapsedTime + 0.3
    const p = pose.current?.position
    if (!p) return
    const i = at.findIndex((a, k) => a.distanceTo(p) < (FINDS[k].r ?? FIND_R))
    const here = i < 0 ? null : i
    if (here !== useFinds.getState().here) useFinds.getState().arrive(here)
  })
  useEffect(() => () => useFinds.getState().arrive(null), [])
  return (
    <>
      {FINDS.map((f) => (
        <FindSite key={f.id} find={f} />
      ))}
    </>
  )
}
