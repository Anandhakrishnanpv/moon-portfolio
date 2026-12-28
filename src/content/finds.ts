/**
 * Places to find, away from the stations: real machines of spaceflight standing out on the plain (NASA's own models,
 * docs/ASSETS.md). Chart metres (x east, z south of the landing point) on this moon, found by a search over the open
 * ground (2026-12-16): level to within ~1 m across 24 m, 55 m or more from every station, 60 m from the villages, and
 * clear of the worker lanes, the loop road, the race, the cave's mouth and the Crack. Checked in tests/finds.test.ts.
 * Marked on the map; coming within FIND_R shows its card and counts it found (systems/collect/finds.ts).
 */
export interface Find {
  id: string
  name: string
  x: number
  z: number
  /** m: its card shows from this near (FIND_R if not given). */
  r?: number
  /** What it is, and what is true of the real one. */
  text: string
  models: { model: string; height: number; at: [number, number]; yaw: number; stand?: number }[]
  props?: { prop: string; at: [number, number]; y?: number; yaw?: number; s?: number; lean?: [number, number] }[]
}
export const FIND_R = 26

export const FINDS: Find[] = [
  {
    id: 'saturn',
    name: 'Saturn V',
    x: 135,
    z: 105,
    r: 48,
    text: 'The rocket that carried nine crews to the Moon between 1968 and 1972. The real one stood 110.6 m tall; this one stands 45 m, so you can find your way by it.',
    models: [{ model: 'saturn', height: 45, at: [0, 0], yaw: 0.4 }],
    props: [
      { prop: 'utility', at: [6.4, 2], yaw: 0.9 },
      { prop: 'floodlight', at: [7.5, -4], yaw: -1.1, s: 1.6 },
      { prop: 'floodlight', at: [-7.2, 4.4], yaw: 2.1, s: 1.6 },
      { prop: 'toolchest', at: [5.9, 3.4], yaw: 0.7 },
    ],
  },
  {
    id: 'viking',
    name: 'Viking lander',
    x: -120,
    z: -210,
    text: 'A copy of the Viking lander. The real pair came down on Mars in 1976, and Viking 1 kept sending until November 1982, more than six years.',
    models: [{ model: 'viking', height: 2.6, at: [0, 0], yaw: 0.9 }],
    props: [
      { prop: 'camera', at: [3.6, 2.2], yaw: -2.1 },
      { prop: 'instrument', at: [3.2, 3.2], yaw: 0.6, s: 1.4 },
    ],
  },
  {
    id: 'mine',
    name: 'Regolith mine',
    x: 75,
    z: 270,
    text: "NASA's RASSOR robots dig with a bucket drum at each end, turning opposite ways, so they can pull themselves down in weak gravity instead of needing weight. Lunar soil holds oxygen, metals and, near the poles, ice.",
    models: [
      { model: 'rassor', height: 1.5, at: [-2.5, 1], yaw: 0.5 },
      { model: 'rassor', height: 1.5, at: [3.5, -2.8], yaw: 2.5 },
      { model: 'rassor', height: 1.5, at: [4.5, 4], yaw: -0.7 },
    ],
    props: [
      { prop: 'floodlight', at: [-6.5, -4], yaw: 0.9, s: 1.7 },
      { prop: 'floodlight', at: [8, 1], yaw: -1.7, s: 1.7 },
      { prop: 'utility', at: [-7.4, -2.2], yaw: 1.2, s: 1.3 },
      { prop: 'toolchest', at: [-6.6, -1], yaw: 1.4 },
      { prop: 'barrel', at: [-8, 0.3] },
      { prop: 'barrel', at: [-7.6, 1.1], yaw: 2 },
    ],
  },
  {
    id: 'cabin',
    name: 'Far camp',
    x: -285,
    z: 450,
    text: "NASA's Space Exploration Vehicle: a cabin on twelve wheels, tried out in the Arizona desert, that two people could live in for up to two weeks. Its spacesuits hang outside, on the back, so the dust stays out.",
    models: [{ model: 'lunar-rover', height: 3.6, at: [0, 0], yaw: 2.3 }],
    props: [
      { prop: 'suit', at: [4.2, 2.4], yaw: 0.8 },
      { prop: 'toolchest', at: [5, 0.8], yaw: 1.1 },
      { prop: 'floodlight', at: [5.4, -2.6], yaw: -1.2, s: 1.5 },
      { prop: 'laptop', at: [4.8, 1.9], yaw: 0.9 },
    ],
  },
]
