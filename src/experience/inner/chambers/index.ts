import type { ChamberBuilder } from '../kit'
import { BATCH_A } from './batch-a'
import { BATCH_B } from './batch-b'
import { BATCH_C } from './batch-c'
import { BATCH_D } from './batch-d'
import { c12 } from './c12-surveillance'

/** Every chamber's builder, by its plan key (inner/plan.ts CHAMBERS). A chamber with no builder isn't built.
 * Each batch file belongs to one builder (so parallel work never touches the same file). */
export const BUILDERS: Partial<Record<string, ChamberBuilder>> = {
  surveillance: c12,
  ...BATCH_A,
  ...BATCH_B,
  ...BATCH_C,
  ...BATCH_D,
}
