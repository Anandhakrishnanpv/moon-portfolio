import { Suspense, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import * as THREE from 'three'
import { Terrain } from './terrain/Terrain'
import { Rocks } from './terrain/Rocks'
import { warmScatter } from './terrain/rockScatter'
import { GPU } from '../app/gpu'
import { Sky } from './sky/Sky'
import { Lighting } from './world/Lighting'
import { Massifs } from './world/Massifs'
import { RoverVehicle, type RoverPose } from './rover/RoverVehicle'
import { CameraRig } from './camera/CameraRig'
import { WheelDust } from './vfx/WheelDust'
import { WheelTracks } from './vfx/WheelTracks'
import { RevealDirector } from './reveal/RevealDirector'
import { Stations } from './stations/Stations'
import { InteractionSystem } from '../systems/interaction/InteractionSystem'
import { MOON_GRAVITY } from './world/constants'
import { flag } from '../stores/profileFlags'

const START: [number, number] = [0, 0]
const START_HEADING = 0.35

/** The scene graph: the lunar surface and its rocks, the sky, the light, the drivable rover and the camera. */
export function Experience() {
  const pose = useRef<RoverPose>({ position: new THREE.Vector3(START[0], 0, START[1]), heading: START_HEADING, speed: 0, ready: false })
  // The shadow light follows the rover (the pose's position vector, updated in place).
  const focus = useMemo(() => ({ current: pose.current.position }), [])
  return (
    <>
      <Lighting focus={focus} />
      {!flag('noterrain') && <Terrain />}
      {!flag('noterrain') && !flag('nomassif') && <Massifs />}
      {!flag('norocks') && <RocksAround pose={pose} />}
      <Suspense fallback={null}>
        {!flag('nosky') && <Sky />}
        {!flag('norover') && (
          <Physics gravity={[0, -MOON_GRAVITY, 0]} timeStep={1 / 60} interpolate>
            <RoverVehicle start={START} heading={START_HEADING} pose={pose} />
            {!flag('nostations') && <Stations />}
          </Physics>
        )}
        {!flag('norover') && !flag('nodust') && <WheelDust />}
        {!flag('norover') && !flag('notracks') && <WheelTracks pose={pose} />}
      </Suspense>
      <CameraRig pose={pose} />
      <RevealDirector pose={pose} />
      <InteractionSystem pose={pose} />
    </>
  )
}

/** Rocks around the rover, re-scattered when it crosses into another 32 m cell. */
function RocksAround({ pose }: { pose: React.RefObject<RoverPose> }) {
  const [cell, setCell] = useState<[number, number]>([0, 0])
  useFrame(() => {
    const p = pose.current.position
    const cx = Math.round(p.x / 32) * 32,
      cz = Math.round(p.z / 32) * 32
    if (cx !== cell[0] || cz !== cell[1]) setCell([cx, cz])
    // Prepare the rocks where it's heading (a little each frame), so arriving there costs nothing.
    if (Math.abs(pose.current.speed) > 0.5) {
      const h = pose.current.heading,
        s = Math.sign(pose.current.speed) * 32
      // (A smaller slice per frame on laptops' integrated graphics, whose CPU is the bottleneck there.)
      warmScatter(Math.round((p.x + Math.cos(h) * s) / 32) * 32, Math.round((p.z - Math.sin(h) * s) / 32) * 32, GPU.dedicated ? 1.5 : 0.5)
    }
  })
  return <Rocks center={cell} />
}
