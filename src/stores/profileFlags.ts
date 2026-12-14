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
    | 'nolife'
    | 'nonpc'
    | 'nobloom'
    | 'noaa'
    | 'norover'
    | 'norocks'
    | 'nostations'
    | 'nosky'
    | 'nomilky'
    | 'nostars'
    | 'nomother'
    | 'nofleet' // (profiling: the mothership's fleet of craft left out)
    | 'nosat' // (profiling: the relay satellite left out)
    | 'noskull' // (profiling: the giant's skull by the hover bike left out)
    | 'day' // (QA: the clock held at the designed morning, world/daynight.ts)
    | 'night' // (QA: the clock held at midnight)
    | 'nominis' // (profiling: the mini workers, their villages and the Crack left out)
    | 'noworkers' // (profiling: the worker rovers and their lanes left out)
    | 'nocave'
    | 'noinner'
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
    | 'skipstart'
    | 'nowebgl' // (testing: act as if the browser has no WebGL 2)
    | 'noorbit' // (the launch page without the moon from orbit)
    | 'noglobe' // (profiling: the orbit's globe not made)
    | 'norocket' // (the rocket by the Certifications station left out)
    | 'nocomic' // (the comic edition's ink, banded tones and print slip off: the photographic look)
    | 'noink' // (the ink outlines off)
    | 'notoon' // (the banded tones and halftone off)
    | 'noreal' // (the globe without NASA's Moon maps: the procedural one)
    | 'portrait' // (the vertical site at a portrait size even without a touch screen: testing)
    | 'noportrait' // (the full experience on an upright phone)
    | 'tour3d' // ("View the work" as the old tour over the 3D world, not the work page)
    | 'igpu' // (testing: treat this GPU as integrated graphics, whatever it is)
    | 'cel' // (the world cel-shaded: off by default)
    | 'comic' // (the world's comic ink and grade: off by default)
    | 'nocel' // (smooth light: the cel shading off, app/celShading.ts)
    | 'toon' // (the banded tones and halftone on: off by default since the look review, 2026-12-01)
    | 'mobile' // (testing: the phone's graphics profile on a desktop)
    | 'touch' // (testing: show the touch controls on a desktop)
    | 'withstart' // (testing: show the start page even in headless Chrome)
    | 'nograde', // (the film grade, vignette, grain and lens flare off: app/RenderPipeline.tsx)
) => set.has(name)
