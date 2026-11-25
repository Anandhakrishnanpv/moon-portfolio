import { cinema } from '../world/cinema'
import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { currentTarget, useCustomWaypoint, WAYPOINT_REACHED } from '../../systems/route/target'
import { useReveal } from '../../stores/reveal'
import { useOnFoot } from '../../systems/player/onFoot'
import { guide, marker, updateGuide } from '../../systems/route/guide'
import { STEP } from '../../systems/route/route'
import { CENTRE, groundPoint } from '../world/planet'
import { useCinematic } from '../camera/cinematic'
import type { RoverPose } from '../rover/RoverVehicle'

const SAMPLES = 64 // route points drawn: ~95 m ahead
const HALF_W = 1 // m: half the ribbon's width
const LIFT = 0.1 // m above the ground (at the terrain's finest detail)
const A_LAT = 3.2 // m/s²: the sideways grip the advice assumes (comfortable, below the limit)
const A_BRAKE = 2.6 // m/s²: the braking it assumes
const V_MAX = 10 // m/s: turbo's top speed
const V_ARRIVE = 3 // m/s at the station

/** Each route's ribbon edges (world xyz, left then right, per route point), filled in as they come into view. */
const edgeCache = new WeakMap<object, Float32Array>()

const BLUE = new THREE.Color('#3fa9ff'),
  YELLOW = new THREE.Color('#ffc53d'),
  RED = new THREE.Color('#ff3b30')

/**
 * The way to the next waypoint, drawn on the ground as a racing game's driving line: a ribbon of
 * chevrons scrolling along the planned route (systems/route/guide.ts — round massifs and steep crater
 * walls, not straight over them), ~95 m ahead of the player. Its colour is the advice for the rover's
 * speed: blue where it can keep going, yellow to ease off, red to brake — worked out from how sharp the
 * bends ahead are and how fast it's going (on foot it stays blue). It fades in at the player's feet and
 * out ahead, and ends at the station. Hidden before the game starts, in the cinematic camera and at the
 * station itself.
 */
export function WaypointGuide({ player, rover }: { player: React.RefObject<RoverPose>; rover: React.RefObject<RoverPose> }) {
  const { mesh, geo, mat } = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const n = SAMPLES * 2
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute(
      'aV',
      new THREE.BufferAttribute(
        Float32Array.from({ length: n }, (_, i) => (i % 2 ? 1 : -1)),
        1,
      ),
    )
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
    const idx: number[] = []
    for (let i = 0; i < SAMPLES - 1; i++) {
      const a = 2 * i
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
    geo.setIndex(idx)
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uLen: { value: 1 }, uEnd: { value: 0 } },
      vertexShader: /* glsl */ `
attribute float aS; attribute float aV; attribute vec3 color;
varying float vS; varying float vV; varying vec3 vCol; varying float vNear;
void main() {
  vS = aS; vV = aV; vCol = color;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // Drawn a little toward the camera, so the ground's finest bumps (between the samples) never poke
  // through it; it's flat on the ground, so this doesn't show.
  mv.xyz *= max(0.0, 1.0 - 0.45 / max(length(mv.xyz), 0.5));
  vNear = smoothstep(2.5, 6.0, -mv.z); // (gone right by the lens: it would sweep across the screen)
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform float uTime; uniform float uLen; uniform float uEnd;
varying float vS; varying float vV; varying vec3 vCol; varying float vNear;
void main() {
  float av = abs(vV);
  // Chevrons pointing along the way (every 2.4 m), gliding forward: a crisp leading edge and a soft glow
  // trailing behind it, so they read as light on the ground, not as painted stripes.
  float x = fract(vS / 2.4 + av * 0.42 - uTime * 0.6);
  float w = fwidth(vS / 2.4) * 2.0 + 0.015;
  float head = smoothstep(0.0, w + 0.03, x);
  float tail = 1.0 - smoothstep(0.06, 0.42, x);
  float chev = head * tail * tail;
  // (eased away where they'd get finer than a few pixels: no shimmer far ahead)
  chev *= 1.0 - smoothstep(0.12, 0.35, w);
  // Arrows strongest down the middle; the sides feathered out (no hard rim).
  chev *= 1.0 - smoothstep(0.55, 0.95, av);
  float side = 1.0 - smoothstep(0.55, 1.0, av);
  float rim = smoothstep(0.7, 0.88, av) * (1.0 - smoothstep(0.88, 1.0, av));
  // In at the feet, out ahead (or right up to the station when it's in view).
  float fade = smoothstep(1.5, 8.0, vS) * mix(1.0 - smoothstep(uLen - 35.0, uLen, vS), 1.0, uEnd);
  // (about half as present as before: a hint on the ground, the ground still showing through)
  float a = (0.06 + 0.34 * chev + 0.08 * rim) * side * fade * vNear;
  gl_FragColor = vec4(vCol * (0.8 + 0.3 * chev), a);
}`,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    return { mesh, geo, mat }
  }, [])
  const v = useMemo(
    () => ({
      t: new THREE.Vector3(),
      up: new THREE.Vector3(),
      side: new THREE.Vector3(),
      q: new THREE.Vector3(),
      c: new THREE.Color(),
      vAllow: new Float32Array(SAMPLES),
      kap: new Float32Array(SAMPLES),
    }),
    [],
  )

  const { gl, camera: eye, scene } = useThree()
  useEffect(() => {
    // (not on its first showing: that held the picture for half a second at the start)
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
    const prev = gl.getRenderTarget()
    gl.setRenderTarget(rt)
    gl.compile(mesh, eye, scene)
    gl.setRenderTarget(prev)
    rt.dispose()
  }, [gl, mesh, eye, scene])
  useFrame(({ clock, camera }, dt) => {
    const p = player.current
    const t = currentTarget()
    // The map waypoint, reached: cleared (the guide goes back to the stations).
    if (t && t.kind === 'waypoint' && p.ready && p.position.distanceTo(t.pos) < WAYPOINT_REACHED) {
      useCustomWaypoint.getState().set(null)
      return
    }
    if (p.ready) updateGuide(p.position, t, Math.min(dt, 0.1))
    // The destination marker's place on screen (components/WaypointMarker.tsx): above the target.
    // (not in the hidden cave: the line would run through its rock in the dark, and there's nowhere to go but out)
    const on = p.ready && !!t && useReveal.getState().stage === 'done' && !useCinematic.getState().on && cinema.cave < 0.05
    marker.visible = on && p.position.distanceTo(t!.pos) > 12
    if (marker.visible && t) {
      v.q.copy(t.pos).sub(CENTRE).normalize()
      v.t.copy(t.pos).addScaledVector(v.q, t.kind === 'station' ? 6.5 : t.kind === 'gate' ? 8.5 : 2.5)
      v.up.copy(v.t).applyMatrix4(camera.matrixWorldInverse)
      marker.behind = v.up.z > 0
      v.t.project(camera)
      marker.x = marker.behind ? -v.t.x : v.t.x
      marker.y = marker.behind ? -v.t.y : v.t.y
      marker.key = t.key
      marker.title = t.title
      marker.kind = t.kind
      marker.pos.copy(t.pos)
    }
    mat.uniforms.uTime.value = clock.elapsedTime
    const r = guide.route
    const show =
      p.ready &&
      r &&
      t &&
      guide.goal === t.key &&
      useReveal.getState().stage === 'done' &&
      !useCinematic.getState().on &&
      cinema.cave < 0.05 &&
      p.position.distanceTo(t.pos) > 7
    if (!show) {
      // (behind the loader it is drawn once, as nothing: the graphics card finishes its shader only at a first drawing)
      mesh.visible = useReveal.getState().stage === 'loading'
      geo.setDrawRange(0, 6)
      return
    }
    mesh.visible = true
    const i0 = guide.at
    const count = Math.min(SAMPLES, r.points.length - i0)
    if (count < 2) {
      mesh.visible = false
      return
    }
    const pos = geo.getAttribute('position') as THREE.BufferAttribute
    const sAttr = geo.getAttribute('aS') as THREE.BufferAttribute
    const col = geo.getAttribute('color') as THREE.BufferAttribute
    const s0 = r.cum[i0] // (distances from the player's spot on the route)

    // Speed advice: how sharp each bend is, the speed it allows, and, working back from the far end,
    // the speed it's still possible to brake down to each one from.
    for (let k = 0; k < count; k++) {
      const a = r.dirs[Math.max(0, i0 + k - 2)],
        b = r.dirs[i0 + k],
        c = r.dirs[Math.min(r.dirs.length - 1, i0 + k + 2)]
      const t1 = v.t.copy(b).sub(a),
        t2 = v.q.copy(c).sub(b)
      const l1 = t1.length(),
        l2 = t2.length()
      v.kap[k] = l1 > 1e-9 && l2 > 1e-9 ? t1.angleTo(t2) / (2 * STEP) : 0
    }
    const reachesEnd = i0 + count >= r.points.length
    for (let k = count - 1; k >= 0; k--) {
      // (smooth the curvature a little: the route's corners are rounded, but its samples are close)
      const kap = Math.max(v.kap[k], k > 0 ? v.kap[k - 1] * 0.8 : 0, k < count - 1 ? v.kap[k + 1] * 0.8 : 0)
      let allow = Math.min(V_MAX, kap > 1e-4 ? Math.sqrt(A_LAT / kap) : V_MAX)
      const after = k === count - 1 ? (reachesEnd ? V_ARRIVE : V_MAX) : v.vAllow[k + 1]
      allow = Math.min(allow, Math.sqrt(after * after + 2 * A_BRAKE * STEP))
      v.vAllow[k] = allow
    }
    const onFoot = useOnFoot.getState().onFoot
    const speed = onFoot ? 0 : Math.max(0, rover.current.speed)

    for (let k = 0; k < count; k++) {
      const i = i0 + k
      // The ribbon's two edges on the ground at this point: the same for the route's whole life, so worked
      // out once (fine ground heights are the costly part) and kept with the route.
      let edges = edgeCache.get(r)
      if (!edges) edgeCache.set(r, (edges = new Float32Array(r.points.length * 6).fill(NaN)))
      if (edges[6 * i] !== edges[6 * i]) {
        const g = r.points[i]
        v.up.copy(g).sub(CENTRE).normalize()
        v.t.copy(r.points[Math.min(r.points.length - 1, i + 1)]).sub(r.points[Math.max(0, i - 1)])
        v.side.crossVectors(v.t, v.up).normalize()
        for (let e = 0; e < 2; e++) {
          v.q.copy(g).addScaledVector(v.side, e ? HALF_W : -HALF_W)
          groundPoint(v.q, v.q, 0.15).addScaledVector(v.up, LIFT)
          v.q.toArray(edges, 6 * i + 3 * e)
        }
      }
      for (let e = 0; e < 2; e++) {
        const o = 6 * i + 3 * e
        pos.setXYZ(2 * k + e, edges[o], edges[o + 1], edges[o + 2])
        sAttr.setX(2 * k + e, r.cum[i] - s0)
      }
      // Blue → yellow → red as the speed over the advice grows.
      const over = speed - v.vAllow[k]
      if (over < 0.4) v.c.copy(BLUE)
      else if (over < 2) v.c.copy(BLUE).lerp(YELLOW, Math.min(1, (over - 0.4) / 0.9))
      else v.c.copy(YELLOW).lerp(RED, Math.min(1, (over - 2) / 1.2))
      col.setXYZ(2 * k, v.c.r, v.c.g, v.c.b)
      col.setXYZ(2 * k + 1, v.c.r, v.c.g, v.c.b)
    }
    geo.setDrawRange(0, (count - 1) * 6)
    pos.needsUpdate = sAttr.needsUpdate = col.needsUpdate = true
    mat.uniforms.uLen.value = r.cum[i0 + count - 1] - s0
    mat.uniforms.uEnd.value = reachesEnd ? 1 : 0
  })
  return <primitive object={mesh} />
}
