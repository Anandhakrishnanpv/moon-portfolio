import type { ChamberBuilder } from '../kit'
import { c14 } from './c14-weapons'
import { c15 } from './c15-shield'
import { c16 } from './c16-hangar'
import { c17 } from './c17-shuttle'
import { c18 } from './c18-dormitories'

/** Batch c's chamber builders, by plan key (filled in by its builder). */
export const BATCH_C: Partial<Record<string, ChamberBuilder>> = {
  weapons: c14,
  shield: c15,
  hangar: c16,
  shuttle: c17,
  dormitories: c18,
}
