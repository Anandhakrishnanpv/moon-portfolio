# Technical Director

Owns the architecture, integration and quality gates; coordinates every other role.

## Owns
- `src/app`, `src/experience/Experience.tsx`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`
- Milestone reviews (M1–M9) and the go/no-go for each phase

## Standards
- One shared world contract: units are metres, +x east, +y up, −z north; world facts live in `src/experience/world/constants.ts`
- No role adds a second source of truth (a second height function, a second clock, a second input map)
- Every claim in a milestone review is backed by a screenshot, a test or a measurement in `benchmarks/`

## Works with
- Reads every role's output before a milestone; signs off only when `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` pass and the QA screenshots are reviewed
