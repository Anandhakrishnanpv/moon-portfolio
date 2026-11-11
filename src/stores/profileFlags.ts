/**
 * Profiling switches, read once from the URL: `?x=noshadow,noaa,…` turns single costs off (or `logdepth` on) so their
 * share of the frame can be measured (docs/PERFORMANCE.md). They never change the default experience.
 */
const raw = typeof location !== 'undefined' ? (new URLSearchParams(location.search).get('x') ?? '') : ''
const set = new Set(raw.split(',').filter(Boolean))
export const flag = (
  name:
    | 'logdepth'
    | 'noshadow'
    | 'noaa'
    | 'norover'
    | 'norocks'
    | 'nostations'
    | 'nosky'
    | 'nomilky'
    | 'nostars'
    | 'nosun'
    | 'noearth'
    | 'nodust'
    | 'notracks'
    | 'noterrain'
    | 'noperf'
    | 'notimer'
    | 'dash'
    | 'fixres'
    | 'dpr1'
    | 'skipstart',
) => set.has(name)
