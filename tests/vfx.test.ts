import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { DustSystem } from '../src/experience/vfx/dust'
import { MOON_GRAVITY } from '../src/experience/world/constants'

describe('lunar dust', () => {
  it('flies a vacuum parabola and lands back on the ground', () => {
    const d = new DustSystem(8)
    const p = new THREE.Vector3(0, 0.03, 0),
      v = new THREE.Vector3(1, 2, 0)
    d.emit(10, p, v, 0.03, 0.02) // (0.03 m above the ground, which is below along the local vertical, +y here)
    const land = d.points.geometry.getAttribute('aTime').getY(0)
    // y(t) = 0.03 + 2t − g t²/2 = 0 at landing.
    expect(0.03 + 2 * land - 0.5 * MOON_GRAVITY * land * land).toBeCloseTo(0, 6)
    // A 2 m/s upward throw rises v²/2g ≈ 1.23 m on the Moon (0.2 m on Earth).
    expect((v.y * v.y) / (2 * MOON_GRAVITY)).toBeCloseTo(1.23, 2)
  })

  it('reuses its buffer as a ring and uploads only what changed', () => {
    const d = new DustSystem(4)
    const cam = new THREE.PerspectiveCamera(60)
    for (let i = 0; i < 6; i++) d.emit(i, new THREE.Vector3(i, 0, 0), new THREE.Vector3(0, 1, 0), 0, 0.02)
    const pos = d.points.geometry.getAttribute('position') as THREE.InterleavedBufferAttribute
    expect(pos.getX(0)).toBe(4) // grains 4 and 5 overwrote slots 0 and 1
    expect(pos.getX(1)).toBe(5)
    d.update(6, cam, 720)
    // Each of the three GPU copies gets the grains it is missing, in turn.
    expect(pos.data.version).toBeGreaterThan(0)
    d.emit(7, new THREE.Vector3(9, 0, 0), new THREE.Vector3(0, 1, 0), 0, 0.02)
    d.update(7, cam, 720)
    const next = d.points.geometry.getAttribute('position') as THREE.InterleavedBufferAttribute
    expect(next.data).not.toBe(pos.data) // drawn from the next copy
    expect(next.data.updateRanges.length).toBe(0) // (it had never been uploaded: a full upload)
  })
})
