# Performance Engineer

FPS, memory and asset budgets (continuous; Phase 12).

## Owns
- `docs/PERFORMANCE.md`, `benchmarks/`, the profiling switches in `src/stores/profileFlags.ts`

## Standards
- Target: 60 FPS on the reference machine (Intel Iris Xe, 1600×900) at the default preset; every change that costs frame time is measured, not assumed
- Quality presets (low / medium / high) scale shadows, terrain detail, rock radius and pixel ratio

## Works with
- Blocks a milestone when a measured regression is unexplained
