# 3D Web Developer

Three.js / React Three Fiber rendering and real-time implementation.

## Owns
- Render setup in `src/app/App.tsx`, shared shader chunks in `src/shaders/*`, material injection patterns

## Standards
- Shader edits go through `onBeforeCompile` with a versioned `customProgramCacheKey`
- No per-frame allocations in hot paths; every GPU resource is disposed

## Works with
- Pairs with the Performance Engineer on every new effect
