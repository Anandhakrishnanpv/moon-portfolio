import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { at, curvature, HALF_W, N, project, TRACK_LENGTH, wrapS, groundAlong } from '../../systems/race/track'
import { FIELD, ITEMS, LAPS, PLAYER, raceCommands, raceLive, RIVALS, useRace, type Item, type Standing } from '../../systems/race/race'
import { driveBoost, VEHICLE } from '../rover/vehicle'
import { roverControl } from '../rover/roverControl'
import { physicsQuery } from '../physics/physicsQuery'
import { controls } from '../../systems/input/controls'
import { targetOverride, type Target } from '../../systems/route/target'
import { useAutodrive } from '../../systems/autodrive/autopilot'
import { useOnFoot } from '../../systems/player/onFoot'
import { usePhoto } from '../../systems/photo/photo'
import { sting } from '../../systems/audio/sting'
import { sfx } from '../../systems/audio/sfx'
import { cinema } from '../world/cinema'
import { CENTRE } from '../world/planet'
import { ROVER_SHADOW_URL, ROVER_SCALE } from '../rover/Rover'
import { FINISH, WHEELS, type Finish } from '../rover/roverParts'
import type { RoverPose } from '../rover/pose'

/**
 * The Moon Rally: a five-rover race, three laps of a circuit on the far side of the little moon
 * (systems/race/track.ts) — the player and four rivals (Vega, Orion, Lyra, Nova), each in its own colour.
 * An original kart-style racer on the game's own rover:
 *  - the circuit: a graded road of compacted regolith with white edge lines, red-and-white kerbs on the corners,
 *    a chequered start line and grid boxes; marker pylons with lit tips down both sides (chevrons on the
 *    corners); a start gantry over the line with the race lights;
 *  - power-up pods in three rows round the lap (Ion Boost, EMP Pulse, Dust Mine, Arc Shield: race.ts);
 *  - the rivals drive the racing line (fast on the straights, braking for the corners by their curvature),
 *    overtake round whoever is ahead, use their power-ups when it pays, and are held close to the player
 *    (a little faster when behind, a little slower when well ahead), so the race stays a race;
 *  - a 3-2-1 countdown on the gantry's lights, laps and places live, a final-lap call, the finish and the
 *    standings (components/RaceHud.tsx).
 * Drive to the grid and press E (or pick the Moon Rally in the pause menu: the guide leads you there).
 */
const PODS_AT = [0.2, 0.5, 0.78] // of the lap: the rows of power-up pods
const POD_LATS = [-5.5, -1.8, 1.8, 5.5]
const POD_RESPAWN = 5 // s
const GRID = [
  // (distance behind the line, offset right): the rivals P1–P4, the player at the back
  [-8, -3.6],
  [-15, 3.6],
  [-22, -3.6],
  [-29, 3.6],
  [-36, -3.6],
] as const
const TOP = VEHICLE.turboSpeed // the rivals' top speed: the player's turbo, 40 km/h

type V3 = THREE.Vector3
const v = () => new THREE.Vector3()

interface Rival {
  i: number
  progress: number // m since the start line (negative on the grid)
  lat: number
  speed: number
  latV: number
  launch: number // s of reaction at the start
  stall: number // s left stalled
  spin: number // s left spinning (hit a mine)
  boost: number // s left boosted
  shield: number // s left shielded
  item: Item | null
  itemAt: number // when it will use it (race clock)
  finished: number | null
  pos: V3
  quat: THREE.Quaternion
  wheel: number
}

const frame = { p: v(), t: v(), r: v(), u: v() }

/** World pose of a point on the circuit: progress s (m), offset right `lat`, and its ground-following frame. */
function poseOnTrack(s: number, lat: number, out: { pos: V3; quat: THREE.Quaternion }, yaw = 0) {
  at(s, frame)
  const d = v()
    .copy(frame.p)
    .addScaledVector(frame.r, lat)
    .sub(CENTRE)
    .normalize()
  groundAlong(d, 0, out.pos)
  const up = d
  // (fore-aft and side-to-side slope from the ground 1.4 m round)
  const g = (a: number, b: number) => {
    const q = v().copy(out.pos).addScaledVector(frame.t, a).addScaledVector(frame.r, b).sub(CENTRE).normalize()
    return groundAlong(q, 0, q).sub(CENTRE).length()
  }
  const hF = g(1.5, 0),
    hB = g(-1.5, 0),
    hR = g(0, 0.9),
    hL = g(0, -0.9)
  const fwd = v().copy(frame.t).addScaledVector(up, -frame.t.dot(up)).normalize()
  const right = v().crossVectors(fwd, up).normalize()
  fwd.multiplyScalar(3).addScaledVector(up, hF - hB).normalize()
  right.multiplyScalar(1.8).addScaledVector(up, hR - hL).normalize()
  const nUp = v().crossVectors(right, fwd).normalize()
  const r2 = v().crossVectors(fwd, nUp).normalize()
  if (yaw) {
    fwd.applyAxisAngle(nUp, yaw)
    r2.applyAxisAngle(nUp, yaw)
  }
  out.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, nUp, r2)) // (model: x forward, y up, z right)
}

export function Race({ rover }: { rover: React.RefObject<RoverPose> }) {
  // ── The road ──
  const road = useMemo(buildRoad, [])
  const pylons = useMemo(buildPylons, [])
  const gantry = useMemo(buildGantry, [])
  const pods = useMemo(buildPods, [])
  const fx = useMemo(buildFx, [])

  // ── The rivals ──
  const { scene: shadowScene } = useGLTF(ROVER_SHADOW_URL)
  const models = useMemo(() => buildRivalModels(shadowScene), [shadowScene])
  const bodies = useRef<(RapierRigidBody | null)[]>([])
  const rivals = useMemo<Rival[]>(
    () =>
      RIVALS.map((_, i) => ({
        i,
        progress: GRID[i][0],
        lat: GRID[i][1],
        speed: 0,
        latV: 0,
        launch: 0,
        stall: 0,
        spin: 0,
        boost: 0,
        shield: 0,
        item: null,
        itemAt: 0,
        finished: null,
        pos: v(),
        quat: new THREE.Quaternion(),
        wheel: 0,
      })),
    [],
  )
  const run = useMemo(
    () => ({
      player: { progress: GRID[4][0], lastS: wrapS(GRID[4][0]), wrong: 0, off: 0, finished: null as number | null, shield: 0 },
      pods: PODS_AT.flatMap((f) => POD_LATS.map((lat) => ({ s: f * TRACK_LENGTH, lat, down: 0, pos: v() }))),
      mines: [] as { pos: V3; owner: number; born: number }[],
      lastCount: 99,
      lastOrderKey: '',
      finalLapSaid: false,
      target: { key: -3000, pos: v(), title: 'Moon Rally', station: -1, kind: 'waypoint' } as Target,
      gridPos: v(),
      shake: 0,
    }),
    [],
  )
  // Pod positions, the grid's point (for the guide).
  useMemo(() => {
    const o = { pos: v(), quat: new THREE.Quaternion() }
    for (const p of run.pods) {
      poseOnTrack(p.s, p.lat, o)
      p.pos.copy(o.pos)
    }
    poseOnTrack(-20, 0, o)
    run.gridPos.copy(o.pos)
  }, [run])

  const placeOnGrid = (player = true) => {
    const o = { pos: v(), quat: new THREE.Quaternion() }
    rivals.forEach((r, i) => {
      Object.assign(r, { progress: GRID[i][0], lat: GRID[i][1], speed: 0, latV: 0, stall: 0, spin: 0, boost: 0, shield: 0, item: null, finished: null })
      r.launch = 0.15 + Math.random() * 0.35
    })
    if (player) {
      poseOnTrack(GRID[4][0], GRID[4][1], o)
      o.pos.addScaledVector(o.pos.clone().sub(CENTRE).normalize(), 0.6)
      roverControl.teleport?.(o.pos, o.quat)
    }
    Object.assign(run.player, { progress: GRID[4][0], lastS: wrapS(GRID[4][0]), wrong: 0, off: 0, finished: null, shield: 0 })
    run.mines.length = 0
    for (const p of run.pods) p.down = 0
    run.lastCount = 99
    run.finalLapSaid = false
    raceLive.progress = FIELD.map((_, i) => (i === PLAYER ? GRID[4][0] : GRID[i][0]))
  }

  // Commands (the HUD's buttons, the menu).
  useEffect(() => {
    raceCommands.start = () => {
      if (useOnFoot.getState().onFoot) return
      useAutodrive.getState().set(false)
      placeOnGrid()
      raceLive.clock = -4
      raceLive.countdownEnd = 0
      controls.setLock('race', true)
      useRace.getState().set({ phase: 'countdown', heading: false, item: null, playerLap: 1, playerPlace: FIELD.length, order: [], banner: null })
      sting('start')
    }
    raceCommands.quit = () => {
      controls.setLock('race', false)
      driveBoost.until = driveBoost.slowUntil = 0
      useRace.getState().set({ phase: 'idle', item: null, heading: false, banner: null })
      placeOnGrid(false) // (the rivals back to the grid; the player stays where they are)
    }
    return () => {
      raceCommands.start = () => {}
      raceCommands.quit = () => {}
      raceCommands.useItem = () => {}
      controls.setLock('race', false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The guide: to the grid when heading there; ahead along the road while racing.
  useEffect(() => {
    const before = targetOverride.get
    targetOverride.get = () => {
      const s = useRace.getState()
      if (s.phase === 'racing' || s.phase === 'countdown') {
        const o = { pos: run.target.pos, quat: new THREE.Quaternion() }
        poseOnTrack(run.player.progress + 45, 0, o)
        run.target.key = -3001
        run.target.title = `Lap ${Math.min(LAPS, s.playerLap)} / ${LAPS}`
        return run.target
      }
      if (s.heading && s.phase === 'idle') {
        run.target.key = -3000
        run.target.pos.copy(run.gridPos)
        run.target.title = 'Moon Rally grid'
        return run.target
      }
      return before?.() ?? null
    }
    return () => void (targetOverride.get = before)
  }, [run])

  // Keys: E on the grid starts it, F fires the power-up, O puts you back on the road.
  useEffect(
    () =>
      controls.onPress((a) => {
        const s = useRace.getState()
        if (a === 'interact' && s.phase === 'idle' && raceLive.toGrid >= 0 && raceLive.toGrid < 22) raceCommands.start()
        if (a === 'item' && s.phase === 'racing') firePlayerItem()
        if (a === 'reset' && s.phase === 'racing') respawnPlayer()
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  // (dev: the race's insides, for the headless play-tests)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __race: unknown }).__race = {
      rivals,
      run,
      putPlayerAt: (s: number, lat = 0) => {
        const o = { pos: v(), quat: new THREE.Quaternion() }
        poseOnTrack(s, lat, o)
        o.pos.addScaledVector(o.pos.clone().sub(CENTRE).normalize(), 0.6)
        roverControl.teleport?.(o.pos, o.quat)
      },
    }
  }, [rivals, run])
  const respawnPlayer = () => {
    const o = { pos: v(), quat: new THREE.Quaternion() }
    const p = project(rover.current.position, wrapS(run.player.progress))
    poseOnTrack(p.s, 0, o)
    o.pos.addScaledVector(o.pos.clone().sub(CENTRE).normalize(), 0.6)
    roverControl.teleport?.(o.pos, o.quat)
  }

  const fire = (who: number, item: Item, now: number) => {
    const pos = who === PLAYER ? rover.current.position : rivals[who].pos
    const name = FIELD[who].name
    if (item === 'boost') {
      if (who === PLAYER) {
        Object.assign(driveBoost, { top: 4, force: 1.8, until: performance.now() + 2600 })
        sfx('whoosh')
      } else rivals[who].boost = 2.6
      fx.flash(pos, ITEMS.boost.color, 6)
    } else if (item === 'shield') {
      if (who === PLAYER) {
        run.player.shield = 6
        useRace.getState().set({ shieldUntil: performance.now() + 6000 })
        sfx('chime')
      } else rivals[who].shield = 6
    } else if (item === 'mine') {
      const back = v()
      if (who === PLAYER) back.copy(rover.current.forward)
      else {
        at(rivals[who].progress, frame)
        back.copy(frame.t)
      }
      const p = v().copy(pos).addScaledVector(back, -4.5)
      run.mines.push({ pos: p, owner: who, born: now })
      if (run.mines.length > 10) run.mines.shift()
      if (who === PLAYER) sfx('pop')
    } else if (item === 'pulse') {
      fx.flash(pos, ITEMS.pulse.color, 30)
      if (who === PLAYER) sfx('whoosh')
      for (let k = 0; k <= PLAYER; k++) {
        if (k === who) continue
        const q = k === PLAYER ? rover.current.position : rivals[k].pos
        if (q.distanceTo(pos) > 30) continue
        hit(k, `${name}'s EMP pulse`, 1.6)
      }
    }
  }
  const hit = (k: number, by: string, secs: number) => {
    if (k === PLAYER) {
      if (run.player.shield > 0) return useRace.getState().say('Shield held', 'good')
      Object.assign(driveBoost, { slow: 2.2, slowUntil: performance.now() + secs * 1000, until: 0 })
      run.shake = 0.5
      sfx('thud')
      useRace.getState().say(`Hit by ${by}`, 'bad')
      const b = physicsQuery.rover
      if (b) {
        const up = rover.current.frame.up
        const m = b.mass()
        b.applyImpulse({ x: up.x * m * 1.2, y: up.y * m * 1.2, z: up.z * m * 1.2 }, true)
        b.applyTorqueImpulse({ x: up.x * m * 2.5, y: up.y * m * 2.5, z: up.z * m * 2.5 }, true)
      }
    } else {
      const r = rivals[k]
      if (r.shield > 0) return
      r.stall = secs
      r.spin = Math.min(1.2, secs)
    }
  }
  function firePlayerItem() {
    const s = useRace.getState()
    if (!s.item) return
    fire(PLAYER, s.item, raceLive.clock)
    s.set({ item: null })
  }
  useEffect(() => {
    raceCommands.useItem = firePlayerItem
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tmpO = useMemo(() => ({ pos: v(), quat: new THREE.Quaternion() }), [])
  useFrame((_, rawDt) => {
    const st = useRace.getState()
    const photo = usePhoto.getState().on
    const dt = photo ? 0 : Math.min(rawDt, 0.05) // (photo mode stops the race)
    const p = rover.current
    if (!photo && st.phase !== 'idle') raceLive.clock += dt
    const now = raceLive.clock

    // Distance to the grid (for the prompt and the HUD).
    raceLive.toGrid = p.ready ? p.position.distanceTo(run.gridPos) : -1

    // ── Countdown ──
    if (st.phase === 'countdown') {
      const left = Math.ceil(-now)
      if (left !== run.lastCount && left <= 3 && left > 0) {
        run.lastCount = left
        sting('count')
      }
      if (now >= 0) {
        controls.setLock('race', false)
        st.set({ phase: 'racing' })
        sting('go')
      }
    }
    gantry.lights(st.phase, now)
    const racing = st.phase === 'racing' || st.phase === 'finished'

    // ── The player ──
    if (racing && p.ready) {
      if (useOnFoot.getState().onFoot || useAutodrive.getState().on) {
        if (useAutodrive.getState().on) useAutodrive.getState().set(false)
      }
      const pr = project(p.position, run.player.lastS)
      let ds = pr.s - run.player.lastS
      if (ds > TRACK_LENGTH / 2) ds -= TRACK_LENGTH
      if (ds < -TRACK_LENGTH / 2) ds += TRACK_LENGTH
      if (Math.abs(ds) < 25 && pr.dist < HALF_W + 30) run.player.progress += ds
      run.player.lastS = pr.s
      // wrong way, off the road
      run.player.wrong = ds < -0.02 && Math.abs(p.speed) > 2 ? run.player.wrong + dt : Math.max(0, run.player.wrong - dt * 2)
      if (run.player.wrong > 1.2 && run.player.finished === null) {
        run.player.wrong = -2
        st.say('Wrong way', 'bad')
      }
      run.player.off = pr.dist > HALF_W + 25 ? run.player.off + dt : 0
      if (run.player.off > 4 && run.player.finished === null) {
        run.player.off = 0
        st.say('Back on the road', 'info')
        respawnPlayer()
      }
      run.player.shield = Math.max(0, run.player.shield - dt)
      const lap = Math.floor(Math.max(0, run.player.progress) / TRACK_LENGTH) + 1
      if (run.player.finished === null) {
        if (lap !== st.playerLap) {
          if (lap === LAPS && !run.finalLapSaid) {
            run.finalLapSaid = true
            st.say('Final lap', 'good')
            sting('gate')
          } else if (lap <= LAPS) {
            st.say(`Lap ${lap} / ${LAPS}`, 'info')
            sting('gate')
          }
          st.set({ playerLap: lap })
        }
        if (run.player.progress >= LAPS * TRACK_LENGTH) {
          run.player.finished = now
          st.set({ phase: 'finished', playerLap: LAPS + 1 })
          sting('passed')
        }
      }
    }

    // ── The rivals ──
    const playerProg = run.player.progress
    for (const r of rivals) {
      if (racing && !photo) stepRival(r, dt, now)
      poseOnTrack(r.progress, r.lat, tmpO, r.spin > 0 ? Math.sin(r.spin * 14) * 0.9 * r.spin : Math.atan2(r.latV, Math.max(2, r.speed)) * 0.6)
      r.pos.copy(tmpO.pos)
      r.quat.copy(tmpO.quat)
      const m = models[r.i]
      m.root.position.copy(r.pos)
      m.root.quaternion.copy(r.quat)
      r.wheel -= (r.speed * dt) / 0.28
      for (const w of m.wheels) w.rotation.z = r.wheel
      m.shield.visible = r.shield > 0
      const b = bodies.current[r.i]
      if (b) {
        const up = tmpO.pos.clone().sub(CENTRE).normalize()
        const c = tmpO.pos.clone().addScaledVector(up, 0.85)
        b.setNextKinematicTranslation(c)
        b.setNextKinematicRotation(r.quat)
      }
    }
    function stepRival(r: Rival, dt: number, now: number) {
      if (now < r.launch && st.phase === 'racing' && r.progress < 0) return
      if (r.finished !== null) {
        // cool-down lap: cruise
        r.speed += (5 - r.speed) * Math.min(1, dt)
        r.progress += r.speed * dt
        return
      }
      r.stall = Math.max(0, r.stall - dt)
      r.spin = Math.max(0, r.spin - dt)
      r.boost = Math.max(0, r.boost - dt)
      r.shield = Math.max(0, r.shield - dt)
      const skill = RIVALS[r.i].skill
      // corner speed from the curvature ahead (braking distance grows with speed)
      let kMax = 0
      const look = 8 + r.speed * 1.8
      for (let a = 4; a < look; a += 3) kMax = Math.max(kMax, Math.abs(curvature(r.progress + a)))
      const vCorner = Math.sqrt(3.0 / Math.max(kMax, 1e-4))
      // held close to the player
      const gap = playerProg - r.progress
      const band = gap > 15 ? 1 + Math.min(0.12, gap / 500) : gap < -25 ? 1 - Math.min(0.1, -gap / 450) : 1
      let target = Math.min(TOP * skill * band, vCorner) + (r.boost > 0 ? 4 : 0)
      if (r.stall > 0) target = 1.5
      // don't drive through whoever is just ahead in the same lane
      let blockV = Infinity
      let wantLat = RIVALS[r.i].lane - THREE.MathUtils.clamp(curvature(r.progress + 12) * 120, -3.5, 3.5) // (to the inside of the corner)
      const others: { prog: number; lat: number; speed: number }[] = []
      for (const o of rivals) if (o !== r) others.push({ prog: o.progress, lat: o.lat, speed: o.speed })
      const pp = project(p.position, wrapS(playerProg))
      others.push({ prog: playerProg, lat: pp.lat, speed: Math.abs(p.speed) })
      for (const o of others) {
        const ahead = o.prog - r.progress
        if (ahead > 0 && ahead < 11 && Math.abs(o.lat - r.lat) < 2.6) {
          // pass on the side with more room
          const left = o.lat - 3.4,
            right = o.lat + 3.4
          wantLat = Math.abs(left) < Math.abs(right) ? left : right
          if (ahead < 5) blockV = Math.min(blockV, o.speed)
        }
      }
      target = Math.min(target, blockV + 0.3)
      const acc = target > r.speed ? (r.boost > 0 ? 4.5 : 2.4) : -4.5
      r.speed += THREE.MathUtils.clamp(target - r.speed, -4.5 * dt, Math.abs(acc) * dt)
      r.speed = Math.max(0, r.speed)
      wantLat = THREE.MathUtils.clamp(wantLat, -HALF_W + 1.6, HALF_W - 1.6)
      const latA = THREE.MathUtils.clamp((wantLat - r.lat) * 1.8 - r.latV * 2.2, -6, 6)
      r.latV += latA * dt
      r.lat = THREE.MathUtils.clamp(r.lat + r.latV * dt, -HALF_W + 1.2, HALF_W - 1.2)
      r.progress += r.speed * dt
      // power-ups
      if (r.item && now >= r.itemAt) {
        const use =
          r.item === 'shield' ||
          (r.item === 'boost' && kMax < 0.02) ||
          (r.item === 'mine' && others.some((o) => r.progress - o.prog > 3 && r.progress - o.prog < 25)) ||
          (r.item === 'pulse' && others.some((o) => Math.abs(o.prog - r.progress) < 22))
        if (use || now > r.itemAt + 12) {
          fire(r.i, r.item, now)
          r.item = null
        }
      }
      if (r.progress >= LAPS * TRACK_LENGTH) r.finished = now
    }

    // ── Pods, mines ──
    const racers: { k: number; pos: V3 }[] = rivals.map((r) => ({ k: r.i, pos: r.pos }))
    if (p.ready) racers.push({ k: PLAYER, pos: p.position })
    run.pods.forEach((pod, j) => {
      pod.down = Math.max(0, pod.down - dt)
      pods.show(j, pod.pos, pod.down <= 0, now)
      if (!racing || pod.down > 0) return
      for (const { k, pos } of racers) {
        if (pos.distanceTo(pod.pos) > 2.8) continue
        const has = k === PLAYER ? useRace.getState().item : rivals[k].item
        pod.down = POD_RESPAWN
        if (has) break
        const item = pickItem(k)
        if (k === PLAYER) {
          useRace.getState().set({ item })
          sfx('chime')
        } else {
          rivals[k].item = item
          rivals[k].itemAt = now + 0.8 + Math.random() * 3.5
        }
        break
      }
    })
    for (let j = run.mines.length - 1; j >= 0; j--) {
      const m = run.mines[j]
      for (const { k, pos } of racers) {
        if (k === m.owner && now - m.born < 1.5) continue
        if (pos.distanceTo(m.pos) < 2.4) {
          hit(k, `${FIELD[m.owner].name}'s dust mine`, 1.3)
          fx.flash(m.pos, ITEMS.mine.color, 5)
          run.mines.splice(j, 1)
          break
        }
      }
    }
    fx.mines(run.mines, now)
    fx.update(dt)
    fx.shield(p.position, run.player.shield > 0, now)
    if (run.shake > 0) {
      run.shake = Math.max(0, run.shake - dt)
      cinema.shake = Math.max(cinema.shake, run.shake * 0.12)
    }

    // ── Places ──
    raceLive.progress = FIELD.map((_, k) => (k === PLAYER ? run.player.progress : rivals[k].progress))
    if (racing) {
      const fin = (k: number) => (k === PLAYER ? run.player.finished : rivals[k].finished)
      const order: Standing[] = FIELD.map((_, k) => ({ racer: k, lap: Math.min(LAPS, Math.floor(Math.max(0, raceLive.progress[k]) / TRACK_LENGTH)), time: fin(k) }))
      order.sort((a, b) => {
        if (a.time !== null && b.time !== null) return a.time - b.time
        if (a.time !== null) return -1
        if (b.time !== null) return 1
        return raceLive.progress[b.racer] - raceLive.progress[a.racer]
      })
      const key = order.map((o) => `${o.racer}:${o.time !== null ? 'f' : o.lap}`).join(',')
      if (key !== run.lastOrderKey) {
        run.lastOrderKey = key
        st.set({ order, playerPlace: order.findIndex((o) => o.racer === PLAYER) + 1 })
      }
    }
  })

  function pickItem(k: number): Item {
    // the leaders get defensive ones, the back of the field the fast ones
    const place = FIELD.length - raceLive.progress.filter((x) => x < raceLive.progress[k]).length
    const back = place / FIELD.length
    const r = Math.random()
    if (back > 0.6) return r < 0.45 ? 'boost' : r < 0.8 ? 'pulse' : r < 0.9 ? 'shield' : 'mine'
    return r < 0.3 ? 'mine' : r < 0.55 ? 'shield' : r < 0.8 ? 'boost' : 'pulse'
  }

  return (
    <>
      <mesh geometry={road.geometry} material={road.material} receiveShadow renderOrder={-1} />
      <primitive object={pylons} />
      <primitive object={gantry.group} />
      <primitive object={pods.group} />
      <primitive object={fx.group} />
      {models.map((m, i) => (
        <primitive key={i} object={m.root} />
      ))}
      {RIVALS.map((_, i) => (
        <RigidBody
          key={i}
          ref={(b) => {
            bodies.current[i] = b
          }}
          type="kinematicPosition"
          colliders={false}
          position={models[i].root.position.toArray()}
        >
          <CuboidCollider args={[1.75, 0.6, 0.95]} />
        </RigidBody>
      ))}
    </>
  )
}
useGLTF.preload(ROVER_SHADOW_URL)

// ── The road ────────────────────────────────────────────────────────────────────────────────────────────
function buildRoad() {
  const across = 17
  const pos: number[] = [],
    uv: number[] = [],
    curv: number[] = [],
    idx: number[] = []
  const o = { p: v(), t: v(), r: v(), u: v() }
  const q = v()
  for (let i = 0; i <= N; i++) {
    at((i / N) * TRACK_LENGTH, o)
    const k = curvature((i / N) * TRACK_LENGTH)
    for (let j = 0; j < across; j++) {
      const a = (j / (across - 1)) * 2 - 1 // −1 left … 1 right
      q.copy(o.p)
        .addScaledVector(o.r, a * (HALF_W + 0.4))
        .sub(CENTRE)
        .normalize()
      groundAlong(q, 0.035, q, 0.25)
      pos.push(q.x, q.y, q.z)
      uv.push(a, (i / N) * TRACK_LENGTH)
      curv.push(k)
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < across - 1; j++) {
      const a = i * across + j,
        b = a + across
      idx.push(a, a + 1, b, a + 1, b + 1, b) // (facing up: along × right points down)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aCurv', new THREE.Float32BufferAttribute(curv, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  const m = new THREE.MeshStandardMaterial({ color: '#77736c', roughness: 0.93, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCurv;\nvarying vec2 vRoad;\nvarying float vCurv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = uv;\nvCurv = aCurv;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vRoad; varying float vCurv;
float rHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float rNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rHash(i), rHash(i + vec2(1, 0)), f.x), mix(rHash(i + vec2(0, 1)), rHash(i + vec2(1, 1)), f.x), f.y); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float a = vRoad.x, s = vRoad.y, w = abs(a);
  // compacted regolith, darker and smoother on the racing line, tyre-polished bands
  float grit = rNoise(vec2(a * 30.0, s * 1.3)) * 0.5 + rNoise(vec2(a * 90.0, s * 6.0)) * 0.5;
  vec3 col = diffuseColor.rgb * (0.86 + 0.18 * grit);
  col *= 1.0 - 0.12 * smoothstep(0.55, 0.0, abs(a - 0.25 * sign(vCurv))) ;
  // edge lines
  float line = smoothstep(0.9, 0.91, w) * (1.0 - smoothstep(0.935, 0.945, w));
  col = mix(col, vec3(0.92), line * 0.9);
  // kerbs on the corners: red and white blocks past the line
  float corner = smoothstep(0.012, 0.03, abs(vCurv));
  float kerb = smoothstep(0.95, 0.955, w) * corner;
  vec3 kc = mod(floor(s / 1.6), 2.0) < 1.0 ? vec3(0.78, 0.09, 0.08) : vec3(0.93);
  col = mix(col, kc, kerb);
  // the start line, chequered, and the grid boxes behind it
  float sl = step(-1.0, -abs(s - 1.0)) * step(abs(s - 1.0), 1.0);
  float chk = mod(floor(a * 8.0) + floor(s * 1.0), 2.0);
  col = mix(col, vec3(chk * 0.9 + 0.05), sl * step(w, 0.9));
  float sb = ${(TRACK_LENGTH).toFixed(2)} - s; // (the grid is just before the line: the end of the lap)
  float box = 0.0;
  for (int k = 0; k < 5; k++) {
    float d = 8.0 + float(k) * 7.0;
    float side = mod(float(k), 2.0) < 1.0 ? -0.45 : 0.45;
    vec2 q = vec2((a - side) * ${HALF_W.toFixed(1)}, sb - d);
    float edge = max(step(abs(q.x), 1.4) * step(abs(q.y), 2.2) - step(abs(q.x), 1.25) * step(abs(q.y), 2.05), 0.0);
    box = max(box, edge * (1.0 - step(2.05, q.y)) );
  }
  col = mix(col, vec3(0.9), box * 0.85);
  // soft shoulders past the paint
  col = mix(col, diffuseColor.rgb * 0.95, smoothstep(0.975, 1.0, w) * (1.0 - kerb));
  diffuseColor.rgb = col;
}`,
      )
  }
  m.customProgramCacheKey = () => 'race-road-v1'
  return { geometry: g, material: m }
}

// ── Pylons: a marker post every 12 m both sides, lit tips; chevrons on the corners ───────────────────────
function buildPylons() {
  const group = new THREE.Group()
  const every = 12
  const n = Math.floor(TRACK_LENGTH / every)
  const post = new THREE.CylinderGeometry(0.09, 0.14, 1.1, 8).translate(0, 0.55, 0)
  const tip = new THREE.CylinderGeometry(0.11, 0.11, 0.22, 8).translate(0, 1.2, 0)
  const chev = new THREE.BoxGeometry(0.08, 0.7, 1.4).translate(0, 0.9, 0)
  const postM = new THREE.MeshStandardMaterial({ color: '#e8e6e0', roughness: 0.6 })
  const tipM = new THREE.MeshBasicMaterial({ color: 'white', toneMapped: false })
  const chevM = new THREE.MeshStandardMaterial({ color: '#d8301f', roughness: 0.5, emissive: '#4a0a05' })
  const posts = new THREE.InstancedMesh(post, postM, n * 2)
  const tips = new THREE.InstancedMesh(tip, tipM, n * 2)
  const chevs = new THREE.InstancedMesh(chev, chevM, n * 2)
  const o = { p: v(), t: v(), r: v(), u: v() }
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    one = new THREE.Vector3(1, 1, 1),
    d = v(),
    pt = v()
  let c = 0
  const col = new THREE.Color()
  for (let i = 0; i < n; i++) {
    const s = i * every
    at(s, o)
    const k = curvature(s)
    for (const side of [-1, 1]) {
      d.copy(o.p)
        .addScaledVector(o.r, side * (HALF_W + 1.4))
        .sub(CENTRE)
        .normalize()
      groundAlong(d, -0.05, pt)
      const fwd = v().copy(o.t).addScaledVector(d, -o.t.dot(d)).normalize()
      q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, d, v().crossVectors(fwd, d)))
      m.compose(pt, q, one)
      posts.setMatrixAt(c, m)
      tips.setMatrixAt(c, m)
      // chevrons on the outside of a corner
      const outside = Math.abs(k) > 0.02 && Math.sign(k) === side
      chevs.setMatrixAt(c, outside ? m : new THREE.Matrix4().makeScale(0, 0, 0))
      tips.setColorAt(c, side < 0 ? col.setRGB(3.2, 0.5, 0.35) : col.setRGB(0.4, 2.2, 3.2))
      c++
    }
  }
  for (const im of [posts, tips, chevs]) {
    im.count = c
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
  }
  posts.castShadow = true
  group.add(posts, tips, chevs)
  return group
}

// ── The start gantry, with the race lights ───────────────────────────────────────────────────────────────
function buildGantry() {
  const group = new THREE.Group()
  const o = { p: v(), t: v(), r: v(), u: v() }
  at(1, o)
  const up = v().copy(o.p).sub(CENTRE).normalize()
  const fwd = v().copy(o.t).addScaledVector(up, -o.t.dot(up)).normalize()
  const right = v().crossVectors(fwd, up).normalize()
  group.position.copy(o.p)
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, v().crossVectors(right, up)))
  const steel = new THREE.MeshStandardMaterial({ color: '#2a2d33', metalness: 0.6, roughness: 0.45 })
  const white = new THREE.MeshStandardMaterial({ color: '#e9e7e1', roughness: 0.5 })
  const W = HALF_W + 2.2
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.2, 0.6), white)
    leg.position.set(s * W, 3.6, 0)
    leg.castShadow = true
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 1.4), steel)
    foot.position.set(s * W, 0.15, 0)
    group.add(leg, foot)
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 0.6, 1.6, 0.7), steel)
  beam.position.set(0, 7.6, 0)
  beam.castShadow = true
  group.add(beam)
  // the banner: a canvas
  const cv = document.createElement('canvas')
  cv.width = 1024
  cv.height = 128
  const g = cv.getContext('2d')!
  g.fillStyle = '#0d1018'
  g.fillRect(0, 0, 1024, 128)
  for (let i = 0; i < 32; i++) {
    g.fillStyle = i % 2 ? '#f2f2f2' : '#0d1018'
    g.fillRect(i * 32, 0, 32, 14)
    g.fillStyle = i % 2 ? '#0d1018' : '#f2f2f2'
    g.fillRect(i * 32, 114, 32, 14)
  }
  g.fillStyle = '#ffc93a'
  g.font = '900 78px "Big Shoulders Display", Impact, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('MOON RALLY', 512, 66)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const banner = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
  for (const z of [-0.36, 0.36]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 1.4), banner)
    b.position.set(0, 7.6, z)
    if (z < 0) b.rotation.y = Math.PI
    group.add(b)
  }
  // the lights: five pairs on a panel under the beam, facing the grid (−z: behind the line)
  const panel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.9, 0.3), steel)
  panel.position.set(0, 6.35, -0.2)
  group.add(panel)
  const lampGeo = new THREE.CircleGeometry(0.28, 20)
  const lamps: THREE.MeshBasicMaterial[] = []
  for (let i = 0; i < 5; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: '#220808', toneMapped: false })
    lamps.push(mat)
    const l = new THREE.Mesh(lampGeo, mat)
    l.position.set(-2 + i, 6.35, -0.36)
    l.rotation.y = Math.PI
    group.add(l)
  }
  const off = new THREE.Color('#220808'),
    red = new THREE.Color(4, 0.25, 0.15),
    green = new THREE.Color(0.3, 4, 0.8),
    amber = new THREE.Color(3.2, 1.8, 0.3)
  const lights = (phase: string, t: number) => {
    lamps.forEach((m, i) => {
      if (phase === 'countdown') m.color.copy(t + 4 > (i + 1) * 0.75 ? red : off)
      else if (phase === 'racing' && t < 2.5) m.color.copy(green)
      else if (phase === 'idle') m.color.copy(Math.floor(performance.now() / 600) % 5 === i ? amber : off)
      else m.color.copy(off)
    })
  }
  return { group, lights }
}

// ── Power-up pods: spinning crystals in a lit cage ───────────────────────────────────────────────────────
function buildPods() {
  const group = new THREE.Group()
  const n = PODS_AT.length * POD_LATS.length
  const gem = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.7, 0), new THREE.MeshBasicMaterial({ color: 'white', toneMapped: false, transparent: true, opacity: 0.9 }), n)
  const ring = new THREE.InstancedMesh(new THREE.TorusGeometry(1.0, 0.05, 6, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.8), toneMapped: false }), n)
  group.add(gem, ring)
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    sc = v(),
    p = v(),
    col = new THREE.Color()
  const colors = Object.values(ITEMS).map((x) => new THREE.Color(x.color).multiplyScalar(2.4))
  const show = (j: number, at: V3, on: boolean, t: number) => {
    const up = v().copy(at).sub(CENTRE).normalize()
    p.copy(at).addScaledVector(up, 1.4 + Math.sin(t * 2 + j) * 0.15)
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t * 1.8 + j))
    sc.setScalar(on ? 1 : 0.0001)
    m.compose(p, q, sc)
    gem.setMatrixAt(j, m)
    ring.setMatrixAt(j, m.compose(p, q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 + Math.sin(t + j) * 0.4)), sc))
    gem.setColorAt(j, col.copy(colors[(((Math.floor(t * 1.5) + j) % colors.length) + colors.length) % colors.length]))
    if (j === n - 1) {
      gem.instanceMatrix.needsUpdate = ring.instanceMatrix.needsUpdate = true
      if (gem.instanceColor) gem.instanceColor.needsUpdate = true
      gem.computeBoundingSphere()
      ring.computeBoundingSphere()
    }
  }
  return { group, show }
}

// ── Effects: flashes (pulses, boosts), mines, the player's shield ────────────────────────────────────────
function buildFx() {
  const group = new THREE.Group()
  const flashes: { m: THREE.Mesh; life: number; size: number }[] = []
  const sphere = new THREE.SphereGeometry(1, 32, 16)
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 'white', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    mesh.visible = false
    group.add(mesh)
    flashes.push({ m: mesh, life: 0, size: 1 })
  }
  let next = 0
  const flash = (at: V3, color: string, size: number) => {
    const f = flashes[next++ % flashes.length]
    f.m.position.copy(at)
    ;(f.m.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(1.5)
    f.life = 1
    f.size = size
    f.m.visible = true
  }
  const update = (dt: number) => {
    for (const f of flashes) {
      if (f.life <= 0) continue
      f.life = Math.max(0, f.life - dt * 1.8)
      const e = 1 - f.life
      f.m.scale.setScalar(0.5 + f.size * e)
      ;(f.m.material as THREE.MeshBasicMaterial).opacity = f.life * 0.35
      f.m.visible = f.life > 0
    }
  }
  const mineGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.25, 12)
  const mineMat = new THREE.MeshStandardMaterial({ color: '#3a2a12', emissive: new THREE.Color(ITEMS.mine.color), emissiveIntensity: 0.6, roughness: 0.6 })
  const mineMesh = new THREE.InstancedMesh(mineGeo, mineMat, 10)
  mineMesh.count = 0
  group.add(mineMesh)
  const mm = new THREE.Matrix4(),
    mq = new THREE.Quaternion()
  const mines = (list: { pos: V3 }[], t: number) => {
    mineMesh.count = list.length
    list.forEach((m, i) => {
      const up = v().copy(m.pos).sub(CENTRE).normalize()
      mq.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up)
      mm.compose(v().copy(m.pos).addScaledVector(up, 0.12), mq, v().setScalar(1 + 0.08 * Math.sin(t * 8 + i)))
      mineMesh.setMatrixAt(i, mm)
    })
    mineMesh.instanceMatrix.needsUpdate = true
    mineMesh.computeBoundingSphere()
  }
  const bubble = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: new THREE.Color(ITEMS.shield.color).multiplyScalar(1.2), transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  bubble.visible = false
  group.add(bubble)
  const shield = (at: V3, on: boolean, t: number) => {
    bubble.visible = on
    if (!on) return
    const up = v().copy(at).sub(CENTRE).normalize()
    bubble.position.copy(at).addScaledVector(up, 1)
    bubble.scale.setScalar(2.6 + 0.06 * Math.sin(t * 9))
  }
  return { group, flash, update, mines, shield }
}

// ── The rivals' rovers: the game's rover (its light shadow-copy model) in each rival's colour ────────────
function buildRivalModels(scene: THREE.Object3D) {
  scene.updateMatrixWorld(true)
  const wheelOf = new Map<number, number>()
  WHEELS.forEach((w, i) => w.parts.forEach((p) => wheelOf.set(p, i)))
  const byFinish = new Map<Finish, THREE.BufferGeometry[]>()
  const wheelGeo: THREE.BufferGeometry[][] = WHEELS.map(() => [])
  const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert()
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const n = Number(m.name.replace(/\D+/g, ''))
    const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    if (!g.attributes.normal) g.computeVertexNormals()
    const nonIdx = g.index ? g.toNonIndexed() : g
    const w = wheelOf.get(n)
    if (w !== undefined) wheelGeo[w].push(nonIdx)
    else {
      const f = FINISH[n] ?? 'paint'
      const l = byFinish.get(f) ?? []
      l.push(nonIdx)
      byFinish.set(f, l)
    }
  })
  const shared: Partial<Record<Finish, THREE.Material>> = {
    gunmetal: new THREE.MeshStandardMaterial({ color: '#3b3f47', metalness: 0.6, roughness: 0.45 }),
    steel: new THREE.MeshStandardMaterial({ color: '#c3c7cc', metalness: 0.8, roughness: 0.3 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d8a640', metalness: 0.7, roughness: 0.35 }),
    dish: new THREE.MeshStandardMaterial({ color: '#d9dbe0', metalness: 0.3, roughness: 0.4 }),
    suit: new THREE.MeshStandardMaterial({ color: '#eceae4', roughness: 0.8 }),
    helmet: new THREE.MeshStandardMaterial({ color: '#c9a045', metalness: 0.8, roughness: 0.2 }),
    glove: new THREE.MeshStandardMaterial({ color: '#3a3c42', roughness: 0.8 }),
    seat: new THREE.MeshStandardMaterial({ color: '#25272c', roughness: 0.8 }),
    black: new THREE.MeshStandardMaterial({ color: '#18191d', roughness: 0.6 }),
  }
  const tyreM = new THREE.MeshStandardMaterial({ color: '#2a2b2f', metalness: 0.4, roughness: 0.7 })
  const merged = new Map<Finish, THREE.BufferGeometry>()
  for (const [f, list] of byFinish) merged.set(f, mergeGeometries(list, false)!)
  // wheels: centred on their axles (model z across)
  const wheels = wheelGeo.map((list) => {
    const g = mergeGeometries(list, false)!
    g.computeBoundingBox()
    const c = g.boundingBox!.getCenter(v())
    g.translate(-c.x, -c.y, -c.z)
    return { g, c }
  })
  return RIVALS.map((r) => {
    const root = new THREE.Group()
    const model = new THREE.Group()
    model.scale.setScalar(ROVER_SCALE)
    root.add(model)
    const paint = new THREE.MeshStandardMaterial({ color: r.color, metalness: 0.15, roughness: 0.4 })
    for (const [f, g] of merged) {
      const mesh = new THREE.Mesh(g, f === 'paint' ? paint : f === 'tyre' ? tyreM : (shared[f] ?? paint))
      mesh.castShadow = true
      mesh.receiveShadow = true
      model.add(mesh)
    }
    const ws: THREE.Object3D[] = []
    for (const w of wheels) {
      const pivot = new THREE.Group()
      pivot.position.copy(w.c)
      const mesh = new THREE.Mesh(w.g, tyreM)
      mesh.castShadow = true
      pivot.add(mesh)
      model.add(pivot)
      ws.push(pivot)
    }
    // the rival's colour as a glow under it and a light on its mast
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(r.color).multiplyScalar(0.6), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    glow.position.y = 0.08
    root.add(glow)
    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 24, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(ITEMS.shield.color).multiplyScalar(1.2), transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    shield.position.y = 1
    shield.visible = false
    root.add(shield)
    return { root, wheels: ws, shield }
  })
}
