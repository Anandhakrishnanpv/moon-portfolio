import type { ChamberBuilder } from '../kit'
import { c03 } from './c03-core'
import { c04 } from './c04-engine'
import { c11 } from './c11-cryo'
import { c20 } from './c20-heart'

/** Batch d's chamber builders, by plan key: the Deep — the Power Core, the Engine Cathedral, the Cryogenic
 * Vault and the Heart of the Moon. */
export const BATCH_D: Partial<Record<string, ChamberBuilder>> = {
  core: c03,
  engine: c04,
  cryo: c11,
  heart: c20,
}
