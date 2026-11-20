import * as THREE from 'three'
import { create } from 'zustand'
import { CENTRE, PLANET_R } from '../../experience/world/planet'
import type { MapBakeRequest } from './mapBake.worker'

/**
 * The pause map (components/PauseMap.tsx): whether it's open, and its picture of the whole moon baked once
 * in a worker (mapBake.worker.ts) soon after the game starts, so it's ready the first time it opens.
 *
 * Map coordinates are the stations' chart (metres from the landing point along the ground, x east,
 * z south): an azimuthal map round the landing point reaching right round to the far side's pole.
 */
export const MAP_RADIUS = Math.round(PLANET_R * Math.PI) // m: the whole moon
export const MAP_SIZE = 768 // px

export const useMap = create<{ open: boolean; set: (open: boolean) => void }>((set) => ({ open: false, set: (open) => set({ open }) }))

let picture: HTMLCanvasElement | null = null
let started = false
const ready = new Set<() => void>()

/** Starts the bake (once); `done` is called when the picture is ready. */
export function bakeMap(done?: () => void) {
  if (picture) {
    done?.()
    return
  }
  if (done) ready.add(done)
  if (started) return
  started = true
  const w = new Worker(new URL('./mapBake.worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = (e: MessageEvent<Uint8ClampedArray<ArrayBuffer>>) => {
    const c = document.createElement('canvas')
    c.width = c.height = MAP_SIZE
    c.getContext('2d')!.putImageData(new ImageData(e.data, MAP_SIZE, MAP_SIZE), 0, 0)
    picture = c
    w.terminate()
    for (const fn of ready) fn()
    ready.clear()
  }
  w.postMessage({ radius: MAP_RADIUS, size: MAP_SIZE } satisfies MapBakeRequest)
}
export const mapPicture = () => picture

const d = new THREE.Vector3()
/** A world point's place on the chart (m): [x east, z south]. */
export function toChart(p: THREE.Vector3): [number, number] {
  d.copy(p).sub(CENTRE).normalize()
  const a = Math.acos(THREE.MathUtils.clamp(d.y, -1, 1))
  const s = Math.hypot(d.x, d.z)
  if (s < 1e-9) return [0, 0]
  return [(d.x / s) * a * PLANET_R, (d.z / s) * a * PLANET_R]
}
