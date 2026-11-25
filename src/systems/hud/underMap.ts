import * as THREE from 'three'
import { create } from 'zustand'
import { cinema } from '../../experience/world/cinema'
import { dirOfLocal, TUBE } from '../../experience/world/cavePlace'

/**
 * The map under the ground: what the minimap (components/Minimap.tsx) and the map (components/UnderMap.tsx) draw
 * when you are in the cave, the Throat or the nest. The cave's passage is known here; the rest is filled in by the
 * inner world when it loads (inner/underMapData.ts), so none of it weighs on the surface.
 */
export type Way = { id: string; pts: THREE.Vector3[]; w: number[]; gate: string | null }
export type Place = { id: string; name: string; n?: number; at: THREE.Vector3; r: number; kind: 'chamber' | 'cavern' | 'junction'; color: string }
export const underMap = {
  ways: [] as Way[],
  places: [] as Place[],
  throat: [] as THREE.Vector3[],
  /** the way to the objective, from you on */
  route: [] as THREE.Vector3[],
  goal: null as { at: THREE.Vector3; name: string } | null,
  /** what hunts you, when it can be heard moving: how loud (0…1) */
  contact: null as { at: THREE.Vector3; k: number } | null,
  open: (() => false) as (gate: string) => boolean,
}
/** Which map you're on. */
export const underLevel = (): 'surface' | 'cave' | 'throat' | 'nest' => (cinema.inner > 0 ? (cinema.innerOpen > 0.5 ? 'nest' : 'throat') : cinema.cave > 0.35 ? 'cave' : 'surface')
/** For the HUD: where you are, and what to do next. */
export const useUnder = create<{ level: 'surface' | 'cave' | 'throat' | 'nest'; place: string; sub: string; objective: string; title: { id: number; name: string; sub: string } | null }>(() => ({
  level: 'surface',
  place: '',
  sub: '',
  objective: '',
  title: null,
}))
let cave: Way | null = null
/** The cave's passage, from the crater to the research hall's end. */
export function caveWay(R: number, centre: THREE.Vector3): Way {
  return (cave ??= {
    id: 'cave',
    pts: TUBE.map((t) => new THREE.Vector3(...dirOfLocal(t[0], t[1])).multiplyScalar(R).add(centre)),
    w: TUBE.map((t) => (t[3] as number | undefined) ?? 4),
    gate: null,
  })
}
