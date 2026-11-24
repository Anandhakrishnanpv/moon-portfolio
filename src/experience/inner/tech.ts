import * as THREE from 'three'
import { create } from 'zustand'

/**
 * The alien machines that can be worked (inner/machines.ts in the chambers, inner/FieldTech.tsx in the open):
 * where each stands, whether it's running, and which one is in reach. E works the nearest.
 */
export type Machine = {
  id: string
  label: string
  /** what E does to it: [when off, when on] */
  verb: [string, string]
  pos: THREE.Vector3
  reach: number
  on: boolean
  /** 0…1, eased: how far it has started */
  power: number
  /** its running sound (techSound.ts) */
  hum: Hum
  /** instead of switching on and off: does something, once */
  act?: () => void
  /** runs when it is switched */
  onSwitch?: (on: boolean) => void
}
export type Hum = { f: number; type: OscillatorType; ratio: number; lfo: number; noise: number; band: number }
export const machines = new Map<string, Machine>()
export const useTech = create<{ near: string | null; tick: number }>(() => ({ near: null, tick: 0 }))
export function nearest(p: THREE.Vector3) {
  let best: Machine | null = null,
    bd = Infinity
  for (const m of machines.values()) {
    const d = m.pos.distanceTo(p)
    if (d < m.reach && d < bd) {
      bd = d
      best = m
    }
  }
  return best
}
