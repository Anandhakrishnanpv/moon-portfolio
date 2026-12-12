/**
 * The 3D game's story (the résumé lives on the site's pages: components/PortraitSite.tsx, components/Tour.tsx).
 *
 * You are an astronaut. The landing went hard; the link with Earth is gone. ECHO, the little relay satellite
 * that came down with the mission and is still in orbit, can hear you — just. Station by station across the
 * valley you repair the comms chain, each with its own puzzle, until the big dish reaches Earth. Then ECHO
 * guides you to your ship, and home.
 *
 * Each station (content/stations.ts, by id) is one link in the chain: its name, the damage, ECHO's briefing,
 * the repair (a puzzle: `puzzle`), and what ECHO says once it's fixed.
 */
export type Puzzle = 'shards' | 'breakers' | 'panels' | 'codes' | 'tune' | 'dish' | 'route' | 'call' | 'rings' | 'circuit' | 'codebook' | 'beam'

export interface Repair {
  title: string // the station's name in the game
  system: string // what it is, in a few words
  damage: string // what's wrong
  brief: string // ECHO's briefing, in the panel
  task: string // the button: what you do
  puzzle: Puzzle // 'shards': Moon Shards (levels to align: `levels`); the rest: components/puzzles/Puzzles.tsx
  levels?: number
  done: string // ECHO, once it's repaired
}

export const ECHO = { name: 'ECHO', dot: '#7fd8ff' }

export const REPAIRS: Record<string, Repair> = {
  start: {
    title: 'Landing Site',
    system: 'Star tracker',
    damage: 'Knocked out of alignment by the landing',
    brief:
      'Commander, ECHO here. You came down hard and the star tracker is scrambled — without it no antenna on this moon knows where to point. Re-align it: ten fields of rock fragments, each hiding a shape that lines up from one point in space. Align all ten.',
    task: 'Align the star tracker',
    puzzle: 'shards',
    levels: 10,
    done: 'Star tracker aligned. I can see you on my map now, Commander. Next link in the chain: the power relay to the west.',
  },
  about: {
    title: 'Power Relay',
    system: 'Power relay',
    damage: 'Lock box jammed, the chain is dark',
    brief: "This relay feeds every station in the valley. Its master switch sits in a geared lock box, and the landing shock spun the rings. Line them back up and the power comes on.",
    task: 'Restore power',
    puzzle: 'rings',
    done: 'Power is flowing. The stations are waking up one by one. Head for the solar array.',
  },
  skills: {
    title: 'Solar Array',
    system: 'Solar array',
    damage: 'Panels facing away from the Sun',
    brief: "The array's panels are frozen facing the wrong way. Turn them back toward the Sun so the chain has power through the night.",
    task: 'Turn the panels',
    puzzle: 'panels',
    done: 'Full charge. That will carry us. The habitat uplink is next — its circuits are open.',
  },
  projects: {
    title: 'Habitat Uplink',
    system: 'Habitat uplink',
    damage: 'Circuit panels open',
    brief: "The habitat's uplink is up but talking gibberish: the crash broke the circuits on its three panels. Trace each one closed — one line, through every node that needs power.",
    task: 'Close the circuits',
    puzzle: 'circuit',
    done: "Uplink talking sense again. I'm getting fragments from home, too faint to read. The signal decoder can clean them up.",
  },
  experience: {
    title: 'Signal Decoder',
    system: 'Signal decoder',
    damage: 'Codebook wiped',
    brief: "Fragments are coming in, relayed through the old station script — and the decoder's codebook was wiped. Rebuild it from four intercepts we already understand.",
    task: 'Rebuild the codebook',
    puzzle: 'codebook',
    done: "Carrier locked. It's Earth, Commander — mission control's beacon. We need the observatory dish to answer it.",
  },
  education: {
    title: 'Observatory Dish',
    system: 'Observatory dish',
    damage: 'Dish pointing at empty sky',
    brief: "The observatory's dish is pointing at nothing. Bring it round onto Earth and hold it steady.",
    task: 'Aim the dish',
    puzzle: 'dish',
    done: 'Dish on Earth. One relay tower stands between us and the deep-space antenna. Your ship is parked beside it.',
  },
  certifications: {
    title: 'Relay Tower',
    system: 'Relay tower',
    damage: 'Signal path broken',
    brief: "The relay tower carries the signal over the ridge to the deep-space antenna as a laser. Its mirrors were knocked round: turn them so the beam reaches both receivers.",
    task: 'Align the mirrors',
    puzzle: 'beam',
    done: 'Path open. Your ship is right here, Commander — but first the last link: the deep-space antenna.',
  },
  contact: {
    title: 'Deep Space Antenna',
    system: 'Deep-space antenna',
    damage: 'Final link offline',
    brief: "This is it. The big antenna. Everything we've fixed feeds into it. Bring it online and call home.",
    task: 'Call Earth',
    puzzle: 'call',
    done: '"Commander, this is Earth. We hear you. We hear you loud and clear." — You did it. Now get to your ship by the relay tower, and I\'ll guide you home.',
  },
}

/** What ECHO says over the radio, by moment. */
export const ECHO_LINES = {
  arrive: [
    'Commander… do you read? ECHO here, in orbit. You came down hard.',
    "The link with Earth is gone. Every station in the valley is down. We'll fix them one by one.",
    'Start at the landing site. Press E at the station.',
  ],
  near: (title: string) => `That's the ${title}. Press E and let's see the damage.`,
  ship: 'Your ship is by the relay tower. Drive up to it and press E to climb in. Let\'s go home.',
}
