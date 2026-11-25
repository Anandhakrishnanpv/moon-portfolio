import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { controls } from '../../systems/input/controls'
import { useInteraction } from '../../systems/interaction/interaction'
import { useOnFoot } from '../../systems/player/onFoot'
import { useReveal } from '../../stores/reveal'
import { physicsQuery } from '../physics/physicsQuery'
import { roverControl } from '../rover/roverControl'
import type { RoverPose } from '../rover/RoverVehicle'
import { cinema } from '../world/cinema'
import { CENTRE } from '../world/planet'
import { CHAMBERS, RINGS } from './plan'
import { at as nodeAt, nestEdges, nodes } from './nest'
import { chamberFrame, createKitMats } from './kit'
import { chartFrame, hullOf } from './city/cityKit'
import { measure, mergeKids, overHorizon, skipWhenHidden } from './horizon'
import { fieldSpots } from './fieldSpots'
import { dressGroup } from './surface'
import { StaticColliders } from './StaticColliders'
import { gateOpen, useHollow } from './progress'
import { glyphMaterial, inscribe, STONES, WRITTEN } from './glyphs'
import { machines, nearest, useTech, type Machine } from './tech'
import { machineLoops, roomTone, techCue } from './techSound'
import { MACHINE_KEYS } from './machines'
import { speak, speaking, voiceLog, type Voice } from './voices'
import { hollowAudio } from './sound'

/**
 * The builders' technology in the open, and their presence:
 *  - Transit Rings: drive into one, work it (E), and it sets you down at the next (the one past the Rift only
 *    once the bridges are out);
 *  - Gravity Wells: they throw you, gently, over the rooftops;
 *  - Sentinels: they keep their rounds above the ring roads; come near and they stop and look you over;
 *  - the voices (voices.ts): as you come in, in each chamber, and at no time you'd expect.
 * Works every machine in reach, the chambers' too (machines.ts), and keeps their sounds.
 */
const TAU = Math.PI * 2
const V3 = THREE.Vector3
export function FieldTech({ pose }: { pose: React.RefObject<RoverPose> }) {
  const B = useMemo(() => {
    const mats = createKitMats()
    const uT = { value: 0 }
    const root = new THREE.Group()
    const hulls: Float32Array[] = []
    const glow = new THREE.ShaderMaterial({
      uniforms: { uT, uP: { value: 0.4 } },
      vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; varying vec3 vP; void main(){ float r = length(vP.xy) / 3.1; float a = atan(vP.y, vP.x); float s = sin(a * 5.0 + r * 11.0 - uT * 1.6) * 0.5 + 0.5; float v = smoothstep(1.0, 0.75, r) * (0.06 + 0.3 * pow(r, 3.0) + 0.22 * s * r); gl_FragColor = vec4(vec3(0.8, 0.88, 1.0) * v, v); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    })
    const cone = new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 } },
      vertexShader: `varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uP; varying float vY; void main(){ gl_FragColor = vec4(1.0, 0.86, 0.66, (0.16 * smoothstep(-4.4, 0.0, vY)) * uP); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    })
    const text = glyphMaterial(uT, new V3(0.8, 0.88, 1), 40, 0.12)
    const groups: { g: THREE.Group; at: THREE.Vector3; far: number }[] = []
    const stand = (M: THREE.Matrix4, far: number) => {
      const g = new THREE.Group()
      g.applyMatrix4(M)
      root.add(g)
      const at = new V3().setFromMatrixPosition(M)
      groups.push({ g, at, far })
      return g
    }
    const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(geo, m)
      o.position.set(x, y, z)
      g.add(o)
      return o
    }
    const solid = (M: THREE.Matrix4, geo: THREE.BufferGeometry, x: number, y: number, z: number) => hulls.push(hullOf(geo.translate(x, y, z), M))

    // ── Transit Rings ──
    const rings: { m: Machine; M: THREE.Matrix4; name: string; deep: boolean; turn: THREE.Object3D[] }[] = []
    for (const { rho, th, name } of fieldSpots().rings) {
      const at = [rho, th]
      // (facing the middle of its cavern)
      const M0 = chartFrame(at[0], at[1], 0)
      const here = new V3().setFromMatrixPosition(M0)
      let mid = here,
        md = Infinity
      for (const n of nodes) {
        const c = nodeAt(n.rho, n.th)
        if (c.distanceTo(here) < md) {
          md = c.distanceTo(here)
          mid = c
        }
      }
      const to = mid.clone().sub(here).applyMatrix3(new THREE.Matrix3().setFromMatrix4(M0).transpose())
      const M = chartFrame(at[0], at[1], 0, Math.atan2(to.x, to.z))
      const g = stand(M, 190)
      put(g, new THREE.CylinderGeometry(4.6, 5, 0.5, 48), mats.worn, 0, 0.0, 0)
      put(g, new THREE.TorusGeometry(4.5, 0.12, 8, 80).rotateX(Math.PI / 2), mats.gold, 0, 0.26, 0)
      const turn: THREE.Object3D[] = []
      const outer = put(g, new THREE.TorusGeometry(3.7, 0.42, 14, 96), mats.hull, 0, 3.5, 0)
      void outer
      const inner = new THREE.Group()
      inner.position.y = 3.5
      g.add(inner)
      put(inner, new THREE.TorusGeometry(3.2, 0.14, 10, 96), mats.gold)
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU
        const b = put(inner, new THREE.BoxGeometry(0.3, 0.45, 0.5), i % 3 ? mats.dark : mats.gold, Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0)
        b.rotation.z = a
      }
      turn.push(inner)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU
        const b = put(g, new THREE.BoxGeometry(0.8, 0.5, 1.0), mats.dark, Math.cos(a) * 4.05, 3.5 + Math.sin(a) * 4.05, 0)
        b.rotation.z = a
      }
      for (const s of [-1, 1]) {
        put(g, new THREE.CylinderGeometry(0.4, 0.9, 3.4, 6), mats.stone, s * 4.3, 1.5, 0)
        solid(M, new THREE.CylinderGeometry(0.4, 0.9, 3.4, 6), s * 4.3, 1.5, 0)
      }
      const disc = put(g, new THREE.CircleGeometry(3.1, 64), glow, 0, 3.5, 0)
      disc.renderOrder = 3
      const line = `${STONES[rings.length % STONES.length]} `
      const w = new THREE.Mesh(inscribe(line.repeat(2), 0.42, (i, n) => { const a = -(i / n) * TAU; return new THREE.Matrix4().makeRotationZ(a - Math.PI / 2).setPosition(Math.cos(a) * 3.7, 3.5 + Math.sin(a) * 3.7, 0.45) }), text)
      w.renderOrder = 2
      g.add(w)
      const m: Machine = { id: 'ring-' + name, label: `Transit Ring · ${name}`, verb: ['Step through', 'Step through'], pos: new V3().setFromMatrixPosition(M).add(new V3(0, 0, 0)), reach: 7, on: true, power: 0.35, hum: { f: 73, type: 'sine', ratio: 1.498, lfo: 0.4, noise: 0.06, band: 1700 } }
      rings.push({ m, M, name, deep: at[0] > RINGS.rift[0], turn })
    }
    // ── Gravity Wells ──
    const wells: { m: Machine; rings: THREE.Object3D[]; t: number }[] = []
    fieldSpots().wells.forEach(({ rho, th }, i) => {
      const at = [rho, th]
      const M = chartFrame(at[0], at[1], 0)
      const g = stand(M, 130)
      put(g, new THREE.CylinderGeometry(2.8, 3.3, 0.4, 40), mats.worn, 0, 0, 0)
      put(g, new THREE.TorusGeometry(2.6, 0.14, 8, 60).rotateX(Math.PI / 2), mats.gold, 0, 0.2, 0)
      for (let j = 0; j < 4; j++) {
        const a = (j / 4) * TAU + 0.78
        const p = put(g, new THREE.BoxGeometry(0.4, 1.8, 0.7), mats.hull, Math.cos(a) * 3.1, 0.8, Math.sin(a) * 3.1)
        p.rotation.y = -a
        put(g, new THREE.SphereGeometry(0.16, 12, 8), mats.amber, Math.cos(a) * 3.1, 1.85, Math.sin(a) * 3.1)
        solid(M, new THREE.BoxGeometry(0.5, 1.8, 0.5), Math.cos(a) * 3.1, 0.8, Math.sin(a) * 3.1)
      }
      const hoops = [0, 1, 2].map(() => {
        const own = new THREE.Group() // (its own: it rises)
        g.add(own)
        put(own, new THREE.TorusGeometry(2.1, 0.035, 6, 64).rotateX(Math.PI / 2), mats.cyanDim)
        return own
      })
      const m: Machine = { id: 'well-' + i, label: 'Gravity Well', verb: ['Let it lift you', 'Let it lift you'], pos: new V3().setFromMatrixPosition(M), reach: 4.2, on: true, power: 0.25, hum: { f: 58, type: 'triangle', ratio: 1.26, lfo: 0.8, noise: 0.08, band: 500 } }
      wells.push({ m, rings: hoops, t: 99 })
    })
    // ── Sentinels ──
    const sentinels = ['hub0-hub1', 'hub4-larder', 'observatory-medical', 'fallen-shield', 'core-cryo', 'hub0-ai'].map((id, i) => {
      const edge = nestEdges().find((e) => e.id === id)!
      const g = new THREE.Group()
      const body = new THREE.Group()
      g.add(body)
      put(body, new THREE.SphereGeometry(0.6, 28, 18).scale(1, 0.75, 1), mats.hull)
      put(body, new THREE.TorusGeometry(1.15, 0.12, 8, 48).rotateX(Math.PI / 2), mats.gold)
      for (let j = 0; j < 3; j++) {
        const a = (j / 3) * TAU
        const f = put(body, new THREE.BoxGeometry(0.1, 1.5, 0.5), mats.dark, Math.cos(a) * 1.05, -0.5, Math.sin(a) * 1.05)
        f.rotation.y = -a
      }
      const eye = put(g, new THREE.SphereGeometry(0.3, 18, 12), mats.amber, 0, -0.45, 0.35)
      const cm = cone.clone()
      const c = put(g, new THREE.CylinderGeometry(0.2, 1.9, 4.4, 28, 1, true).translate(0, -2.2, 0), cm, 0, -0.4, 0)
      c.renderOrder = 3
      root.add(g)
      return { g, body, eye, cm, edge, s: i * 9, dir: 1, look: 0, wait: 0, seen: 0, lift: 4.4 }
    })
    for (const s of sentinels) mergeKids(s.body)
    for (const r of rings) r.turn.forEach(mergeKids)
    for (const q of groups) {
      mergeKids(q.g)
      skipWhenHidden(q.g)
    }
    dressGroup(root)
    skipWhenHidden(root)
    const reach = groups.map((q) => measure(q.g, 6))
    return { root, reach, hulls, rings, wells, sentinels, groups, mats, uT, owned: [glow, cone, text, ...sentinels.map((s) => s.cm)] as THREE.Material[] }
  }, [])
  useEffect(() => {
    const go = [...B.rings.map((r) => r.m), ...B.wells.map((w) => w.m)]
    for (const m of go) machines.set(m.id, m)
    B.rings.forEach((r, i) => {
      r.m.act = () => {
        const order = B.rings.map((_, k) => B.rings[(i + 1 + k) % B.rings.length])
        const to = order.find((x) => x !== r && (!x.deep || gateOpen('rift-bridges')))
        if (!to || useOnFoot.getState().onFoot) return techCue('denied')
        techCue('warp')
        // (set down before the next ring, facing away from it, toward the plaza's side)
        const p = new V3(0, 1.3, 5.6).applyMatrix4(to.M)
        const up = p.clone().sub(CENTRE).normalize()
        const fw = new V3(0, 0, 1).transformDirection(to.M)
        fw.addScaledVector(up, -fw.dot(up)).normalize()
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fw, up, new V3().crossVectors(fw, up)))
        setTimeout(() => {
          roverControl.teleport?.(p, q)
          useHollow.getState().say('Transit Ring', to.name)
          if (Math.random() < 0.6) setTimeout(() => speak('something came through with you', 'whisper', { near: 1, pan: -0.9 }), 1800)
        }, 1100)
      }
    })
    B.wells.forEach((w) => {
      w.m.act = () => {
        const b = physicsQuery.rover
        if (!b || useOnFoot.getState().onFoot) return techCue('denied')
        techCue('lift')
        w.t = 0
        setTimeout(() => {
          const p = b.translation()
          const up = new V3(p.x, p.y, p.z).sub(CENTRE).normalize()
          const m = b.mass()
          b.applyImpulse({ x: up.x * m * 7.4, y: up.y * m * 7.4, z: up.z * m * 7.4 }, true)
        }, 700)
      }
    })
    if (import.meta.env.DEV) (window as unknown as { __tech?: unknown }).__tech = { machines, useTech, voiceLog, speak, B, audio: hollowAudio }
    return () => {
      for (const m of go) machines.delete(m.id)
      useTech.setState({ near: null })
      for (const m of [...Object.values(B.mats), ...B.owned]) m.dispose()
      B.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    }
  }, [B])
  // ── E ──
  useEffect(
    () =>
      controls.onPress((a) => {
        if (a !== 'interact' || useReveal.getState().stage !== 'done') return
        if (useInteraction.getState().nearby || cinema.inner <= 0) return
        const m = machines.get(useTech.getState().near ?? '')
        if (!m) return
        if (m.act) return m.act()
        m.on = !m.on
        m.onSwitch?.(m.on)
        useTech.setState((s) => ({ tick: s.tick + 1 }))
        const H = useHollow.getState()
        if (m.on && !H.seen.includes('machine:' + m.id)) {
          H.see('machine:' + m.id)
          const n = useHollow.getState().seen.filter((s) => s.startsWith('machine:')).length
          H.say('Machine woken', `${m.label} · ${n} of ${MACHINE_KEYS.length}`)
        }
      }),
    [],
  )
  const st = useRef({ tick: 0, entered: false, opened: false, next: 16, chamber: '', said: new Map<string, number>(), lab: false })
  const rooms = useMemo(() => CHAMBERS.map((c) => ({ c, at: chamberFrame(c).origin.clone() })), [])
  const v = useMemo(() => ({ a: new V3(), b: new V3(), m: new THREE.Matrix4(), q: new THREE.Quaternion() }), [])
  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    B.uT.value = t
    const inside = cinema.inner > 0
    B.root.visible = inside
    const P = pose.current
    const s = st.current
    if (!P.ready) return
    // ── The voices ──
    if (cinema.lab > 0.6 && !s.lab && !inside) {
      s.lab = true
      speak('do not open it', 'whisper', { near: 0.4, pan: 0.8, level: 0.4 })
    }
    if (inside && !s.entered) {
      if (speak('you were expected', 'whisper', { near: 1, pan: -0.95, level: 0.6 })) {
        s.entered = true
        s.next = 7
      }
    }
    if (cinema.innerOpen > 0.6 && !s.opened && !speaking()) {
      if (speak('welcome traveller the sky here is stone', 'choir', { near: 0.25, level: 0.8, over: true })) {
        s.opened = true
        s.next = 14
      }
    }
    if (inside) {
      s.next -= dt
      if (s.next < 0 && !speaking()) {
        s.next = 14 + Math.random() * 22
        const kinds: Voice[] = ['whisper', 'whisper', 'elder', 'chitter', 'choir', 'child', 'machine', 'mimic']
        const all = [...STONES, ...Object.values(WRITTEN), 'behind you', 'we see the small machine', 'it is warm', 'stay', 'look up', 'how many of you are there']
        const near = Math.random() < 0.35 ? 1 : 0.15 + Math.random() * 0.4
        speak(all[Math.floor(Math.random() * all.length)], kinds[Math.floor(Math.random() * kinds.length)], { near, pan: Math.random() * 2 - 1, level: 0.35 + Math.random() * 0.25, backwards: Math.random() < 0.3 })
      }
    }
    // ── Machines: what's in reach, their sound, the room's ──
    s.tick -= dt
    if (s.tick < 0) {
      s.tick = 0.15
      const m = inside && !useOnFoot.getState().onFoot ? nearest(P.position) : null
      const id = m?.id ?? null
      if (id !== useTech.getState().near) useTech.setState({ near: id })
      machineLoops(machines.values(), camera)
      let best: (typeof rooms)[number] | null = null,
        bd = Infinity
      if (inside && cinema.innerOpen > 0.3)
        for (const r of rooms) {
          const d = r.at.distanceTo(camera.position) - r.c.r
          if (d < 14 && d < bd) {
            bd = d
            best = r
          }
        }
      roomTone(best?.c.key ?? null, best?.at ?? null, best ? best.c.r + 16 : 1, camera)
      // (a chamber, entered: its own line, in some voice — not again for two minutes)
      if (best && bd < -3 && s.chamber !== best.c.key) {
        s.chamber = best.c.key
        if (t - (s.said.get(best.c.key) ?? -999) > 120 && !speaking()) {
          s.said.set(best.c.key, t)
          const k = (['whisper', 'elder', 'choir', 'mimic', 'child', 'chitter', 'machine'] as Voice[])[best.c.n % 7]
          speak(WRITTEN[best.c.key], k, { near: 0.55, pan: Math.random() * 2 - 1, level: 0.5 })
          s.next = Math.max(s.next, 12)
        }
      } else if (!best || bd > 0) s.chamber = ''
    }
    if (!inside) return
    for (const [i, g] of B.groups.entries()) {
      const r = B.reach[i]
      g.g.visible = g.at.distanceTo(camera.position) < g.far && !(r && overHorizon(camera.position, r))
    }
    // ── Rings and wells ──
    for (const r of B.rings) {
      const near = r.m.pos.distanceTo(P.position) < 16 ? 1 : 0
      r.m.power += ((near ? 1 : 0.35) - r.m.power) * Math.min(1, dt * 1.5)
      r.turn[0].rotation.z += dt * (0.12 + 1.5 * (r.m.power - 0.35))
    }
    for (const w of B.wells) {
      w.t += dt
      const burst = w.t < 2 ? 3.5 : 1
      w.rings.forEach((h, i) => {
        const u = (t * 0.35 * burst + i / 3) % 1
        h.position.y = 0.3 + u * (w.t < 2 ? 8 : 2.6)
        h.scale.setScalar(1 - u * 0.5)
      })
      w.m.power += ((w.t < 2 ? 1 : 0.25) - w.m.power) * Math.min(1, dt * 3)
    }
    // ── Sentinels ──
    for (const q of B.sentinels) {
      const len = q.edge.pts.length - 1
      if (q.look <= 0) {
        q.s += (q.dir * 3.2 * dt) / 2.4
        if (q.s > len - 4) q.dir = -1
        if (q.s < 4) q.dir = 1
      }
      const si = Math.min(len - 1, Math.max(0, Math.floor(q.s)))
      const Pa = q.edge.pts[si],
        Pb = q.edge.pts[si + 1]
      v.a.copy(Pa.p).lerp(Pb.p, q.s - si).addScaledVector(Pa.up, q.lift + Math.sin(t * 0.8) * 0.3)
      const up = v.b.copy(v.a).sub(CENTRE).normalize()
      const d = v.a.distanceTo(P.position)
      q.wait -= dt
      if (d < 22 && q.look <= 0 && q.wait < 0) {
        q.look = 6
        q.wait = 35
        techCue('scan', 0, 0.8)
        if (!speaking()) setTimeout(() => speak(['count it', 'one of them', 'it is not on the list', 'let it pass'][Math.floor(Math.random() * 4)], 'machine', { near: 0.6, level: 0.45 }), 1300)
      }
      q.look = Math.max(0, q.look - dt)
      q.seen += ((q.look > 0 ? 1 : 0) - q.seen) * Math.min(1, dt * 3)
      // its beam: straight down on its rounds, tilted to you when it looks
      const aim = P.position.clone().sub(v.a).normalize().negate()
      const y = up.clone().lerp(aim, q.seen).normalize()
      const f = Pb.p.clone().sub(Pa.p).multiplyScalar(q.dir)
      f.addScaledVector(y, -f.dot(y)).normalize()
      v.m.makeBasis(new V3().crossVectors(y, f), y, f)
      v.q.setFromRotationMatrix(v.m)
      q.g.position.copy(v.a)
      q.g.quaternion.slerp(v.q, Math.min(1, dt * 3))
      q.body.rotation.y = t * (0.6 + q.seen * 5)
      q.cm.uniforms.uP.value = 0.35 + q.seen * (0.9 + 0.3 * Math.sin(t * 12))
      q.g.visible = v.a.distanceTo(camera.position) < 150
    }
  })
  return (
    <>
      <primitive object={B.root} />
      <StaticColliders hulls={B.hulls} />
    </>
  )
}
