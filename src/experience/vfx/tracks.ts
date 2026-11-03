import * as THREE from 'three'
import { dirOf, frameAt } from '../world/planet'

/**
 * Wheel tracks: where the wheels have pressed into the regolith, kept in a texture laid over the ground
 * around the rover (80 m square, ~4 cm texels). Each texel holds how deep the wheel pressed, which way
 * it was rolling and how far in from the track's edge — enough for the terrain shader (terrainMaterial.ts) to
 * draw the rut and the chevron tread of the wire-mesh tyre, lit by the Sun like the rest of the ground.
 *
 * The map is centred on the rover and re-centred (its contents shifted) as the rover drives, so the
 * tracks stay laid where they were made. Tracks older than the map's reach are forgotten.
 *
 * On the little moon the map lies on the ground's tangent plane at its centre O (axes e1, e2 along the
 * ground). When it re-centres, its axes are carried over the surface with it (parallel transport), so the
 * old tracks stay put: within the map's 40 m reach the plane and the curved ground differ by centimetres.
 */

export const TRACK_SIZE = 80 // m
const RES = 2048
const RECENTER = 14 // m from the centre before the map shifts

/** Shared with the terrain material (read in its shader). */
export const trackUniforms = {
  uTrack: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) as THREE.Texture },
  uTrackO: { value: new THREE.Vector3(0, -1e6, 0) }, // the map's centre (world)
  uTrackE1: { value: new THREE.Vector3(1, 0, 0) }, // its axes along the ground
  uTrackE2: { value: new THREE.Vector3(0, 0, 1) },
  uTrackSize: { value: TRACK_SIZE },
}
trackUniforms.uTrack.value.needsUpdate = true

const fullQuad = () => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  return g
}

/** A stamp, in map coordinates (m along e1 and e2 from the map's centre). */
export interface Stamp {
  x: number
  z: number
  dirX: number
  dirZ: number
  length: number // m along the track
  width: number // m across
  depth: number // 0…1.5
}

export class TrackMap {
  private rts: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private cur = 0
  readonly origin = new THREE.Vector2(-TRACK_SIZE / 2, -TRACK_SIZE / 2) // the corner, in map coordinates
  readonly O = new THREE.Vector3()
  readonly e1 = new THREE.Vector3(1, 0, 0)
  readonly e2 = new THREE.Vector3(0, 0, 1)
  private up = new THREE.Vector3(0, 1, 0)
  private tmp = new THREE.Vector3()
  private rot = new THREE.Quaternion()
  private scene = new THREE.Scene()
  private camera = new THREE.Camera()
  private stamps: THREE.InstancedMesh
  private iData: Float32Array // per stamp: x, z, dirX, dirZ
  private iSize: Float32Array // per stamp: halfLength, halfWidth, depth
  private copy: THREE.Mesh
  private copyScene = new THREE.Scene()
  private copyMat: THREE.ShaderMaterial
  private started = false

  constructor(readonly maxStamps = 12) {
    const rt = () =>
      new THREE.WebGLRenderTarget(RES, RES, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        depthBuffer: false,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: false,
      })
    this.rts = [rt(), rt()]
    // Stamps: oriented rectangles drawn straight into map space (the vertex shader ignores the camera).
    const quad = new THREE.BufferGeometry()
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    quad.setIndex([0, 1, 2, 0, 2, 3])
    const g = quad
    this.iData = new Float32Array(maxStamps * 4)
    this.iSize = new Float32Array(maxStamps * 3)
    g.setAttribute('iData', new THREE.InstancedBufferAttribute(this.iData, 4).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iSize', new THREE.InstancedBufferAttribute(this.iSize, 3).setUsage(THREE.DynamicDrawUsage))
    const stampMat = new THREE.ShaderMaterial({
      uniforms: { uOrigin: { value: this.origin }, uSize: { value: TRACK_SIZE } },
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
uniform vec2 uOrigin; uniform float uSize;
attribute vec4 iData; attribute vec3 iSize;
varying float vAcross; varying vec3 vOut;
void main() {
  vec2 dir = iData.zw, side = vec2(-dir.y, dir.x);
  vec2 w = iData.xy + dir * position.x * iSize.x + side * position.y * iSize.y;
  vAcross = position.y;
  vOut = vec3(iSize.z, dir * 0.5 + 0.5);
  gl_Position = vec4((w - uOrigin) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`,
      // (r: depth, g/b: rolling direction, a: how far in from the track's edge, 1 under the middle of the
      // tyre falling to 0 at its edges — like the empty map around it, so filtering blends smoothly)
      fragmentShader: /* glsl */ `
varying float vAcross; varying vec3 vOut;
void main() { gl_FragColor = vec4(vOut, 1.0 - abs(vAcross)); }`,
    })
    this.stamps = new THREE.InstancedMesh(g, stampMat, maxStamps)
    this.stamps.frustumCulled = false
    this.scene.add(this.stamps)
    // Shifting the map: copy the old one at an offset (clearing what falls outside).
    this.copyMat = new THREE.ShaderMaterial({
      uniforms: { uPrev: { value: null }, uShift: { value: new THREE.Vector2() } },
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
uniform sampler2D uPrev; uniform vec2 uShift; varying vec2 vUv;
void main() {
  vec2 uv = vUv + uShift;
  gl_FragColor = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? vec4(0.0) : texture2D(uPrev, uv);
}`,
    })
    this.copy = new THREE.Mesh(fullQuad(), this.copyMat)
    this.copy.frustumCulled = false
    this.copyScene.add(this.copy)
  }

  private get target() {
    return this.rts[this.cur]
  }

  /** Map coordinates (m along e1, e2 from the centre) of world point p. */
  coords(p: THREE.Vector3, out: THREE.Vector2) {
    this.tmp.copy(p).sub(this.O)
    return out.set(this.tmp.dot(this.e1), this.tmp.dot(this.e2))
  }

  /** Keeps the map centred near world point p; call before stamping. */
  follow(gl: THREE.WebGLRenderer, p: THREE.Vector3) {
    const texel = TRACK_SIZE / RES
    if (!this.started) {
      this.started = true
      const f = frameAt(p)
      this.O.copy(p)
      this.e1.copy(f.east)
      this.e2.copy(f.south)
      this.up.copy(f.up)
      this.clear(gl)
      // Compile both shaders now (at load), not on the first stamp or shift mid-drive (a visible freeze).
      // (Into the map's own target: a shader drawn off-screen is a different program from on-screen.)
      const prev = gl.getRenderTarget()
      gl.setRenderTarget(this.target)
      gl.compile(this.scene, this.camera)
      gl.compile(this.copyScene, this.camera)
      gl.setRenderTarget(prev)
    } else {
      this.tmp.copy(p).sub(this.O)
      const s = this.tmp.dot(this.e1),
        t = this.tmp.dot(this.e2)
      if (Math.abs(s) > RECENTER || Math.abs(t) > RECENTER) {
        // Shift by whole texels (no blurring), then carry the axes over the surface to the new centre.
        const ds = Math.round(s / texel) * texel,
          dt = Math.round(t / texel) * texel
        const prev = this.target
        this.cur = 1 - this.cur
        this.copyMat.uniforms.uPrev.value = prev.texture
        this.copyMat.uniforms.uShift.value.set(ds / TRACK_SIZE, dt / TRACK_SIZE)
        this.render(gl, this.copyScene)
        this.O.addScaledVector(this.e1, ds).addScaledVector(this.e2, dt)
        const up = dirOf(this.O, this.tmp)
        this.rot.setFromUnitVectors(this.up, up)
        this.up.copy(up)
        this.e1.applyQuaternion(this.rot)
        this.e2.applyQuaternion(this.rot)
      }
    }
    trackUniforms.uTrack.value = this.target.texture
    trackUniforms.uTrackO.value.copy(this.O)
    trackUniforms.uTrackE1.value.copy(this.e1)
    trackUniforms.uTrackE2.value.copy(this.e2)
  }

  /** Presses this frame's wheel stamps into the map. */
  stamp(gl: THREE.WebGLRenderer, list: Stamp[]) {
    const n = Math.min(list.length, this.maxStamps)
    if (!n || !this.started) return
    for (let i = 0; i < n; i++) {
      const s = list[i]
      this.iData.set([s.x, s.z, s.dirX, s.dirZ], i * 4)
      this.iSize.set([s.length / 2, s.width / 2, s.depth], i * 3)
    }
    const g = this.stamps.geometry
    g.getAttribute('iData').needsUpdate = true
    g.getAttribute('iSize').needsUpdate = true
    this.stamps.count = n
    this.render(gl, this.scene)
  }

  private clear(gl: THREE.WebGLRenderer) {
    const prev = gl.getRenderTarget()
    const color = gl.getClearColor(new THREE.Color()),
      alpha = gl.getClearAlpha()
    gl.setClearColor(0x000000, 0)
    for (const rt of this.rts) {
      gl.setRenderTarget(rt)
      gl.clear(true, false, false)
    }
    gl.setClearColor(color, alpha)
    gl.setRenderTarget(prev)
  }

  private render(gl: THREE.WebGLRenderer, what: THREE.Object3D) {
    const prev = gl.getRenderTarget(),
      auto = gl.autoClear
    gl.autoClear = false
    gl.setRenderTarget(this.target)
    gl.render(what, this.camera)
    gl.setRenderTarget(prev)
    gl.autoClear = auto
  }

  dispose() {
    for (const rt of this.rts) rt.dispose()
    this.stamps.geometry.dispose()
    ;(this.stamps.material as THREE.Material).dispose()
    this.copy.geometry.dispose()
    this.copyMat.dispose()
  }
}
