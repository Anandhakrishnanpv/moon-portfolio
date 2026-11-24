import * as THREE from 'three'
import type { Kit } from './kit'
import { glyphMaterial, inscribe, WRITTEN } from './glyphs'
import { paletteAt } from './surface'
import { machines, type Hum, type Machine } from './tech'
import { speak, type Voice } from './voices'
import { techCue } from './techSound'

/**
 * One working machine in every chamber, beside the way in: a plinth with a console and its own apparatus. E
 * starts it and stops it; each does what its chamber is for. What is projected is drawn in the district's own
 * lamplight (dim, translucent: not neon).
 */
const TAU = Math.PI * 2
type Run = (t: number, dt: number, p: number) => void
type B = {
  k: Kit
  g: THREE.Group
  /** a projected part */
  h: (geo: THREE.BufferGeometry, x?: number, y?: number, z?: number, into?: THREE.Object3D) => THREE.Mesh
  /** a solid part */
  s: (geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, into?: THREE.Object3D) => THREE.Mesh
  pts: (n: number, put: (i: number, r: () => number) => [number, number, number], size?: number) => THREE.Points
  line: (n: number) => { l: THREE.Line; set: (i: number, x: number, y: number, z: number) => void; done: () => void }
}
type Def = { label: string; verb: [string, string]; hum: Hum; voice: Voice; build: (b: B) => Run }
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const sph = (r: number, n = 28) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7))
const tor = (r: number, t: number, n = 64) => new THREE.TorusGeometry(r, t, 8, n)
const cyl = (a: number, b: number, h: number, n = 24, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open)
const group = (g: THREE.Group, y = 0) => {
  const o = new THREE.Group()
  o.position.y = y
  g.add(o)
  return o
}
const hum = (f: number, type: OscillatorType, ratio: number, lfo: number, noise: number, band: number): Hum => ({ f, type, ratio, lfo, noise, band })
const ease = (x: number) => x * x * (3 - 2 * x)

const DEFS: Record<string, Def> = {
  command: {
    label: 'Helm of the Moon', verb: ['Wake the helm', 'Release the helm'], hum: hum(65, 'triangle', 1.5, 0.3, 0.05, 900), voice: 'elder',
    build: ({ g, h, line }) => {
      const sys = group(g, 2.6)
      const moon = h(sph(0.55), 0, 0, 0, sys)
      const earth = h(sph(0.9), 0, 0, 0, sys)
      const rings = [0, 1, 2].map((i) => h(tor(1.1 + i * 0.35, 0.018), 0, 0, 0, sys))
      const tr = line(40)
      sys.add(tr.l)
      return (t, _d, p) => {
        sys.scale.setScalar(0.05 + 0.95 * ease(p))
        moon.position.set(Math.cos(t * 0.4) * 1.6, Math.sin(t * 0.8) * 0.2, Math.sin(t * 0.4) * 1.6)
        moon.rotation.y = t
        earth.rotation.y = t * 0.2
        rings.forEach((r, i) => r.rotation.set(1.57 + 0.4 * Math.sin(t * 0.5 + i), t * (0.2 + i * 0.1), 0))
        for (let i = 0; i < 40; i++) {
          const a = t * 0.4 - i * 0.07
          tr.set(i, Math.cos(a) * (1.6 + i * 0.02), Math.sin(a * 2) * 0.2 + i * 0.015, Math.sin(a) * (1.6 + i * 0.02))
        }
        tr.done()
      }
    },
  },
  navigation: {
    label: 'Course Plotter', verb: ['Plot the course', 'Clear the course'], hum: hum(247, 'sine', 1.335, 0.2, 0.03, 3000), voice: 'child',
    build: ({ g, h, pts, line }) => {
      const sys = group(g, 2.7)
      const P: [number, number, number][] = []
      const st = pts(90, (_i, r) => {
        const v: [number, number, number] = [(r() - 0.5) * 3.4, (r() - 0.5) * 2.4, (r() - 0.5) * 3.4]
        P.push(v)
        return v
      }, 1.6)
      sys.add(st)
      const tr = line(120)
      sys.add(tr.l)
      const ship = h(new THREE.ConeGeometry(0.09, 0.3, 4), 0, 0, 0, sys)
      const way = [0, 13, 27, 41, 58, 70, 83, 5]
      const A = new THREE.Vector3(), C = new THREE.Vector3()
      return (t, _d, p) => {
        sys.rotation.y = t * 0.12
        sys.scale.setScalar(0.05 + 0.95 * ease(p))
        const head = (t * 0.35) % 7
        for (let i = 0; i < 120; i++) {
          const u = Math.min((i / 119) * 7, head)
          const a = Math.min(6, Math.floor(u)), f = ease(u - a)
          A.fromArray(P[way[a]]).lerp(C.fromArray(P[way[a + 1]]), f)
          tr.set(i, A.x, A.y, A.z)
        }
        ship.position.copy(A)
        ship.rotation.set(t, t * 1.3, 0)
        tr.done()
      }
    },
  },
  core: {
    label: 'Containment Coil', verb: ['Charge the coil', 'Discharge the coil'], hum: hum(55, 'sawtooth', 2.01, 3, 0.2, 500), voice: 'machine',
    build: ({ g, h, s, k, line }) => {
      const coils = [0, 1, 2, 3, 4].map((i) => s(tor(0.9, 0.11), i % 2 ? k.mat.gold : k.mat.dark, 0, 1.0 + i * 0.75, 0))
      coils.forEach((c) => (c.rotation.x = Math.PI / 2))
      const pl = h(sph(0.5), 0, 2.5, 0)
      const arcs = [0, 1, 2, 3].map(() => { const l = line(14); g.add(l.l); return l })
      return (t, _d, p) => {
        coils.forEach((c, i) => { c.position.y = 1.0 + i * 0.75 + Math.sin(t * 3 + i * 1.2) * 0.12 * p; c.rotation.z = t * (i % 2 ? 1.4 : -1.4) * p })
        pl.scale.set(0.2 + p * (0.9 + 0.12 * Math.sin(t * 17)), 0.2 + p * (1.9 + 0.2 * Math.sin(t * 11)), 0.2 + p * (0.9 + 0.12 * Math.cos(t * 15)))
        arcs.forEach((l, j) => {
          const a0 = j * 1.57 + Math.floor(t * 9 + j) * 2.4
          for (let i = 0; i < 14; i++) {
            const u = i / 13
            const n = Math.sin(i * 12.9 + Math.floor(t * 24) * 7.1 + j) * 0.16 * (1 - Math.abs(u * 2 - 1)) * p
            l.set(i, Math.cos(a0) * u * 0.95 * p + n, 2.5 + (u - 0.2) * 1.6 * Math.sin(a0 * 1.7) * p + n, Math.sin(a0) * u * 0.95 * p - n)
          }
          l.done()
        })
      }
    },
  },
  engine: {
    label: 'Test Thruster', verb: ['Fire the thruster', 'Cut the thruster'], hum: hum(38, 'sawtooth', 1.5, 9, 0.7, 240), voice: 'elder',
    build: ({ h, s, k, pts, g }) => {
      s(cyl(0.75, 0.35, 1.2, 28, true), k.mat.worn, 0, 1.2, 0)
      s(tor(0.75, 0.08), k.mat.gold, 0, 1.8, 0).rotation.x = Math.PI / 2
      const flame = h(new THREE.ConeGeometry(0.6, 3.4, 28, 1, true), 0, 3.4, 0)
      const dia = [0, 1, 2, 3].map((i) => h(sph(0.3 - i * 0.05, 16), 0, 2.1 + i * 0.62, 0))
      const sp = pts(60, (_i, r) => [(r() - 0.5) * 0.8, 1.8 + r() * 3.5, (r() - 0.5) * 0.8], 1.2)
      g.add(sp)
      return (t, _d, p) => {
        const f = p * (0.85 + 0.15 * Math.sin(t * 43) * Math.sin(t * 29))
        flame.scale.set(f, f, f)
        flame.position.y = 1.7 + 1.7 * f
        dia.forEach((d, i) => d.scale.set(f * 1.1, f * (0.7 + 0.3 * Math.sin(t * 31 + i)), f * 1.1))
        sp.position.y = ((t * 3) % 1) * 0.8
        sp.visible = p > 0.3
      }
    },
  },
  lifesupport: {
    label: 'Breath Engine', verb: ['Start the breathing', 'Stop the breathing'], hum: hum(82, 'sine', 2, 0.35, 0.6, 620), voice: 'whisper',
    build: ({ s, k, pts, g }) => {
      const bel = Array.from({ length: 7 }, (_, i) => s(cyl(0.62, 0.62, 0.2, 24), i % 2 ? k.mat.dark : k.mat.worn, -0.8, 1, 0))
      const cap = s(cyl(0.7, 0.7, 0.18, 24), k.mat.gold, -0.8, 2, 0)
      s(cyl(0.5, 0.5, 2.6, 28, true), k.mat.glass, 0.85, 1.8, 0)
      s(cyl(0.6, 0.6, 0.2, 28), k.mat.hull, 0.85, 3.15, 0)
      const bub = pts(70, (_i, r) => [0.85 + (r() - 0.5) * 0.7, 0.6 + r() * 2.4, (r() - 0.5) * 0.7], 1.5)
      g.add(bub)
      const pos = bub.geometry.getAttribute('position') as THREE.BufferAttribute
      return (t, dt, p) => {
        const br = (0.5 + 0.5 * Math.sin(t * 1.4)) * p
        bel.forEach((b, i) => (b.position.y = 0.55 + i * (0.12 + 0.2 * br)))
        cap.position.y = 0.6 + 7 * (0.12 + 0.2 * br)
        for (let i = 0; i < pos.count; i++) pos.setY(i, 0.6 + ((pos.getY(i) - 0.6 + dt * p * (0.5 + (i % 7) * 0.12)) % 2.4))
        pos.needsUpdate = true
      }
    },
  },
  comms: {
    label: 'Deep Transmitter', verb: ['Send the call', 'Stop sending'], hum: hum(392, 'sine', 1.498, 6, 0.12, 2400), voice: 'choir',
    build: ({ g, h, s, k }) => {
      const yaw = group(g, 1.7)
      s(cyl(0.12, 0.2, 1.4, 12), k.mat.metal, 0, 1.0, 0)
      const d = s(new THREE.SphereGeometry(1.1, 32, 10, 0, TAU, 0, 0.9), k.mat.hull, 0, -0.5, 0, yaw)
      d.rotation.x = Math.PI
      d.position.y = 1.2
      s(cyl(0.03, 0.09, 1, 8), k.mat.gold, 0, 0.7, 0, yaw)
      const w = [0, 1, 2, 3, 4].map(() => { const m = h(tor(0.5, 0.025), 0, 0, 0, yaw); m.rotation.x = Math.PI / 2; return m })
      return (t, _d, p) => {
        yaw.rotation.set(0.35 * Math.sin(t * 0.4) * p, t * 0.5 * p, 0.2 * p)
        w.forEach((m, i) => {
          const u = (t * 0.6 + i / 5) % 1
          m.position.y = 1 + u * 3
          m.scale.setScalar((0.2 + u * 2.4) * Math.max(0.001, p) * (u > 0.94 ? 0 : 1) + 0.001)
        })
      }
    },
  },
  ai: {
    label: 'The Face', verb: ['Let it look at you', 'Turn it away'], hum: hum(49, 'square', 3.01, 0.15, 0.08, 4200), voice: 'mimic',
    build: ({ g, pts, k, h }) => {
      const sys = group(g, 2.8)
      const N = 520
      const base: number[] = []
      const p3 = pts(N, (i) => {
        // a face, as points on a sphere: pushed in at the eyes and the mouth
        const y = 1 - (2 * (i + 0.5)) / N
        const a = i * 2.39996
        const r = Math.sqrt(1 - y * y)
        const x = Math.cos(a) * r, z = Math.sin(a) * r
        let d = 1.05
        if (z > 0) {
          for (const sx of [-0.38, 0.38]) d -= 0.4 * Math.exp(-((x - sx) ** 2 + (y - 0.22) ** 2) * 28)
          d -= 0.3 * Math.exp(-(x * x * 8 + (y + 0.45) ** 2 * 60))
          d += 0.2 * Math.exp(-(x * x * 60 + (y + 0.05) ** 2 * 14))
        }
        base.push(x * d * 0.9, y * d * 1.2, z * d)
        return [x * d * 0.9, y * d * 1.2, z * d]
      }, 1.1)
      sys.add(p3)
      const eyes = [-0.34, 0.34].map((x) => h(sph(0.1, 14), x, 0.27, 0.72, sys))
      const pos = p3.geometry.getAttribute('position') as THREE.BufferAttribute
      return (t, _d, p) => {
        sys.rotation.y = Math.sin(t * 0.3) * 0.5
        sys.scale.setScalar(0.02 + p)
        const talk = p * (0.06 + 0.06 * Math.sin(t * 9) * Math.sin(t * 3.7))
        const gl = Math.sin(t * 0.9) > 0.97 ? 0.35 : 0
        for (let i = 0; i < N; i++) {
          const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2]
          const jaw = z > 0 && y < -0.4 ? -talk * 2 : 0
          const n = gl * Math.sin(i * 77.7 + Math.floor(t * 20))
          pos.setXYZ(i, x * (1 + n), y + jaw, z)
        }
        pos.needsUpdate = true
        eyes.forEach((e) => e.scale.setScalar(Math.sin(t * 1.1 + k.c.n) > 0.985 ? 0.1 : 1))
      }
    },
  },
  science: {
    label: 'Gravity Cradle', verb: ['Let go of gravity', 'Bring it back'], hum: hum(146, 'sine', 1.26, 1.1, 0.05, 1500), voice: 'child',
    build: ({ h, s, k }) => {
      const rocks = Array.from({ length: 9 }, (_, i) => s(new THREE.IcosahedronGeometry(0.16 + (i % 4) * 0.07, 0), i % 3 ? k.mat.stone : k.mat.gold))
      const f = [0, 1, 2].map((i) => h(tor(1.3 - i * 0.2, 0.02), 0, 1 + i * 1.2, 0))
      f.forEach((x) => (x.rotation.x = Math.PI / 2))
      return (t, _d, p) => {
        rocks.forEach((r, i) => {
          const a = i * 0.698 + t * 0.4 * p
          const up = ease(Math.min(1, Math.max(0, p * 1.6 - i * 0.06)))
          r.position.set(Math.cos(a) * (0.4 + (i % 3) * 0.35), 0.55 + up * (0.6 + (i % 5) * 0.55 + Math.sin(t + i) * 0.15), Math.sin(a) * (0.4 + (i % 3) * 0.35))
          r.rotation.set(t * up * 0.7 + i, t * up * 0.5, i)
        })
        f.forEach((x, i) => { x.scale.setScalar(0.01 + p * (1 + 0.06 * Math.sin(t * 2 + i))); x.position.y = 0.8 + i * 1.2 + Math.sin(t + i) * 0.15 })
      }
    },
  },
  bio: {
    label: 'Seed Bed', verb: ['Wake the seed', 'Let it sleep'], hum: hum(88, 'sine', 1.06, 1.8, 0.25, 380), voice: 'chitter',
    build: ({ g, s, k }) => {
      s(cyl(0.9, 0.7, 0.5, 20), k.mat.worn, 0, 0.55, 0)
      const org = k.mat.organic
      const fr = Array.from({ length: 9 }, (_, i) => {
        const o = group(g, 0.75)
        o.rotation.y = i * 2.39996
        const seg = [0, 1, 2, 3, 4].reduce<THREE.Group[]>((a, j) => {
          const n = new THREE.Group()
          n.position.y = j ? 0.5 : 0
          ;(a[j - 1] ?? o).add(n)
          s(cyl(0.05 - j * 0.008, 0.07 - j * 0.008, 0.52, 8), org, 0, 0.25, 0, n)
          if (j > 1) s(new THREE.SphereGeometry(0.16, 12, 6).scale(1, 0.2, 2), org, 0, 0.4, 0.2, n)
          return [...a, n]
        }, [])
        return { o, seg }
      })
      return (t, _d, p) => {
        fr.forEach((f, i) => {
          const u = ease(Math.min(1, Math.max(0, p * 1.8 - i * 0.09)))
          f.o.scale.setScalar(0.02 + u * (0.7 + (i % 3) * 0.2))
          f.seg.forEach((n, j) => (n.rotation.x = 0.1 + (1 - u) * 0.9 + 0.12 * j * u + Math.sin(t * 1.3 + i + j * 0.6) * 0.06))
        })
      }
    },
  },
  medical: {
    label: 'Body Scanner', verb: ['Begin the scan', 'End the scan'], hum: hum(440, 'sine', 1.5, 2.2, 0.04, 1900), voice: 'machine',
    build: ({ g, h, s, k }) => {
      // a body, not quite ours: long arms, long head
      const b = group(g, 0.6)
      for (const [geo, x, y] of [[new THREE.SphereGeometry(0.2, 18, 14).scale(0.8, 1.4, 1), 0, 2.45], [cyl(0.26, 0.16, 0.95, 16), 0, 1.65], [cyl(0.09, 0.05, 1.7, 10), -0.38, 1.35], [cyl(0.09, 0.05, 1.7, 10), 0.38, 1.35], [cyl(0.11, 0.07, 1.2, 10), -0.13, 0.6], [cyl(0.11, 0.07, 1.2, 10), 0.13, 0.6]] as [THREE.BufferGeometry, number, number][]) h(geo, x, y, 0, b)
      const heart = h(sph(0.08, 12), 0.05, 1.85, 0.1, b)
      const r = s(tor(0.95, 0.1), k.mat.hull, 0, 1.5, 0)
      const r2 = h(tor(0.85, 0.03), 0, 1.5, 0)
      r.rotation.x = r2.rotation.x = Math.PI / 2
      for (const x of [-1.05, 1.05]) s(box(0.12, 3.2, 0.2), k.mat.metal, x, 1.9, 0)
      return (t, _d, p) => {
        b.scale.set(1, 0.02 + p, 1)
        b.rotation.y = t * 0.4
        heart.scale.setScalar(1 + 0.6 * Math.max(0, Math.sin(t * 6)) )
        r.position.y = r2.position.y = 0.8 + (0.5 + 0.5 * Math.sin(t * 1.1)) * 2.3 * p
      }
    },
  },
  cryo: {
    label: 'Waking Pod', verb: ['Thaw the sleeper', 'Seal the pod'], hum: hum(58, 'sine', 1.02, 0.2, 0.5, 4800), voice: 'whisper',
    build: ({ g, h, s, k, pts }) => {
      s(new THREE.CapsuleGeometry(0.62, 1.8, 8, 20), k.mat.dark, 0, 1.9, -0.25)
      const lid = group(g, 1.9)
      lid.position.x = -0.65
      const gl = s(new THREE.CapsuleGeometry(0.6, 1.8, 8, 20, ), k.mat.glass, 0.65, 0, 0.15, lid)
      gl.scale.z = 0.6
      const body = h(new THREE.CapsuleGeometry(0.22, 1.1, 8, 16), 0, 1.75, 0.1)
      const head = h(new THREE.SphereGeometry(0.2, 18, 14).scale(0.8, 1.35, 1), 0, 2.65, 0.1)
      const fog = pts(90, (_i, r) => [(r() - 0.5) * 1.6, 0.5 + r() * 0.6, 0.3 + r() * 1.2], 3.4)
      g.add(fog)
      return (t, _d, p) => {
        lid.rotation.y = -1.9 * ease(p)
        fog.position.z = p * 0.8
        fog.position.y = -p * 0.2 + Math.sin(t) * 0.05
        fog.visible = p > 0.05
        body.position.z = 0.1 + p * 0.35
        head.position.set(Math.sin(t * 0.5) * 0.05 * p, 2.65 + Math.sin(t * 1.2) * 0.02, 0.1 + p * 0.45)
        head.rotation.x = p * 0.3 * Math.sin(t * 0.7)
      }
    },
  },
  surveillance: {
    label: 'Earth Glass', verb: ['Look at Earth', 'Look away'], hum: hum(123, 'triangle', 2.01, 0.7, 0.1, 2800), voice: 'mimic',
    build: ({ g, h, pts }) => {
      const sys = group(g, 2.6)
      h(sph(1.05, 36), 0, 0, 0, sys)
      const city = pts(240, (_i, r) => {
        const a = r() * TAU, y = r() * 1.7 - 0.85, q = Math.sqrt(Math.max(0, 1.15 - y * y))
        const c = Math.sin(a * 3) + Math.sin(y * 5 + a) > 0.2 ? 1 : 0.6
        return [Math.cos(a) * q * c, y * c, Math.sin(a) * q * c]
      }, 0.8)
      sys.add(city)
      const eye = h(tor(0.22, 0.02), 0, 0, 0, g as THREE.Group)
      const cross = h(tor(0.1, 0.012), 0, 0, 0, g as THREE.Group)
      return (t, _d, p) => {
        sys.rotation.y = t * 0.15
        sys.scale.setScalar(0.03 + ease(p) * (1 + 0.25 * Math.sin(t * 0.25)))
        const s = Math.floor(t / 2.2)
        const x = Math.sin(s * 12.9) * 0.6, y = 2.6 + Math.sin(s * 7.7) * 0.5
        const u = Math.min(1, (t / 2.2 - s) * 4)
        for (const m of [eye, cross]) { m.position.set(x * u, y, 1.2); m.scale.setScalar(p * (1 + (1 - u) * 3) + 0.001); m.rotation.z = t }
      }
    },
  },
  intel: {
    label: 'The Translator', verb: ['Translate', 'Close the text'], hum: hum(98, 'square', 1.335, 7, 0.05, 3600), voice: 'machine',
    build: ({ g, k, s }) => {
      s(box(3.2, 0.15, 0.3), k.mat.dark, 0, 0.9, 0)
      s(box(3.2, 0.15, 0.3), k.mat.dark, 0, 3.5, 0)
      for (const x of [-1.55, 1.55]) s(box(0.15, 2.6, 0.3), k.mat.metal, x, 2.2, 0)
      const light = new THREE.Vector3(...paletteAt(k.c.rho, k.c.theta)[2])
      const gm = k.own(glyphMaterial(k.uT, light, 60, 0.4))
      const lines = Object.values(WRITTEN)
      // each line set in their letters, and in ours
      const cv = document.createElement('canvas')
      cv.width = 1024
      cv.height = 256
      const tex = new THREE.CanvasTexture(cv)
      const c = cv.getContext('2d')!
      const plain = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.72), k.own(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide })))
      plain.position.set(0, 1.55, 0.05)
      g.add(plain)
      const glyphs = lines.map((l) => {
        const m = new THREE.Mesh(inscribe(l, Math.min(0.3, (2.9 / l.length) * 1.5), (i) => new THREE.Matrix4().setPosition(((i % 22) - Math.min(21, l.length - 1) / 2) * 0.13, 2.95 - Math.floor(i / 22) * 0.3, 0.05)), gm)
        m.scale.setScalar(1)
        m.visible = false
        g.add(m)
        return m
      })
      let shown = -1, upto = -1
      return (t, _d, p) => {
        const i = Math.floor(t / 6) % lines.length
        glyphs.forEach((m, j) => (m.visible = j === i && p > 0.15))
        plain.visible = p > 0.15
        const n = Math.floor(((t % 6) / 4) * lines[i].length)
        if (p > 0.15 && (i !== shown || n !== upto)) {
          shown = i
          upto = n
          c.clearRect(0, 0, 1024, 256)
          c.fillStyle = `rgb(${light.toArray().map((v) => Math.round(v * 235)).join(',')})`
          c.font = '500 50px ui-monospace, Menlo, Consolas, monospace'
          c.textAlign = 'center'
          const words = lines[i].slice(0, n).split(' ')
          let row = '', y = 70
          for (const w of words) {
            if ((row + w).length > 30) { c.fillText(row, 512, y); y += 66; row = '' }
            row += w + ' '
          }
          c.fillText(row, 512, y)
          tex.needsUpdate = true
        }
      }
    },
  },
  weapons: {
    label: 'Targeting Lance', verb: ['Arm the lance', 'Stand down'], hum: hum(58, 'sawtooth', 1.414, 1.2, 0.08, 700), voice: 'elder',
    build: ({ g, h, s, k }) => {
      const yaw = group(g, 1.5)
      const pitch = group(yaw, 0.4)
      s(cyl(0.35, 0.5, 1, 16), k.mat.dark, 0, 0.9, 0)
      s(box(0.5, 0.45, 0.9), k.mat.hull, 0, 0, 0, pitch)
      for (const x of [-0.18, 0.18]) s(cyl(0.06, 0.06, 1.6, 10).rotateX(Math.PI / 2), k.mat.metal, x, 0.05, 0.9, pitch)
      const tgt = h(new THREE.OctahedronGeometry(0.22), 0, 0, 0)
      const beam = h(cyl(0.025, 0.025, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), 0, 0.05, 1.7, pitch)
      const T = new THREE.Vector3()
      let last = 0
      return (t, _d, p) => {
        T.set(Math.sin(t * 0.8) * 1.8, 3.1 + Math.sin(t * 1.3) * 0.5, 1.9 + Math.cos(t * 0.6) * 0.5)
        tgt.position.copy(T)
        tgt.rotation.set(t, t * 2, 0)
        tgt.scale.setScalar(p + 0.001)
        const a = Math.atan2(T.x, T.z)
        yaw.rotation.y += (a * p - yaw.rotation.y) * 0.12
        pitch.rotation.x = -Math.atan2(T.y - 1.9, Math.hypot(T.x, T.z)) * p + 0.35 * (1 - p)
        const n = Math.floor(t * 0.7)
        const fire = t * 0.7 - n < 0.12 && p > 0.9
        if (fire && n !== last) { last = n; techCue('zap', 0, 0.5) }
        beam.scale.z = fire ? Math.max(0.1, Math.hypot(T.x, T.z, T.y - 1.9) - 1.7) : 0.001
      }
    },
  },
  shield: {
    label: 'Field Dome', verb: ['Raise the field', 'Drop the field'], hum: hum(100, 'sine', 1.005, 0.6, 0.06, 1200), voice: 'choir',
    build: ({ h }) => {
      const domes = [2.6, 2.75].map((r, i) => h(new THREE.IcosahedronGeometry(r, 2 + i), 0, 0.6, 0))
      const em = [0, 1, 2].map((i) => h(tor(0.6, 0.02), 0, 0.8 + i * 0.4, 0))
      em.forEach((m) => (m.rotation.x = Math.PI / 2))
      return (t, _d, p) => {
        domes.forEach((d, i) => { d.scale.setScalar(0.02 + ease(p) * (1 + 0.012 * Math.sin(t * 5 + i))); d.rotation.y = t * (i ? -0.12 : 0.1) })
        em.forEach((m, i) => { const u = (t * 0.8 + i / 3) % 1; m.scale.setScalar(p * (0.3 + u * 3) + 0.001); m.position.y = 0.8 + u * 1.4 })
      }
    },
  },
  hangar: {
    label: 'Ship Weaver', verb: ['Weave a ship', 'Unmake it'], hum: hum(69, 'triangle', 1.33, 4, 0.3, 900), voice: 'machine',
    build: ({ g, h, s, k }) => {
      const ship = group(g, 2.3)
      const parts: [THREE.Mesh, THREE.Vector3][] = []
      const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => parts.push([s(geo, m, x, y, z, ship), new THREE.Vector3(x, y, z)])
      add(new THREE.SphereGeometry(0.5, 24, 14).scale(1, 0.45, 2.2), k.mat.hull, 0, 0, 0)
      add(new THREE.SphereGeometry(0.26, 18, 12).scale(1, 0.7, 1.5), k.mat.dark, 0, 0.2, 0.5)
      for (const x of [-1, 1]) {
        add(box(0.9, 0.06, 0.7), k.mat.hull, x * 0.8, 0, -0.3)
        add(cyl(0.14, 0.18, 0.9, 14).rotateX(Math.PI / 2), k.mat.gold, x * 1.2, 0, -0.4)
        add(box(0.05, 0.5, 0.5), k.mat.metal, x * 0.35, 0.3, -0.8)
      }
      add(tor(0.3, 0.06, 24), k.mat.gold, 0, 0, -1.1)
      const arms = [0, 1, 2].map((i) => h(cyl(0.02, 0.02, 1, 5).translate(0, 0.5, 0), Math.cos(i * 2.1) * 1.8, 0.7, Math.sin(i * 2.1) * 1.8))
      const D = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
      return (t, _d, p) => {
        ship.rotation.y = t * 0.35
        ship.position.y = 2.3 + Math.sin(t) * 0.1 * p
        parts.forEach(([m, o], i) => {
          const u = ease(Math.min(1, Math.max(0, p * 2 - i * 0.11)))
          m.position.copy(o).multiplyScalar(1 + (1 - u) * 1.6)
          m.position.y += (1 - u) * -1.2
          m.scale.setScalar(0.001 + u)
          m.rotation.set((1 - u) * 3, (1 - u) * 4, 0)
        })
        arms.forEach((a, i) => {
          D.set(Math.sin(t * 2 + i * 2) * 0.7, 2.3 + Math.cos(t * 1.7 + i) * 0.4, Math.cos(t * 2.3 + i) * 0.8).sub(a.position)
          a.scale.set(1, p > 0.05 && p < 0.99 ? D.length() : 0.001, 1)
          a.quaternion.setFromUnitVectors(UP, D.normalize())
        })
      }
    },
  },
  shuttle: {
    label: 'Docking Arm', verb: ['Call the shuttle in', 'Send it away'], hum: hum(52, 'triangle', 1.5, 0.5, 0.3, 600), voice: 'machine',
    build: ({ g, h, s, k }) => {
      const sh = group(g, 3)
      s(new THREE.CapsuleGeometry(0.3, 0.9, 8, 18).rotateX(Math.PI / 2), k.mat.hull, 0, 0, 0, sh)
      for (const x of [-1, 1]) s(box(0.7, 0.05, 0.5), k.mat.metal, x * 0.5, 0, -0.2, sh)
      const jet = h(new THREE.ConeGeometry(0.2, 0.9, 16, 1, true).rotateX(-Math.PI / 2), 0, 0, -1.2, sh)
      s(box(0.25, 2.2, 0.25), k.mat.dark, 0, 1.2, -0.9)
      const arm = group(g, 2.2)
      arm.position.z = -0.9
      const a1 = s(box(0.16, 0.16, 1.3).translate(0, 0, 0.5), k.mat.gold, 0, 0, 0, arm)
      const cl = [-1, 1].map((x) => s(box(0.08, 0.4, 0.2), k.mat.worn, x * 0.4, 0, 1.2, arm))
      return (t, _d, p) => {
        const u = ease(p)
        const far = 1 - u
        sh.position.set(Math.sin(far * 4) * 2.2 * far, 2.25 + far * 2.6 + Math.sin(t * 2) * 0.03, 0.4 + far * 3)
        sh.rotation.set(far * 0.5, far * 2.5, far * 0.6)
        jet.scale.setScalar(far > 0.02 ? 0.6 + 0.3 * Math.sin(t * 40) : 0.001)
        a1.scale.z = 0.5 + 0.5 * u
        cl.forEach((c, i) => { c.position.z = 0.6 + 0.6 * u; c.position.x = (i ? 1 : -1) * (0.75 - 0.42 * Math.max(0, u * 3 - 2)) })
      }
    },
  },
  dormitories: {
    label: 'Memory Player', verb: ['Remember them', 'Forget them'], hum: hum(66, 'sine', 1.189, 0.2, 0.18, 240), voice: 'child',
    build: ({ g, h }) => {
      const N = 7
      const fig = Array.from({ length: N }, () => {
        const o = group(g, 0.5)
        h(new THREE.CapsuleGeometry(0.16, 0.8, 6, 12), 0, 0.95, 0, o)
        h(new THREE.SphereGeometry(0.15, 14, 10).scale(0.85, 1.35, 1), 0, 1.75, 0, o)
        const legs = [-1, 1].map((x) => h(cyl(0.07, 0.04, 0.6, 8).translate(0, -0.3, 0), x * 0.09, 0.55, 0, o))
        return { o, legs }
      })
      return (t, _d, p) => {
        fig.forEach((f, i) => {
          // (they walk in a ring; one, now and then, has stopped and is facing you)
          const odd = i === Math.floor(t / 9) % N && t % 9 > 4
          const a = (i / N) * TAU + t * 0.35
          f.o.position.set(Math.cos(a) * 1.45, 0.5, Math.sin(a) * 1.45)
          f.o.rotation.y = odd ? 0 : -a
          f.o.scale.setScalar(p * (0.9 + (i % 3) * 0.14) + 0.001)
          f.legs.forEach((l, j) => (l.rotation.x = odd ? 0 : Math.sin(t * 4 + i + j * Math.PI) * 0.5))
        })
      }
    },
  },
  alientech: {
    label: 'The Displacer', verb: ['Displace it', 'Leave it whole'], hum: hum(77, 'sawtooth', 1.414, 0.6, 0.08, 2100), voice: 'mimic',
    build: ({ g, h, s, k, pts }) => {
      for (const x of [-1.1, 1.1]) { s(cyl(0.6, 0.7, 0.25, 24), k.mat.gold, x, 0.6, 0); h(tor(0.55, 0.02), x, 0.8, 0).rotation.x = Math.PI / 2 }
      const it = s(new THREE.DodecahedronGeometry(0.42), k.mat.dark, -1.1, 1.6, 0)
      const dust = pts(160, (_i, r) => { const a = r() * TAU, y = r() * 2 - 1, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q * 0.45, y * 0.45, Math.sin(a) * q * 0.45] }, 1)
      g.add(dust)
      const cols = [-1.1, 1.1].map((x) => h(cyl(0.5, 0.5, 2, 24, true), x, 1.8, 0))
      return (t, _d, p) => {
        const c = (t * 0.22) % 2
        const u = c % 1, side = c < 1 ? -1 : 1
        const gone = Math.min(1, Math.max(0, (u - 0.6) * 5)), back = Math.min(1, u * 6)
        const solid = p < 0.05 ? 1 : Math.max(0.001, Math.min(back, 1 - gone))
        it.position.set((p < 0.05 ? -1 : side) * 1.1, 1.6 + Math.sin(t * 1.5) * 0.08, 0)
        it.scale.setScalar(solid)
        it.rotation.set(t * 0.6, t * 0.8, 0)
        dust.visible = p > 0.1 && solid < 0.98
        dust.position.set(side * (1.1 - 2.2 * Math.max(0, (u - 0.8) * 5)), 1.6 + (1 - solid) * 0.5 * Math.sin(u * 20), 0)
        dust.scale.setScalar(1 + gone * 1.5)
        cols.forEach((m, i) => m.scale.set(p, p * (i === (side < 0 ? 0 : 1) ? 1 : 0.4) + 0.001, p))
      }
    },
  },
  heart: {
    label: 'The Pulse', verb: ['Match its pulse', 'Let go'], hum: hum(36, 'sine', 1.059, 1.1, 0.1, 180), voice: 'elder',
    build: ({ h }) => {
      const c = h(new THREE.IcosahedronGeometry(0.7, 1), 0, 2.3, 0)
      const c2 = h(new THREE.OctahedronGeometry(0.4), 0, 2.3, 0)
      const w = [0, 1, 2].map((i) => h(tor(0.8, 0.02), 0, 2.3, 0, undefined).rotateX(i))
      return (t, _d, p) => {
        const b = Math.pow(Math.max(0, Math.sin(t * 3.4)), 8) + 0.6 * Math.pow(Math.max(0, Math.sin(t * 3.4 - 0.7)), 8)
        c.scale.setScalar(0.1 + p * (0.8 + 0.4 * b))
        c.rotation.set(t * 0.3, t * 0.5, 0)
        c2.scale.setScalar(0.1 + p * (1.2 - 0.4 * b))
        w.forEach((m, i) => { const u = (t * 0.54 + i / 3) % 1; m.scale.setScalar(p * (0.5 + u * 2.6) + 0.001) })
      }
    },
  },
}
export const MACHINE_KEYS = Object.keys(DEFS)

const HOLO = /* glsl */ `uniform vec3 uLight; uniform float uT, uP; varying vec3 vN, vV; varying float vY;
void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6); float scan = 0.75 + 0.25 * sin(vY * 70.0 - uT * 5.0); float fl = 0.9 + 0.1 * sin(uT * 23.0);
gl_FragColor = vec4(uLight * (0.1 + 0.75 * f) * scan * fl, (0.16 + 0.6 * f) * uP); }`

export function installMachine(k: Kit, f: { origin: THREE.Vector3; x: THREE.Vector3; up: THREE.Vector3; z: THREE.Vector3 }) {
  const def = DEFS[k.c.key]
  if (!def) return
  const heart = k.c.key === 'heart'
  // beside the way in, to the right
  const X = heart ? 5 : k.c.key === 'navigation' ? 8 : Math.min(5.6, k.r * 0.3),
    Z = heart ? 25.5 : k.r - 8.4,
    Y = heart ? -2.6 : k.c.key === 'command' ? 1.2 : 0 // (the Bridge's stands over its gallery's rail)
  const light = new THREE.Vector3(...paletteAt(k.c.rho, k.c.theta)[2])
  const u = { uT: k.uT, uP: { value: 0 }, uLight: { value: light } }
  const holo = k.own(
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 vN, vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vY = position.y; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: HOLO,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  )
  const pm = k.own(
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `attribute float aS; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aS * 34.0 / -mv.z, 1.0, 40.0); }`,
      fragmentShader: `uniform vec3 uLight; uniform float uP; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uLight * 0.75, smoothstep(0.5, 0.1, d) * 0.55 * uP); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const lm = k.own(new THREE.LineBasicMaterial({ color: new THREE.Color(...light.clone().multiplyScalar(0.85).toArray()), transparent: true, opacity: 0, depthWrite: false }))
  const root = k.moving(new THREE.Group())
  root.position.set(X, Y, Z)
  const g = group(root)
  const put = (m: THREE.Mesh, x: number, y: number, z: number, into?: THREE.Object3D) => {
    m.position.set(x, y, z)
    ;(into ?? g).add(m)
    return m
  }
  const b: B = {
    k,
    g,
    h: (geo, x = 0, y = 0, z = 0, into) => put(new THREE.Mesh(geo, holo), x, y, z, into),
    s: (geo, m, x = 0, y = 0, z = 0, into) => put(new THREE.Mesh(geo, m), x, y, z, into),
    pts: (n, at, size = 1) => {
      const pos: number[] = [],
        sz: number[] = []
      for (let i = 0; i < n; i++) {
        pos.push(...at(i, k.rnd))
        sz.push(size * (0.6 + k.rnd() * 0.8))
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      geo.setAttribute('aS', new THREE.Float32BufferAttribute(sz, 1))
      const p = new THREE.Points(geo, pm)
      p.frustumCulled = false
      return p
    },
    line: (n) => {
      const geo = new THREE.BufferGeometry()
      const a = new THREE.BufferAttribute(new Float32Array(n * 3), 3)
      geo.setAttribute('position', a)
      const l = new THREE.Line(geo, lm)
      l.frustumCulled = false
      return { l, set: (i, x, y, z) => void a.setXYZ(i, x, y, z), done: () => void (a.needsUpdate = true) }
    },
  }
  // the plinth, its claws, its console
  const at = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => geo.translate(X + x, Y + y, Z + z)
  k.add(at(cyl(2.0, 2.3, 0.4, 40), 0, 0.2, 0), k.mat.worn, { solid: true })
  if (Y > 0) k.add(at(cyl(1.7, 1.9, Y, 24), 0, -Y / 2, 0), k.mat.dark, { solid: true })
  k.add(at(cyl(1.75, 1.75, 0.12, 40), 0, 0.46, 0), k.mat.hull)
  k.add(at(tor(1.86, 0.07).rotateX(Math.PI / 2), 0, 0.46, 0), k.mat.gold)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26
    k.add(at(box(0.16, 0.9, 0.34).rotateZ(0.3).rotateY(-a), Math.cos(a) * 1.95, 0.75, Math.sin(a) * 1.95), k.mat.dark)
    k.add(at(box(0.1, 0.1, 0.1), Math.cos(a) * 1.84, 1.18, Math.sin(a) * 1.84), k.mat.gold)
  }
  k.add(at(box(0.5, 1.0 + Math.max(0, Y), 0.4), -2.75, 0.5 - Math.max(0, Y) / 2, 1.2), k.mat.dark)
  k.add(at(box(0.9, 0.08, 0.6).rotateX(0.5), -2.75, 1.06, 1.25), k.mat.hull)
  const key = put(new THREE.Mesh(cyl(0.14, 0.14, 0.05, 20), k.mat.amber), -2.75, 1.12, 1.28, root)
  key.rotation.x = 0.5
  const run = def.build(b)
  const pos = f.origin.clone().addScaledVector(f.x, X).addScaledVector(f.up, Y + 1).addScaledVector(f.z, Z)
  const line = WRITTEN[k.c.key]
  // (the same machine, if the chamber is built again: what E works is what is drawn)
  const m: Machine = Object.assign(machines.get(k.c.key) ?? ({} as Machine), {
    id: k.c.key,
    label: def.label,
    verb: def.verb,
    pos,
    reach: 6.5,
    on: false,
    power: 0,
    hum: def.hum,
    onSwitch: (on: boolean) => {
      techCue(on ? 'start' : 'stop')
      if (on) setTimeout(() => speak(line, def.voice, { near: 0.8, level: 0.5, pan: 0.5 }), 1600)
    },
  })
  machines.set(m.id, m)
  let idle = 0
  k.onUpdate((t, dt, _near, d) => {
    root.visible = d < 60
    m.power += Math.sign((m.on ? 1 : 0) - m.power) * Math.min(Math.abs((m.on ? 1 : 0) - m.power), dt / 2.4)
    // (left running with nobody by, it stops)
    idle = m.on && d > 60 ? idle + dt : 0
    if (idle > 20) m.on = false
    if (!root.visible) return
    // (at rest it is not quite off: a flicker, now and then)
    const doze = Math.max(0, Math.sin(t * 0.7 + k.c.n) - 0.96) * 5
    u.uP.value = Math.max(m.power, doze * 0.35)
    lm.opacity = m.power * 0.8
    holo.visible = pm.visible = u.uP.value > 0.01 // (unlit: not drawn at all)
    lm.visible = m.power > 0.01
    key.material = m.on ? k.mat.green : k.mat.amber
    run(t, dt, Math.max(m.power, doze * 0.25))
  })
}
