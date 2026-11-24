/**
 * Hooks from the progression (inner/Gates.tsx) into the chambers that respond to it: the Power Core waking
 * and the Heart's seal opening (chambers 3 and 20 set these when they're built). `k01` is where the gate's
 * state wants it (0 or 1); the chamber eases toward it itself.
 */
export const hollowHooks = {
  coreAwake: (k01: number, dt: number) => void [k01, dt],
  heartOpen: (k01: number, dt: number) => void [k01, dt],
}
