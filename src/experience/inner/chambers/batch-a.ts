import type { ChamberBuilder } from '../kit'
import { c01 } from './c01-command'
import { c02 } from './c02-navigation'
import { c06 } from './c06-comms'
import { c07 } from './c07-ai'
import { c13 } from './c13-intel'

/** Batch a's chamber builders, by plan key. */
export const BATCH_A: Partial<Record<string, ChamberBuilder>> = {
  command: c01,
  navigation: c02,
  comms: c06,
  ai: c07,
  intel: c13,
}
