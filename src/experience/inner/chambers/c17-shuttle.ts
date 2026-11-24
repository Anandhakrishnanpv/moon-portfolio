import * as THREE from 'three'
import type { ChamberBuilder } from '../kit'
import { at, bx, cy, hallShell, offDoor, V } from './c14-weapons'
import { craft } from './c16-hangar'

/**
 * 17 · SHUTTLE DOCKING BAY (Hangar District). A ring of six launch cradles round a drum of rock and hull: in
 * each, a shuttle on its sled, nose up, held by clamps on a pair of launch rails that climb the wall into the
 * dark of the vault, where they end in a launch collar. Beside every cradle an airlock frame in the wall, a
 * boarding gangway to the shuttle's side. Cargo arms stand between the cradles, moving slowly; a turntable in
 * the middle holds crates waiting to be loaded.
 * One cradle is empty — recently: its clamps sprung open, the bed still warm (a slow amber glow), the floor
 * scorched under the rails.
 * Moment: when you're near, the empty cradle's airlock door slides open a hand's width — and closes again.
 */
export const c17: ChamberBuilder = (k) => {
  const { mat } = k
  const R = k.r - 2
  const H = 18
  hallShell(k, { R, H, n: 12, door: 0.45, apex: k.h - 1, lamp: mat.cyan, lintel: 10 })
  const PHI = (68 * Math.PI) / 180
  const RC = R - 5 // cradle centre radius
  const Lr = (H + 3 - 0.6) / Math.sin(PHI)
  const N = 6
  const EMPTY = 3
  const warm = k.own(
    new THREE.ShaderMaterial({
      uniforms: { uT: k.uT },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uT; varying vec2 vUv;
void main(){
  float p = 0.55 + 0.45 * sin(uT * 0.6);
  float c = 1.0 - smoothstep(0.0, 0.5, length((vUv - 0.5) * vec2(1.0, 0.6)));
  gl_FragColor = vec4(vec3(1.4, 0.55, 0.16) * (0.12 + 0.55 * c * p), 1.0);
}`,
      toneMapped: false,
    }),
  )
  let emptyDoor: THREE.Mesh | null = null
  for (let i = 0; i < N; i++) {
    const a = Math.PI / 2 + 0.95 + (i * (Math.PI * 2 - 1.9)) / (N - 1)
    const Mp = new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition(Math.cos(a) * RC, 0, Math.sin(a) * RC)
    const Mr = Mp.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.6, -4)).multiply(new THREE.Matrix4().makeRotationX(-PHI))
    const inP = (g: THREE.BufferGeometry) => g.applyMatrix4(Mp) // in the cradle's floor frame (−z: centre)
    const inR = (g: THREE.BufferGeometry) => g.applyMatrix4(Mr) // in the rail's frame (+z: up the rail)
    const empty = i === EMPTY
    // the rails, their ties, the struts down to the floor, the collar at the top
    for (const s of [-1, 1]) k.add(inR(at(bx(0.4, 0.55, Lr), s * 1.3, 0, Lr / 2)), mat.dark)
    for (let d = 1; d < Lr; d += 2.2) k.add(inR(at(bx(3.3, 0.22, 0.35), 0, -0.3, d)), mat.worn)
    for (const d of [6, 12, 18]) {
      const y = 0.6 + d * Math.sin(PHI),
        z = -4 + d * Math.cos(PHI)
      for (const s of [-1, 1]) k.add(inP(at(bx(0.5, y, 0.5), s * 1.3, y / 2, z)), mat.worn, { solid: true })
      k.add(inP(at(bx(2.6, 0.35, 0.35), 0, y - 0.6, z)), mat.dark)
    }
    k.add(inR(at(new THREE.CylinderGeometry(2.3, 2.5, 2.4, 20, 1, true), 0, 1.4, Lr - 0.6, 0, Math.PI / 2)), mat.dark)
    k.add(inR(at(new THREE.TorusGeometry(2.45, 0.2, 6, 32), 0, 1.4, Lr - 1.8)), mat.gold)
    // the foot buffer
    k.add(inP(at(bx(3.4, 1.0, 1.0), 0, 0.5, -4.6)), mat.stone, { solid: true })
    k.add(inP(at(bx(0.3, 0.3, 0.05), 1.2, 0.8, -5.12)), empty ? mat.amber : mat.green)
    // the sled
    k.add(inR(at(bx(2.4, 0.5, 6.4), 0, 0.45, 5)), mat.dark)
    k.add(inR(at(bx(1.6, 0.06, 5.4), 0, 0.72, 5)), empty ? warm : mat.worn)
    // the clamps: closed on a shuttle, sprung open on the empty one
    for (const s of [-1, 1])
      for (const z of [3.2, 6.8]) {
        const th = empty ? -1.0 * s : 0.45 * s
        k.add(inR(at(at(bx(0.3, 1.7, 0.45), 0, 0.85, 0, 0, 0, th), s * 1.15, 0.7, z)), mat.worn)
        const tip = V(-Math.sin(th) * 1.7, Math.cos(th) * 1.7, 0)
        k.add(inR(at(bx(0.36, 0.22, 0.55), s * 1.15 + tip.x, 0.7 + tip.y, z)), empty ? mat.amber : mat.gold)
      }
    if (empty) {
      // scorch under the rails' foot
      const sc = new THREE.CircleGeometry(4.2, 32)
      sc.rotateX(-Math.PI / 2)
      sc.scale(0.8, 1, 1.3)
      k.add(inP(at(sc, 0, 0.1, -1.5)), mat.dark)
    } else {
      // the shuttle, nose up the rail
      const type = i % 2 ? 2 : 0
      const { parts, canopy } = craft(k, type)
      const m = Mr.clone()
        .multiply(new THREE.Matrix4().makeTranslation(0, 2.0, 5.2))
        .multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2))
        .multiply(new THREE.Matrix4().makeScale(0.82, 0.82, 0.82))
      for (const [g, mm] of parts) k.add(g.applyMatrix4(m), mm)
      k.add(canopy.applyMatrix4(m), mat.dark)
    }
    // the airlock in the wall beside it, and the gangway
    const AX = 4.2,
      AZ = R + 0.9 - RC
    k.add(inP(at(bx(0.6, 5, 0.9), AX - 1.6, 2.5, AZ)), mat.hull, { solid: true })
    k.add(inP(at(bx(0.6, 5, 0.9), AX + 1.6, 2.5, AZ)), mat.hull, { solid: true })
    k.add(inP(at(bx(3.8, 0.8, 0.9), AX, 5.4, AZ)), mat.hull)
    k.add(inP(at(bx(2.7, 0.14, 0.95), AX, 4.9, AZ)), mat.gold)
    k.add(inP(at(bx(0.3, 0.16, 0.1), AX + 1.1, 5.4, AZ - 0.5)), empty ? mat.amber : mat.green)
    const doorG = inP(at(bx(2.6, 4.4, 0.25), AX, 2.4, AZ + 0.2))
    if (empty) {
      const d = k.moving(new THREE.Mesh(doorG, mat.dark))
      emptyDoor = d
      k.add(inP(at(bx(2.6, 4.4, 0.1), AX, 2.4, AZ + 0.5)), mat.amberDim) // what's behind it
    } else k.add(doorG, mat.dark)
    // the gangway (a covered tube on a strut), from the airlock to the shuttle's flank
    const g0 = V(AX - 1.6, 3.4, AZ - 0.6),
      g1 = V(1.5, 5.6, -3.4)
    const len = g0.distanceTo(g1)
    const gw = bx(1.6, 1.8, len)
    gw.lookAt(g1.clone().sub(g0))
    const mid = g0.clone().add(g1).multiplyScalar(0.5)
    k.add(inP(gw.translate(mid.x, mid.y, mid.z)), empty ? mat.worn : mat.hull)
    k.add(inP(at(bx(0.35, mid.y - 0.9, 0.35), mid.x, (mid.y - 0.9) / 2, mid.z)), mat.dark, { solid: true })
    // a lamp mast for the cradle
    k.add(inP(at(bx(0.35, 9, 0.35), -3.2, 4.5, 2.6)), mat.dark, { solid: true })
    k.add(inP(at(bx(0.9, 0.3, 0.6), -3.0, 9.1, 2.3, 0, 0.5)), mat.dark)
    k.add(inP(at(bx(0.7, 0.06, 0.45), -3.0, 8.95, 2.2, 0, 0.5)), mat.cyan)
  }

  // ── The cargo arms between the cradles ──
  type Arm = { yaw: THREE.Group; up: THREE.Group; fore: THREE.Group; ph: number }
  const arms: Arm[] = []
  for (let i = 0; i < N - 1; i++) {
    const a = Math.PI / 2 + 0.95 + ((i + 0.5) * (Math.PI * 2 - 1.9)) / (N - 1)
    if (offDoor(a) < 0.8) continue
    const rr = RC + 1
    const x = Math.cos(a) * rr,
      z = Math.sin(a) * rr
    k.add(at(cy(1.0, 1.3, 1.0, 16), x, 0.5, z), mat.dark, { solid: true })
    k.add(at(cy(1.05, 1.05, 0.15, 16), x, 1.05, z), mat.gold)
    const yaw = k.moving(new THREE.Group())
    yaw.position.set(x, 1.1, z)
    yaw.rotation.y = Math.PI / 2 - a + Math.PI
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 1.0, 14), mat.hull)
    hub.position.y = 0.5
    yaw.add(hub)
    const up = new THREE.Group()
    up.position.y = 1.0
    yaw.add(up)
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.0, 0.7), mat.hull)
    l1.position.y = 2.5
    up.add(l1)
    const j1 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 14), mat.dark)
    j1.rotation.z = Math.PI / 2
    up.add(j1)
    const fore = new THREE.Group()
    fore.position.y = 5.0
    up.add(fore)
    const j2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.8, 14), mat.dark)
    j2.rotation.z = Math.PI / 2
    fore.add(j2)
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.0, 0.5), mat.gold)
    l2.position.y = 2.0
    fore.add(l2)
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.9, 0.5), mat.dark)
      f.position.set(s * 0.35, 4.3, 0)
      fore.add(f)
    }
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.1), mat.amber)
    lamp.position.set(0, 0.5, 0.45)
    yaw.add(lamp)
    arms.push({ yaw, up, fore, ph: i * 1.7 })
  }

  // ── The turntable in the middle with crates waiting ──
  k.add(at(cy(4.5, 4.6, 0.12, 48), 0, 0.14, 0), mat.dark, { floor: true })
  const t2 = new THREE.TorusGeometry(4.3, 0.08, 4, 64)
  t2.rotateX(Math.PI / 2)
  k.add(at(t2, 0, 0.21, 0), mat.gold)
  const table = k.moving(new THREE.Group())
  for (const [x, z, w, h, d, gold] of [
    [-1.6, -1.2, 1.8, 1.4, 1.4, 0],
    [-1.6, -1.2, 1.4, 0.9, 1.1, 1],
    [1.4, -1.6, 1.6, 1.2, 1.6, 0],
    [1.2, 1.4, 2.0, 1.0, 1.2, 1],
  ] as [number, number, number, number, number, number][]) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gold ? mat.gold : mat.hull)
    crate.position.set(x, 0.2 + h / 2 + (gold && x < 0 ? 1.4 : 0), z)
    table.add(crate)
  }
  k.solidGroup(table)

  let next = 15,
    open = 0
  k.onUpdate((t, dt, near) => {
    table.rotation.y = Math.sin(t * 0.05) * 0.3
    for (const a of arms) {
      a.up.rotation.x = -0.35 + Math.sin(t * 0.13 + a.ph) * 0.25
      a.fore.rotation.x = 1.3 + Math.sin(t * 0.17 + a.ph * 1.3) * 0.35
      a.yaw.rotation.y += Math.sin(t * 0.09 + a.ph) * dt * 0.06
    }
    next -= dt
    if (near && next < 0) {
      open = 4
      next = 32 + Math.random() * 30
    }
    open = Math.max(0, open - dt)
    if (emptyDoor) {
      // up a hand's width over a second, hold, close
      const u = open > 0 ? Math.min(1, (4 - open) * 1.2, open * 0.9) : 0
      emptyDoor.position.y = u * 0.7
    }
  })
}
