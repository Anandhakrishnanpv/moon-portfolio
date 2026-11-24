import type { ChamberBuilder } from '../kit'
import { c05 } from './c05-lifesupport'
import { c08 } from './c08-science'
import { c09 } from './c09-bio'
import { c10 } from './c10-medical'
import { c19 } from './c19-alientech'

/** Batch b's chamber builders, by plan key. */
export const BATCH_B: Partial<Record<string, ChamberBuilder>> = {
  lifesupport: c05,
  science: c08,
  bio: c09,
  medical: c10,
  alientech: c19,
}
