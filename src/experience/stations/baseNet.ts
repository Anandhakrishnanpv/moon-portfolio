import * as THREE from 'three'
import { create } from 'zustand'

/**
 * The base's two networks (docs/LUNAR-BASE.md): power, by cable from the power station to every site; and
 * data, by radio — every site's antenna aimed at the comms hub's tower. Each site registers here once it
 * stands in the world (Sites.tsx); BaseNetwork.tsx lays the cables and aims the antennas when all are in.
 */
export type SiteNet = { port: THREE.Vector3 | null; antennas: THREE.Object3D[]; hubTop: THREE.Vector3 | null }
export const POWER_SITE = 'certifications'
export const COMMS_SITE = 'contact'

export const useBaseNet = create<{ sites: Record<string, SiteNet> }>(() => ({ sites: {} }))
export const baseNet = {
  register(id: string, s: SiteNet) {
    useBaseNet.setState((st) => ({ sites: { ...st.sites, [id]: s } }))
  },
}
