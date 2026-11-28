import type * as THREE from 'three'

/** Stops three.js walking a hidden group's children every frame (it works out their matrices, seen or not). */
export function skipWhenHidden<T extends THREE.Object3D>(o: T): T {
  const base = o.updateMatrixWorld
  let was = true
  o.updateMatrixWorld = function (force?: boolean) {
    if (!this.visible) {
      was = false
      return
    }
    base.call(this, force || !was)
    was = true
  }
  return o
}
