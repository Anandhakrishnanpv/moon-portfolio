import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BEAT, SONG } from '../../systems/audio/partySong'
import { partyTime, PARTY_LENGTH, useParty } from '../../systems/party/party'
import { frameAt, frameQuaternion, groundPoint } from '../world/planet'
import type { RoverPose } from '../rover/pose'

/**
 * The alien party (systems/party/party.ts): ten of the moon's locals pop up out of the ground in an arc in front
 * of the rover, facing it, and belly dance to the festival song (systems/audio/partySong.ts), in time with it:
 *
 *   0–1.5 s  pop up (the gong)          ·  1–9   hip sways, snake arms   ·  9–13  shimmy, the coin belts jingle
 *   13–17    turn round, wiggle bums     ·  17–23 spins and belly rolls — number 4 falls over and gets up dizzy
 *   23–29    a Mexican wave              ·  29–31 one big slow moon jump, confetti, fireworks
 *   31–33    a bow and a wave            ·  33–34 back into the ground
 *
 * Red lanterns rise behind them all the while. The aliens are an original design: round bellies, three eyes (the
 * middle one bigger), glowing antennae, a flared skirt and a hip scarf hung with gold coins. Built from shared
 * primitives; no lights are added (that would recompile every material in the world) — the glow is emissive.
 */
const N = 10
const SKINS = ['#8fd14f', '#5cc9a7', '#b5e35a', '#7ac4e8', '#c3e06a']
const SCARVES = ['#d23c7a', '#7b3fd1', '#e0662b', '#2a8fd6', '#d6a02a']
const FALLER = 3 // (number 4)
const LANTERNS = 9

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
/** 0 outside [a, b], 1 inside, eased over `f` s at each end. */
const within = (t: number, a: number, b: number, f = 0.35) => smooth(a - f, a, t) * (1 - smooth(b - f, b, t))
const backOut = (x: number) => {
  const c = 2.2
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2)
}

interface Alien {
  root: THREE.Group
  dancer: THREE.Group
  hips: THREE.Group
  belly: THREE.Mesh
  belt: THREE.Group
  chest: THREE.Group
  head: THREE.Group
  eyes: THREE.Group
  sl: THREE.Group
  sr: THREE.Group
  el: THREE.Group
  er: THREE.Group
  al: THREE.Group
  ar: THREE.Group
  legL: THREE.Group
  legR: THREE.Group
}

function useKit() {
  return useMemo(() => {
    const sphere = new THREE.SphereGeometry(1, 28, 18)
    const limb = new THREE.CapsuleGeometry(1, 1, 4, 12)
    const torus = new THREE.TorusGeometry(1, 0.12, 10, 40)
    const smile = new THREE.TorusGeometry(0.08, 0.018, 8, 20, Math.PI)
    const stalk = new THREE.CylinderGeometry(0.012, 0.016, 0.3, 6)
    const skirt = new THREE.CylinderGeometry(0.34, 0.56, 0.46, 28, 1, true)
    // the coin belt: fourteen little coins round the hip scarf, merged into one mesh
    const coins = mergeGeometries(
      Array.from({ length: 14 }, (_, k) => {
        const a = (k / 14) * Math.PI * 2
        const g = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 14)
        g.rotateX(Math.PI / 2)
        g.rotateY(a)
        g.translate(Math.sin(a) * 0.4, -0.05 - (k % 2) * 0.035, Math.cos(a) * 0.4)
        return g
      }),
    )
    const std = (c: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o })
    const skins = SKINS.map((c) => std(c, { emissive: c, emissiveIntensity: 0.18 }))
    const scarves = SCARVES.map((c) => std(c, { roughness: 0.45, emissive: c, emissiveIntensity: 0.12 }))
    const skirts = SCARVES.map((c) => std(c, { transparent: true, opacity: 0.72, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.15, depthWrite: false }))
    const gold = std('#e4ac4c', { metalness: 0.85, roughness: 0.3, emissive: '#6b4a10', emissiveIntensity: 0.35 })
    const white = std('#f6f7f2', { roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.08 })
    const black = std('#101014', { roughness: 0.2 })
    const mouth = std('#3a1020', { roughness: 0.6 })
    const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.6, 0.28), toneMapped: false })
    const lantern = std('#c8102e', { emissive: '#ff3a12', emissiveIntensity: 1.4, roughness: 0.7 })
    return { sphere, limb, torus, smile, stalk, skirt, coins, skins, scarves, skirts, gold, white, black, mouth, bulb, lantern }
  }, [])
}
type Kit = ReturnType<typeof useKit>

function mesh(g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number], s: [number, number, number] | number = 1, r?: [number, number, number]) {
  const o = new THREE.Mesh(g, m)
  o.position.set(...p)
  if (typeof s === 'number') o.scale.setScalar(s)
  else o.scale.set(...s)
  if (r) o.rotation.set(...r)
  return o
}
function group(p: [number, number, number] = [0, 0, 0], ...kids: THREE.Object3D[]) {
  const g = new THREE.Group()
  g.position.set(...p)
  if (kids.length) g.add(...kids)
  return g
}

function makeAlien(k: Kit, i: number): Alien {
  const skin = k.skins[i % k.skins.length]
  const scarf = k.scarves[(i * 3) % k.scarves.length]
  const skirtM = k.skirts[(i * 3) % k.skirts.length]
  const arm = (side: 1 | -1) => {
    const elbow = group([0, -0.38, 0], mesh(k.limb, skin, [0, -0.16, 0], [0.05, 0.14, 0.05]), mesh(k.sphere, skin, [0, -0.35, 0], 0.075), mesh(k.torus, k.gold, [0, -0.26, 0], [0.055, 0.055, 0.12], [Math.PI / 2, 0, 0]))
    const shoulder = group([0.25 * side, 0.12, 0], mesh(k.limb, skin, [0, -0.19, 0], [0.055, 0.15, 0.055]), elbow)
    return { shoulder, elbow }
  }
  const L = arm(-1)
  const R = arm(1)
  const antenna = (side: 1 | -1) => group([0.12 * side, 0.46, 0], mesh(k.stalk, skin, [0, 0.15, 0]), mesh(k.sphere, k.bulb, [0, 0.31, 0], 0.05))
  const al = antenna(-1)
  const ar = antenna(1)
  al.rotation.z = 0.35
  ar.rotation.z = -0.35
  const eye = (x: number, y: number, r: number) => group([x, y, 0.26], mesh(k.sphere, k.white, [0, 0, 0], r), mesh(k.sphere, k.black, [0, 0, r * 0.75], r * 0.45))
  const eyes = group([0, 0, 0], eye(0, 0.29, 0.1), eye(-0.15, 0.19, 0.07), eye(0.15, 0.19, 0.07))
  const head = group(
    [0, 0.3, 0],
    mesh(k.sphere, skin, [0, 0.2, 0], [0.36, 0.32, 0.32]),
    eyes,
    mesh(k.smile, k.mouth, [0, 0.07, 0.29], 1, [0, 0, Math.PI]),
    mesh(k.torus, k.gold, [0, 0.33, 0], [0.33, 0.33, 0.25], [Math.PI / 2 - 0.15, 0, 0]),
    al,
    ar,
  )
  const chest = group(
    [0, 0.62, 0],
    mesh(k.sphere, skin, [0, 0.06, 0], [0.26, 0.24, 0.22]),
    mesh(k.torus, k.gold, [0, 0.16, 0.02], [0.19, 0.19, 0.2], [Math.PI / 2 - 0.3, 0, 0]),
    L.shoulder,
    R.shoulder,
    head,
  )
  const belt = group([0, 0.12, 0], mesh(k.torus, scarf, [0, 0, 0], [0.38, 0.38, 0.4], [Math.PI / 2, 0, 0]), mesh(k.coins, k.gold, [0, 0, 0]))
  const belly = mesh(k.sphere, skin, [0, 0.3, 0], [0.4, 0.38, 0.36])
  const hips = group([0, 0.5, 0], belly, mesh(k.sphere, k.mouth, [0, 0.3, 0.355], 0.03), belt, mesh(k.skirt, skirtM, [0, -0.14, 0]), chest)
  const leg = (side: 1 | -1) => group([0.13 * side, 0.5, 0], mesh(k.limb, skin, [0, -0.25, 0], [0.09, 0.17, 0.09]), mesh(k.sphere, skin, [0, -0.46, 0.05], [0.12, 0.06, 0.18]))
  const legL = leg(-1)
  const legR = leg(1)
  const dancer = group([0, 0, 0], legL, legR, hips)
  const root = group([0, 0, 0], dancer)
  root.scale.setScalar(1.3) // (a head taller than the rover's deck)
  root.traverse((o) => {
    o.frustumCulled = false
  })
  return { root, dancer, hips, belly, belt, chest, head, eyes, sl: L.shoulder, sr: R.shoulder, el: L.elbow, er: R.elbow, al, ar, legL, legR }
}

/** Where everything is, fixed when the party starts: a frame on the ground ahead of the rover. */
function useStage(rover: React.RefObject<RoverPose>) {
  return useMemo(() => {
    const r = rover.current!
    const P = r.position.clone()
    const C = groundPoint(P.clone().addScaledVector(r.forward, 8))
    const q = frameQuaternion(frameAt(C))
    const qi = q.clone().invert()
    const local = (w: THREE.Vector3) => w.clone().sub(C).applyQuaternion(qi)
    const roverL = local(P)
    const fwd = r.forward.clone().applyQuaternion(qi).setY(0).normalize()
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize()
    // the ground under a local point, as a local height
    const ground = (x: number, z: number) => local(groundPoint(new THREE.Vector3(x, 0, z).applyQuaternion(q).add(C))).y
    const spots = Array.from({ length: N }, (_, i) => {
      const a = THREE.MathUtils.degToRad(-48 + (i * 96) / (N - 1))
      const d = i % 2 ? 9.4 : 7.2
      const x = roverL.x + fwd.x * Math.cos(a) * d + right.x * Math.sin(a) * d
      const z = roverL.z + fwd.z * Math.cos(a) * d + right.z * Math.sin(a) * d
      const yaw = Math.atan2(roverL.x - x, roverL.z - z) // (+z faces the rover)
      return { x, y: ground(x, z), z, yaw }
    })
    const lanterns = Array.from({ length: LANTERNS }, (_, i) => {
      const a = THREE.MathUtils.degToRad(-60 + (i * 120) / (LANTERNS - 1))
      const d = 12 + (i % 3) * 1.6
      const x = roverL.x + fwd.x * Math.cos(a) * d + right.x * Math.sin(a) * d
      const z = roverL.z + fwd.z * Math.cos(a) * d + right.z * Math.sin(a) * d
      return { x, y: ground(x, z), z, at: 1.2 + i * 0.9 + (i % 2) * 0.4, sway: i * 1.7 }
    })
    return { C, q, spots, lanterns, fwd, right, roverL }
  }, [rover])
}

const CONFETTI = 1400
const COLORS = ['#e4ac4c', '#d23c7a', '#ff3a12', '#7ac4e8', '#b5e35a', '#ffffff', '#c8102e', '#ffd27a']
const G = -1.62 // m/s², the moon's

function Party({ rover }: { rover: React.RefObject<RoverPose> }) {
  const kit = useKit()
  const stage = useStage(rover)
  const aliens = useMemo(() => Array.from({ length: N }, (_, i) => makeAlien(kit, i)), [kit])
  const lanterns = useMemo(
    () =>
      stage.lanterns.map(() =>
        group(
          [0, 0, 0],
          mesh(kit.sphere, kit.lantern, [0, 0, 0], [0.42, 0.52, 0.42]),
          mesh(kit.torus, kit.gold, [0, 0.47, 0], [0.18, 0.18, 0.3], [Math.PI / 2, 0, 0]),
          mesh(kit.torus, kit.gold, [0, -0.47, 0], [0.18, 0.18, 0.3], [Math.PI / 2, 0, 0]),
          mesh(kit.stalk, kit.gold, [0, -0.7, 0], [2, 1, 2]),
        ),
      ),
    [kit, stage],
  )
  // Confetti (squares, so it reads as paper) from two bursts: at the start and at the big jump. Each piece's path
  // is worked out from its launch, in the moon's gravity.
  const confetti = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(CONFETTI * 3), 3))
    const col = new THREE.Color()
    const colors: number[] = []
    const launch = Array.from({ length: CONFETTI }, (_, k) => {
      col.set(COLORS[k % COLORS.length])
      colors.push(col.r, col.g, col.b)
      const s = stage.spots[k % N]
      const first = k < CONFETTI * 0.35
      const a = Math.random() * Math.PI * 2
      const out = 0.6 + Math.random() * 2.2
      return {
        at: first ? 0.5 + Math.random() * 0.4 : SONG.finale + 0.6 + Math.random() * 0.8,
        o: [s.x, s.y + 2.2, s.z],
        v: [Math.cos(a) * out, 3.5 + Math.random() * 4.5, Math.sin(a) * out],
        flutter: Math.random() * 6,
      }
    })
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return { geo, launch }
  }, [stage])
  // Fireworks over the party in the finale: bursts of gold and red.
  const bursts = useMemo(
    () =>
      [0, 0.6, 1.2, 1.8, 2.5, 3.1].map((d, b) => {
        const n = 160
        const dirs = Array.from({ length: n }, () => new THREE.Vector3().randomDirection())
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3))
        const side = (b % 3) - 1
        const c = new THREE.Vector3(stage.roverL.x, 0, stage.roverL.z)
          .addScaledVector(stage.fwd, 16 + (b % 2) * 4)
          .addScaledVector(stage.right, side * 8)
          .setY(14 + (b % 3) * 3)
        return { at: SONG.finale + d, dirs, geo, c, color: b % 2 ? '#ff4a2a' : '#ffd27a', speed: 6 + (b % 3) }
      }),
    [stage],
  )
  const burstRefs = useRef<(THREE.Object3D | null)[]>([])

  useFrame(() => {
    const t = partyTime()
    if (t > PARTY_LENGTH) {
      useParty.getState().stop()
      return
    }
    const b = (t - SONG.a) / BEAT // beats into the tune
    const sway = Math.sin(b * Math.PI)
    aliens.forEach((A, i) => {
      const s = stage.spots[i]
      A.root.position.set(s.x, s.y, s.z)
      A.root.rotation.y = s.yaw
      const ph = i * 0.37 // (each a little their own)
      // pop up, and back down at the end
      const pin = backOut(clamp01((t - i * 0.08) / 0.7))
      const pout = Math.pow(clamp01((t - 33.2 - i * 0.06) / 0.55), 2)
      let y = -2.3 * (1 - pin) - 2.5 * pout
      let rotY = 0
      let rotX = 0
      // the base pose: arms a little out, elbows bent
      let sl = -0.35,
        sr = 0.35,
        el = 0.5,
        er = -0.5
      let hipsZ = 0,
        hipsX = 0,
        hipsTilt = 0,
        chestZ = 0,
        chestY = 0,
        headX = 0,
        headY = 0,
        headZ = 0,
        beltY = 0,
        bellyS = 1,
        bellyZ = 0,
        legKick = 0

      // 1–9 and 23–29: hip sways, snake arms overhead
      const w1 = within(t, 1.2, 9) + within(t, 23, 29) * 0.7
      hipsZ += 0.24 * sway * w1
      hipsX += 0.09 * sway * w1
      chestZ += -0.3 * sway * w1
      headX += 0.07 * Math.sin(b * Math.PI + Math.PI / 2) * w1
      const up1 = within(t, 1.2, 9)
      sl += (-2.45 - 0.15 * Math.sin(b * Math.PI + ph) + 0.35) * up1
      sr += (2.45 + 0.15 * Math.sin(b * Math.PI + ph) - 0.35) * up1
      el += (-1.4 - 0.45 * Math.sin(b * Math.PI + ph)) * up1
      er += (1.4 + 0.45 * Math.sin(b * Math.PI + ph + 1)) * up1
      // 9–13: the shimmy
      const w2 = within(t, 9, 13, 0.25)
      hipsX += 0.035 * Math.sin(t * 38) * w2
      beltY += 0.3 * Math.sin(t * 38) * w2
      chestY += 0.12 * Math.sin(t * 30) * w2
      bellyS += 0.07 * Math.sin(t * 19) * w2
      sl += (-1.5 + 0.35) * w2
      sr += (1.5 - 0.35) * w2
      el += 0.35 * Math.sin(b * Math.PI * 2) * w2
      er += -0.35 * Math.sin(b * Math.PI * 2) * w2
      // 13–17: turn round, lean, wiggle, look back over a shoulder
      const turn = smooth(13, 13.5, t) * (1 - smooth(16.4, 17, t))
      rotY += Math.PI * turn
      const w3 = within(t, 13.4, 16.6, 0.2)
      rotX += 0.32 * w3
      hipsZ += 0.38 * Math.sin(t * 12 + ph) * w3
      hipsX += 0.11 * Math.sin(t * 12 + ph) * w3
      headY += 1.1 * smooth(14.2, 14.5, t) * (1 - smooth(15.4, 15.7, t)) * (i % 2 ? 1 : -1)
      sl += -0.9 * w3
      sr += 0.9 * w3
      el += 1.2 * Math.sin(t * 6) * w3
      // 17–23: spins and belly rolls
      const w4 = within(t, 17, 23)
      const spin = Math.max(0, t - 17) / 2 // a turn every 2 s, eased within it
      const sp = Math.floor(spin) + smooth(0, 0.55, spin % 1)
      rotY += Math.PI * 2 * sp * w4
      bellyZ += 0.06 * Math.sin(b * Math.PI) * w4
      bellyS += 0.05 * Math.sin(b * Math.PI + 1) * w4
      hipsTilt += 0.16 * Math.sin(b * Math.PI) * w4
      sl += (-2.45 + 0.35) * w4
      sr += (2.45 - 0.35) * w4
      el += -1.4 * w4
      er += 1.4 * w4
      // 23–29: the Mexican wave, left to right
      const w5 = within(t, 23, 29)
      const wave = Math.max(0, Math.sin((t - 23) * Math.PI * 0.9 - i * 0.55))
      sl += (-2.4 * wave + 0) * w5
      sr += (2.4 * wave) * w5
      y += 0.35 * wave * w5
      // 29–31: one big slow moon jump with a spin, then ta-da
      const j = clamp01((t - SONG.finale - 0.05 * i) / 1.6)
      const jumping = j > 0 && j < 1
      y += 1.7 * 4 * j * (1 - j)
      if (jumping) rotY += Math.PI * 2 * smooth(0.1, 0.9, j)
      const w6 = within(t, SONG.finale, SONG.finale + 2.6, 0.2)
      sl += (-2.7 + 0.35) * w6 * (jumping ? 1 : 0.55)
      sr += (2.7 - 0.35) * w6 * (jumping ? 1 : 0.55)
      legKick += jumping ? 0.5 * Math.sin(j * Math.PI) : 0
      // 31.3–33.2: a bow, then a wave
      const bow = smooth(31.3, 31.8, t) * (1 - smooth(32.3, 32.7, t))
      rotX += 0.75 * bow
      el += 1.4 * bow
      const w7 = within(t, 32.5, 33.4, 0.2)
      sr += (2.6 - 0.35) * w7
      er += 0.7 * Math.sin(t * 14 + ph) * w7

      // number 4 falls over in the spins, kicks, and gets up dizzy
      let lie = 0
      if (i === FALLER) {
        lie = smooth(19.4, 19.75, t) * (1 - smooth(21.6, 22.1, t))
        rotX += -Math.PI / 2 * lie
        legKick += 0.7 * Math.sin(t * 16) * within(t, 19.8, 21.6, 0.1)
        const dizzy = within(t, 22.1, 24, 0.2)
        headZ += 0.35 * Math.sin(t * 9) * dizzy
        headX += 0.06 * Math.cos(t * 9) * dizzy
        rotY = rotY * (1 - lie)
      }

      A.dancer.position.y = y + 0.38 * lie
      A.dancer.rotation.set(rotX, rotY, 0)
      A.hips.position.x = hipsX
      A.hips.rotation.set(hipsTilt, 0, hipsZ)
      A.chest.rotation.set(0, chestY, chestZ)
      A.head.position.x = headX
      A.head.rotation.set(0, headY, headZ)
      A.belt.rotation.y = beltY
      A.belly.scale.set(0.4 * (2 - bellyS) ** 0.5, 0.38 * bellyS, 0.36 * bellyS)
      A.belly.position.z = bellyZ
      A.sl.rotation.z = sl
      A.sr.rotation.z = sr
      A.el.rotation.z = el
      A.er.rotation.z = er
      A.legL.rotation.x = legKick
      A.legR.rotation.x = -legKick
      // antennae wobble behind the beat; eyes blink now and then
      A.al.rotation.z = 0.35 + 0.25 * Math.sin(t * 9 + ph) + (i === FALLER ? 2 * within(t, 22.1, 24) * Math.sin(t * 20) : 0)
      A.ar.rotation.z = -0.35 + 0.25 * Math.sin(t * 9 + ph + 1)
      A.eyes.scale.y = (t * 0.7 + ph) % 3 < 0.08 ? 0.15 : 1
    })

    // lanterns: up and away, swaying
    stage.lanterns.forEach((l, i) => {
      const L = lanterns[i]
      const age = Math.max(0, t - l.at)
      L.visible = t > l.at
      L.position.set(l.x + 0.4 * Math.sin(age * 0.9 + l.sway), l.y + 0.6 + age * 0.75, l.z + 0.3 * Math.cos(age * 0.7 + l.sway))
      L.rotation.z = 0.12 * Math.sin(age * 1.3 + l.sway)
      L.scale.setScalar(Math.min(1, age * 2))
    })

    // confetti
    const pos = confetti.geo.attributes.position as THREE.BufferAttribute
    confetti.launch.forEach((c, k) => {
      const a = t - c.at
      if (a < 0 || a > 9) {
        pos.setXYZ(k, 0, -50, 0)
        return
      }
      // (slowed by its own flutter: paper in no air falls like a stone, but it's a party)
      const drag = 1 / (1 + a * 0.35)
      const yv = c.o[1] + c.v[1] * a * drag + 0.5 * G * 0.45 * a * a
      pos.setXYZ(k, c.o[0] + c.v[0] * a * drag + 0.25 * Math.sin(a * 3 + c.flutter), Math.max(c.o[1] - 2.2 + 0.03, yv), c.o[2] + c.v[2] * a * drag)
    })
    pos.needsUpdate = true

    // fireworks
    bursts.forEach((B, k) => {
      const P = burstRefs.current[k]
      if (!P) return
      const a = t - B.at
      P.visible = a > 0 && a < 2.6
      if (!P.visible) return
      const p = B.geo.attributes.position as THREE.BufferAttribute
      const r = B.speed * (1 - Math.exp(-a * 2.2))
      B.dirs.forEach((d, n) => p.setXYZ(n, B.c.x + d.x * r, B.c.y + d.y * r + 0.5 * G * a * a * 0.6, B.c.z + d.z * r))
      p.needsUpdate = true
      ;((P as THREE.Points).material as THREE.PointsMaterial).opacity = 1 - a / 2.6
    })
  })

  return (
    <group position={stage.C} quaternion={stage.q}>
      {aliens.map((A, i) => (
        <primitive key={i} object={A.root} />
      ))}
      {lanterns.map((L, i) => (
        <primitive key={`l${i}`} object={L} />
      ))}
      <points geometry={confetti.geo} frustumCulled={false}>
        <pointsMaterial vertexColors size={0.13} sizeAttenuation depthWrite={false} />
      </points>
      {bursts.map((B, k) => (
        <points
          key={k}
          ref={(p) => {
            burstRefs.current[k] = p
          }}
          geometry={B.geo}
          visible={false}
          frustumCulled={false}
        >
          <pointsMaterial color={B.color} size={0.35} sizeAttenuation transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </points>
      ))}
    </group>
  )
}

/** Mounted with the world; shows a party while one is on (each a fresh one). */
export function AlienParty({ rover }: { rover: React.RefObject<RoverPose> }) {
  const on = useParty((s) => s.on)
  const run = useParty((s) => s.run)
  if (!on || !rover.current?.ready) return null
  return <Party key={run} rover={rover} />
}
