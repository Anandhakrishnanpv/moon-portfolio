import { PhysicsQuery } from './physics/physicsQuery'
import { MoonEvents } from './world/MoonEvents'
import { WorldAudio } from './world/WorldAudio'
import { AlienShip } from './world/AlienShip'
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { PHYSICS_STEP } from './physics/step'
import * as THREE from 'three'
import { Terrain } from './terrain/Terrain'
import { Rocks } from './terrain/Rocks'
import { warmScatter } from './terrain/rockScatter'
import { GPU } from '../app/gpu'
import { Sky } from './sky/Sky'
import { Lighting } from './world/Lighting'
import { RoverVehicle, type RoverPose } from './rover/RoverVehicle'
import { newPose } from './rover/pose'
import { CameraRig } from './camera/CameraRig'
import { WheelDust } from './vfx/WheelDust'
import { WaypointGuide } from './vfx/WaypointGuide'
import { useTour } from '../systems/tour/tour'
import { CameraShot } from './camera/CameraShot'
import { Rocket, RocketCollider } from './rocket/Rocket'
import { Headlights } from './world/Headlights'
import { SurfaceKeepers } from './world/SurfaceKeepers'
import { PauseClock } from '../components/PauseMap'
import { FrameClock } from '../app/frameClock'
import { PhotoCapture } from '../components/PhotoMode'
import { usePhoto } from '../systems/photo/photo'
import { Ramps } from './stunts/Ramps'
import { Patches } from './collect/Patches'
import { AlienParty } from './collect/AlienParty'
import { MoodDirector } from './world/MoodDirector'
import { Life } from './world/Life'
import { WheelTracks } from './vfx/WheelTracks'
import { RevealDirector } from './reveal/RevealDirector'
import { Stations } from './stations/Stations'
import { NpcRovers } from './npc/NpcRover'
import { Starship } from './world/Starship'
import { Finds } from './world/Finds'
import { Satellite } from './world/Satellite'
import { Workers } from './workers/Workers'
import { StationHologram } from './stations/StationHologram'
import { Astronaut } from './astronaut/Astronaut'
import { useOnFoot } from '../systems/player/onFoot'
import { InteractionSystem } from '../systems/interaction/InteractionSystem'
import { flag } from '../stores/profileFlags'
import { SurfaceOnly } from './world/SurfaceOnly'
import { Later } from './Later'
import { fly } from '../systems/flight/flight'
import { CaveMouth } from './cave/CaveMouth'
import { CaveDirector } from './cave/CaveDirector'
import { LiftShaft } from './cave/LiftShaft'
import { LiftHall } from './cave/LiftHall'
import { useCave } from '../stores/cave'
import { Minis } from './minis/Minis'
import { CrackGate } from './temple/CrackGate'

// The caves under the hidden crater: loaded only when the player goes down (cave/CaveDirector.tsx).
const CaveWorld = lazy(() => import('./cave/CaveWorld'))

const START: [number, number] = [0, 0]
const START_HEADING = 0.35

/** The scene graph: the lunar surface and its rocks, the sky, the light, the drivable rover and the camera. */
export function Experience() {
  const photo = usePhoto((s) => s.on) // (photo mode: the world holds still)
  const work = useTour((s) => s.mode === 'work') // ("View the Work": the game's guide steps aside)
  const pose = useRef<RoverPose>(newPose(START[0], START[1], START_HEADING))
  // The astronaut on foot (astronaut/Astronaut.tsx), and the player: whichever of the two is being played
  // (systems/player/onFoot.ts). The camera, interactions, HUD, shadows and rocks follow the player.
  const foot = useRef<RoverPose>(newPose(START[0], START[1], START_HEADING))
  const player = useMemo(
    () =>
      ({
        get current() {
          return useOnFoot.getState().onFoot ? foot.current : pose.current
        },
      }) as React.RefObject<RoverPose>,
    [],
  )
  // The shadow light follows the player (the pose's position vector, updated in place).
  const focus = useMemo(
    () => ({
      get current() {
        return player.current.position
      },
    }),
    [player],
  )
  return (
    <>
      <Lighting focus={focus} />
      <SurfaceOnly>
        {/* (hidden once the rocket is high enough that the round globe has taken over: camera/OrbitMoon.tsx) */}
        <HiddenWhenHigh>
          {!flag('noterrain') && <Terrain />}
          {!flag('norocks') && <RocksAround pose={player} />}
        </HiddenWhenHigh>
      </SurfaceOnly>
      <Suspense fallback={null}>
        <SurfaceOnly>
          {/* (kept in view from orbit, where the rest of the world is left undrawn: camera/CameraShot.tsx) */}
          <group userData={{ orbitKeep: true }}>{!flag('nosky') && <Sky />}</group>
        </SurfaceOnly>
        {!flag('norover') && (
          <Physics gravity={[0, 0, 0]} timeStep={PHYSICS_STEP} interpolate paused={photo}>
            <RoverVehicle start={START} heading={START_HEADING} pose={pose} />
            <PhysicsQuery />
            {/* the rocket, solid (rocket/Rocket.tsx) */}
            {!flag('norocket') && <RocketCollider />}
            <SurfaceOnly>
              {!flag('nostations') && <Stations />}
              <Ramps />
            </SurfaceOnly>
            {/* The twins: two Perseverance-class rovers on their own survey, with a story (npc/NpcRover.tsx). */}
            {/* (loaded after landing: not needed for the first view, and ~2 MB off the wait) */}
            {!flag('nonpc') && (
              <Later>
                <SurfaceOnly>
                  <NpcRovers />
                </SurfaceOnly>
              </Later>
            )}
            {/* The places to find out on the plain: Saturn V, Viking, the mine, the far camp (world/Finds.tsx). */}
            <Later delay={1800}>
              <SurfaceOnly>
                <Finds pose={player} />
              </SurfaceOnly>
            </Later>
            {/* The one starship, landed beside the Skills station (world/Starship.tsx). */}
            {/* (never hidden: its doorway's light counts in every material's shader) */}
            {!flag('nolife') && <Starship />}
            {/* The visitor that lands beside the hidden crater (world/AlienShip.tsx); the underground is archived. */}
            <SurfaceOnly>{!flag('nocave') && <AlienShip pose={pose} />}</SurfaceOnly>
            {/* The cave's mouth in the crater, and the caves below it, only while you're down there. */}
            {!flag('nocave') && (
              <SurfaceOnly>
                <CaveMouth />
                <LiftHall />
                {/* the Crack: the mini workers' way down to their temple (temple/CrackGate.tsx) */}
                {!flag('nominis') && <CrackGate />}
              </SurfaceOnly>
            )}
            {!flag('nocave') && <Caves />}
            {!flag('nocave') && <LiftShaft />}
          </Physics>
        )}
        {!flag('nostations') && <StationHologram />}
        {/* The two relay satellites going round the moon (world/Satellite.tsx); loaded after landing. */}
        {!flag('nolife') && !flag('nosat') && (
          <Later>
            <SurfaceOnly>
              <Satellite />
            </SurfaceOnly>
          </Later>
        )}
        {/* The worker rovers: ten at each station, at work and out on the lanes between them (workers/Workers.tsx). */}
        {!flag('nolife') && !flag('noworkers') && (
          <Later delay={1500}>
            <SurfaceOnly>
              <Workers />
            </SurfaceOnly>
          </Later>
        )}
        {/* The mini workers: six villages of them, and five racers round the moon (minis/Minis.tsx). */}
        {!flag('nolife') && !flag('nominis') && (
          <Later delay={2500}>
            <SurfaceOnly>
              <Minis />
            </SurfaceOnly>
          </Later>
        )}
        {!flag('norover') && !flag('nodust') && <WheelDust />}
        {!flag('norover') && !flag('notracks') && (
          <SurfaceOnly>
            <WheelTracks pose={pose} />
          </SurfaceOnly>
        )}
      </Suspense>
      {/* (the astronaut on foot: loaded after landing — nobody walks before then) */}
      {!flag('norover') && (
        <Later>
          <Astronaut pose={foot} rover={pose} />
        </Later>
      )}
      <group visible={!work}>
        <WaypointGuide player={player} rover={pose} />
      </group>
      <PauseClock />
      <FrameClock />
      <PhotoCapture />
      <SurfaceOnly>
        <Patches player={player} />
        {/* Every patch found: the locals dance (collect/AlienParty.tsx) */}
        <AlienParty rover={pose} />
      </SurfaceOnly>
      {/* The radio's music sets the mood (systems/audio/mood.ts) */}
      <MoodDirector />
      <SurfaceOnly>{!flag('nolife') && <Life player={player} />}</SurfaceOnly>
      {/* Keepers up on the surface, and the visitor's crew by its ship (world/SurfaceKeepers.tsx). */}
      <SurfaceOnly>{!flag('nolife') && !flag('nocave') && <SurfaceKeepers pose={player} />}</SurfaceOnly>
      <CameraRig pose={player} />
      {/* One shot, never a cut: the orbit before the start, and every switch flown (camera/CameraShot.tsx). */}
      <CameraShot rover={pose} />
      {/* The rocket by the Certifications station: key 2 flies it (rocket/Rocket.tsx). */}
      {!flag('norocket') && (
        <SurfaceOnly>
          <Rocket rover={pose} />
        </SurfaceOnly>
      )}
      {!flag('nocave') && <CaveDirector pose={pose} />}
      {/* The rover's headlights (on at night: world/daynight.ts). */}
      <Headlights pose={pose} />
      {/* The world's sound: ambience, the cave, the story (systems/audio/worldAudio.ts). */}
      <WorldAudio />
      {/* The moon's hidden events: lights, a streak, a watcher, a whisper, a tremor (world/MoonEvents.tsx). */}
      {!flag('nocave') && <MoonEvents pose={pose} />}
      <RevealDirector pose={pose} />
      <InteractionSystem pose={player} />
    </>
  )
}

/** Rocks around the rover, re-scattered when it moves into another 16 m cell (of world space). */
function RocksAround({ pose }: { pose: React.RefObject<RoverPose> }) {
  const [cell, setCell] = useState<[number, number, number]>([0, 0, 0])
  const ahead = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const p = pose.current.position
    const q = (v: number) => Math.round(v / 16) * 16
    const c: [number, number, number] = [q(p.x), q(p.y), q(p.z)]
    if (c[0] !== cell[0] || c[1] !== cell[1] || c[2] !== cell[2]) setCell(c)
    // Prepare the rocks where it's heading (a little each frame), so arriving there costs nothing.
    if (Math.abs(pose.current.speed) > 0.5) {
      ahead.copy(p).addScaledVector(pose.current.forward, Math.sign(pose.current.speed) * 32)
      // (A smaller slice per frame on laptops' integrated graphics, whose CPU is the bottleneck there.)
      warmScatter(ahead, GPU.dedicated ? 1.5 : 0.5)
    }
  })
  return <Rocks center={cell} />
}

/** The ground and its rocks, left undrawn while the rocket is high and the round globe stands in for them. */
function HiddenWhenHigh({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (g.current) g.current.visible = fly.high < 0.985
  })
  return <group ref={g}>{children}</group>
}

/** The caves, mounted from the lift's start down to its return up (stores/cave.ts); dropped after. */
function Caves() {
  const phase = useCave((s) => s.phase)
  if (phase === 'surface') return null
  return (
    <Suspense fallback={null}>
      <CaveWorld />
    </Suspense>
  )
}
