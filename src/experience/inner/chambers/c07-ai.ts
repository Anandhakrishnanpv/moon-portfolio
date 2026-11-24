import * as THREE from 'three'
import type { ChamberBuilder } from '../kit'
import { box, cable, consoleAt, deck, onRing, ring, rockMass, screenMat, shell, TAU } from './c01-command'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/**
 * 7 · AI CONTROL ROOM (Command District). The mind of the place: a black monolith eighteen metres tall on a
 * stepped plinth of lunar rock, a single white eye set in its face, sweeping the room. Rows of data racks, dark
 * machinery speckled with status lamps, stand either side of the aisle, cable bundles slung from them to the
 * core. When you come near, the eye turns to the door and holds there.
 * Moment: (rare) every lamp on every rack goes dark at once — then they come back, one by one.
 */
export const c07: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 1.5 // 16.5
  shell(k, { R, n: 10, doorHalf: 0.42, wallH: 13, topY: k.h - 1, oculusR: 4, cover: 0.5, gateH: 9, seed: 71 })
  deck(k, 0, R - 1)

  // ── The monolith on its plinth ──
  const MZ = -4.5 // set back, so the floor before it is open
  const MW = 4.6,
    MH = 18,
    MD = 2.2
  k.add(rockMass(10, 1.4, 7.5, 3, 0.92, 0.08).translate(0, -0.1, MZ), mat.stone, { solid: true })
  k.add(box(8, 0.7, 5.6, 0, 1.6, MZ), mat.stone, { solid: true })
  k.add(box(8.2, 0.14, 5.8, 0, 1.98, MZ), mat.worn)
  k.add(box(6.2, 0.6, 4.2, 0, 2.3, MZ), mat.hull, { solid: true })
  k.add(box(6.3, 0.12, 4.3, 0, 2.62, MZ), mat.gold)
  const Y0 = 2.6
  k.add(box(MW, MH, MD, 0, Y0 + MH / 2, MZ), mat.dark, { solid: true })
  // chamfered edges and faint plate joints (in dark metal, no light)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const e = box(0.4, MH, 0.4, (sx * MW) / 2, Y0 + MH / 2, MZ + (sz * MD) / 2)
      k.add(e, mat.worn)
    }
  for (let y = Y0 + 3; y < Y0 + MH; y += 3) k.add(box(MW + 0.06, 0.06, MD + 0.06, 0, y, MZ), mat.worn)
  k.add(box(MW + 0.5, 0.5, MD + 0.5, 0, Y0 + MH + 0.25, MZ), mat.worn)
  // the heat-sink fins on its back, gold-foiled
  for (let i = -3; i <= 3; i++) k.add(box(0.12, MH * 0.7, 1.2, i * 0.6, Y0 + MH * 0.45, MZ - MD / 2 - 0.6), mat.gold)
  // the eye's socket
  const EY = Y0 + 11.5,
    EZ = MZ + MD / 2
  {
    const t = new THREE.TorusGeometry(1.25, 0.28, 10, 48)
    t.translate(0, EY, EZ + 0.05)
    k.add(t, mat.hull)
    const t2 = new THREE.TorusGeometry(1.6, 0.08, 6, 48)
    t2.translate(0, EY, EZ + 0.02)
    k.add(t2, mat.gold)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      k.add(box(0.2, 0.42, 0.25, Math.cos(a) * 1.85, EY + Math.sin(a) * 1.85, EZ + 0.1).rotateZ(0), mat.worn)
    }
  }
  const eye = k.moving(new THREE.Group())
  eye.position.set(0, EY, EZ - 0.25)
  {
    eye.add(new THREE.Mesh(new THREE.SphereGeometry(1.05, 32, 20), mat.dark))
    const iris = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.3, 32), mat.worn)
    iris.rotation.x = Math.PI / 2
    iris.position.z = 0.95
    eye.add(iris)
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.46, 32), mat.white)
    lens.position.z = 1.11
    eye.add(lens)
    const glassM = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 10, 0, TAU, 0, Math.PI / 2), mat.glass)
    glassM.rotation.x = Math.PI / 2
    glassM.position.z = 1.1
    glassM.scale.set(1, 0.35, 1)
    eye.add(glassM)
  }

  // ── The data racks: two rows each side of the aisle, their lamps facing the aisle ──
  const lampPos: number[] = [],
    lampI: number[] = [],
    lampR: number[] = []
  const lampBox = new THREE.BoxGeometry(0.1, 0.1, 0.1).toNonIndexed()
  const lp = lampBox.getAttribute('position') as THREE.BufferAttribute
  const addLamp = (x: number, y: number, z: number) => {
    const r = k.rnd()
    for (let v = 0; v < lp.count; v++) {
      lampPos.push(lp.getX(v) + x, lp.getY(v) + y, lp.getZ(v) + z)
      lampR.push(r)
      lampI.push(0) // set below
    }
  }
  const RACK_H = 7.2
  const rackFaces: { x: number; z: number; f: number }[] = []
  for (const s of [-1, 1])
    for (const [x0, faces] of [
      [6.6, [-1, 1]],
      [10.6, [1]],
    ] as const)
      for (let j = 0; j < 5; j++) {
        const z = 7 - j * 3.6
        const x = s * x0
        if (Math.hypot(x, z) > R - 3.2) continue
        k.add(box(1.4, RACK_H, 3.0, x, RACK_H / 2 + 0.1, z), mat.dark, { solid: true })
        k.add(box(1.5, 0.3, 3.1, x, RACK_H + 0.25, z), mat.worn)
        k.add(box(1.5, 0.25, 3.1, x, 0.12, z), mat.worn)
        // vents and handles on the faces
        for (const f of faces) {
          const fx = x + s * f * -0.71
          rackFaces.push({ x: fx, z, f: -s * f })
          for (let y = 1.2; y < RACK_H - 0.4; y += 1.15) k.add(box(0.06, 0.08, 2.6, fx - s * f * 0.03 * -1, y, z), mat.worn)
          for (let row = 0; row < 9; row++)
            for (let col = 0; col < 7; col++) {
              if (k.rnd() < 0.25) continue
              addLamp(fx - s * f * -0.02, 1.0 + row * 0.66, z - 1.2 + col * 0.4)
            }
        }
        // a gold-foiled cooling duct on top, and the cable bundle up from it
        k.add(box(0.9, 0.5, 2.4, x, RACK_H + 0.65, z), mat.gold)
      }
  // order: random permutation, for the relight
  {
    const n = lampR.length / lp.count
    const order = Array.from({ length: n }, (_, i) => i)
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(k.rnd() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    for (let i = 0; i < n; i++) for (let v = 0; v < lp.count; v++) lampI[i * lp.count + v] = order[i] / n
  }
  const lampMat = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT, uP: { value: 2 } },
      vertexShader: `attribute float aI; attribute float aR; varying float vI; varying float vR;
void main(){ vI = aI; vR = aR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; uniform float uP; varying float vI; varying float vR;
float h(float x){ return fract(sin(x * 91.3) * 43758.5); }
void main(){
  float blink = step(0.18, h(vR * 133.0 + floor(uT * (0.4 + vR * 2.5))));
  vec3 c = vR < 0.6 ? vec3(0.45, 1.3, 0.55) : vR < 0.92 ? vec3(1.2, 1.3, 1.4) : vec3(1.8, 1.1, 0.4);
  float on = step(vI, uP) * blink;
  gl_FragColor = vec4(c * on + vec3(0.02), 1.0);
}`,
      toneMapped: false,
    }),
  )
  {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(lampPos, 3))
    g.setAttribute('aI', new THREE.Float32BufferAttribute(lampI, 1))
    g.setAttribute('aR', new THREE.Float32BufferAttribute(lampR, 1))
    k.moving(new THREE.Mesh(g, lampMat))
  }

  // ── Cable bundles: slung from the racks' tops to the monolith, and along the floor ──
  for (const s of [-1, 1])
    for (let j = 0; j < 4; j++) {
      const z = 7 - j * 3.6
      for (let c = 0; c < 3; c++) {
        const a = V(s * 6.6 + (c - 1) * 0.2, RACK_H + 0.9, z + (c - 1) * 0.25)
        const b = V(s * (MW / 2 + 0.05), Y0 + 13 - j * 1.4 - c * 0.3, MZ + (c - 1) * 0.4)
        k.add(cable(a, b, 1.6 + c * 0.3, 0.1), mat.dark)
      }
      const a = V(s * 6.6, RACK_H + 0.9, z)
      const b = V(s * 10.6, RACK_H + 0.9, Math.min(z, 7))
      k.add(cable(a, b, 0.6, 0.12), mat.dark)
    }
  for (const s of [-1, 1]) {
    const pts = [V(s * 3.2, 0.2, MZ + 1), V(s * 4.5, 0.15, MZ + 3), V(s * 6.0, 0.15, MZ + 5.5)]
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.16, 6), mat.dark)
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(V(0, 0, 0.4)))), 16, 0.12, 6), mat.worn)
  }
  // operator consoles before the core, flanking the aisle
  const scr = screenMat(k, [1.0, 1.1, 1.2], 7)
  for (const s of [-1, 1]) consoleAt(k, Math.PI / 2 + s * 1.35, 4.6, 0, scr, 1.8)
  // a ring of floor lamps round the plinth
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU
    k.add(box(0.4, 0.1, 0.4, Math.cos(a) * 5.6, 0.1, MZ + Math.sin(a) * 4.2), mat.cyanDim)
  }
  k.add(ring(R - 2.2, 0.08, 0.1, 96, 3), mat.dark)
  // the back wall: a service hatch, sealed
  k.add(onRing(box(5, 6, 0.4, 0, 3, -0.6), -Math.PI / 2, R + 0.2), mat.worn)
  k.add(onRing(box(0.3, 0.3, 0.2, 2.0, 5.6, -0.85), -Math.PI / 2, R + 0.2), mat.amber)

  // ── Motion and the moment ──
  let yaw = 0,
    pitch = 0,
    wait = 12,
    darkT = 0,
    relight = 2
  k.onUpdate((t, dt, near) => {
    // the eye: a slow sweep; near — the door, and it holds
    const wantYaw = near ? 0 : Math.sin(t * 0.23) * 0.9 + Math.sin(t * 0.61) * 0.12
    const wantPitch = near ? 0.42 : 0.15 + Math.sin(t * 0.31) * 0.12
    const rate = near ? 1.2 : 2.5
    yaw += (wantYaw - yaw) * Math.min(1, dt * rate)
    pitch += (wantPitch - pitch) * Math.min(1, dt * rate)
    eye.rotation.set(pitch, yaw, 0, 'YXZ')
    // the racks
    wait -= dt
    if (near && wait < 0 && darkT <= 0 && relight >= 1.5) {
      darkT = 3
      relight = 0
      wait = 50 + Math.random() * 40
    }
    if (darkT > 0) {
      darkT -= dt
      relight = 0
    } else if (relight < 1.5) relight += dt / 14
    lampMat.uniforms.uP.value = relight >= 1.5 ? 2 : relight * relight
  })
}
