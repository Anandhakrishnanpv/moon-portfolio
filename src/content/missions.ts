/**
 * The thirty side missions (docs/MINI-WORKERS.md section 7): small stories with the mini workers, each from a
 * giver in a village, a few steps, a lore page or a title as the reward. Pure data; systems/missions/side.ts runs
 * them (one at a time; started from the pause map or by stopping by a giver with a mission).
 *
 * Places are chart metres: offsets from a village's middle ({ v, x, z }), or absolute ({ x, z }); in the caves, a
 * chamber ({ cave }). The steps:
 *  - talk: stop by the giver (in their village) · goto: drive to a place · collect: visit each place in turn
 *  - escort: a mini rides along behind you to a place · timed: visit the places within s seconds
 *  - stay: stay within r m of a place for s seconds · still: stop dead at a place for s seconds (a photograph)
 *  - hour: wait for day or night · route: a lap's checkpoints on the racers' line within s seconds
 */
export type VillageId = 'yard' | 'quarry' | 'lookout' | 'nursery' | 'market' | 'tinker'
export type CavePlace = 'hall' | 'cells' | 'foot' | 'door'
export type Pt = { v?: VillageId; x: number; z: number } | { cave: CavePlace }
export type Step =
  | { k: 'talk'; v: VillageId; say: string }
  | { k: 'goto'; p: Pt; r?: number; say: string }
  | { k: 'collect'; ps: Pt[]; say: string }
  | { k: 'escort'; v: VillageId; to: Pt; say: string }
  | { k: 'timed'; ps: Pt[]; s: number; say: string }
  | { k: 'stay'; p: Pt; r: number; s: number; say: string }
  | { k: 'still'; p: Pt; s: number; say: string }
  | { k: 'hour'; when: 'day' | 'night'; say: string }
  | { k: 'route'; n: number; s: number; say: string }

export interface SideMission {
  n: number
  title: string
  giver: string
  v: VillageId
  when: 'day' | 'night' | 'any'
  blurb: string
  steps: Step[]
  /** what it gives: a lore page (content/lore.ts) and a line for the card */
  lore?: string
  reward: string
}

const t = (v: VillageId, say = 'Stop by the giver'): Step => ({ k: 'talk', v, say })

export const SIDE_MISSIONS: SideMission[] = [
  { n: 1, title: 'Lost Child', giver: 'Mama Brine', v: 'nursery', when: 'day', blurb: 'Little Wren has wandered off past the nursery.', steps: [t('nursery'), { k: 'goto', p: { v: 'nursery', x: 95, z: -70 }, say: 'Follow the tiny tracks east' }, { k: 'escort', v: 'nursery', to: { v: 'nursery', x: 0, z: 0 }, say: 'Bring Wren home' }], reward: 'The Nursery’s thanks', lore: 'ice' },
  { n: 2, title: 'The Racer’s Challenge', giver: 'Zip', v: 'yard', when: 'day', blurb: 'One of the five wants to see what your wheels can do.', steps: [t('yard'), { k: 'route', n: 8, s: 260, say: 'Race the racers’ line: every checkpoint, in time' }], reward: 'Racing stripes (a title: Racer)' },
  { n: 3, title: 'Fan Mail', giver: 'The fan club', v: 'nursery', when: 'day', blurb: 'The fans want a show.', steps: [t('nursery'), { k: 'timed', ps: [{ v: 'nursery', x: 50, z: 40 }, { v: 'nursery', x: -50, z: 50 }, { v: 'nursery', x: 0, z: 70 }], s: 70, say: 'Three fast passes in front of the fans' }], reward: 'A fan-made flag' },
  { n: 4, title: 'Crate Run', giver: 'Old Tally', v: 'market', when: 'day', blurb: 'Five crates must reach the Lookout before the market closes.', steps: [t('market'), { k: 'timed', ps: [{ v: 'market', x: 60, z: 40 }, { v: 'lookout', x: 0, z: 0 }], s: 120, say: 'Deliver the crates to the Lookout' }], reward: 'Market credit', lore: 'fake-rock' },
  { n: 5, title: 'Junk Art', giver: 'Tinker', v: 'tinker', when: 'day', blurb: 'The sculpture needs three special pieces of scrap.', steps: [t('tinker'), { k: 'collect', ps: [{ v: 'tinker', x: 110, z: 40 }, { v: 'tinker', x: -90, z: 80 }, { v: 'tinker', x: 30, z: 120 }], say: 'Find the three pieces of scrap' }, { k: 'goto', p: { v: 'tinker', x: 0, z: 0 }, say: 'Bring them to Tinker' }], reward: 'A place in the sculpture' },
  { n: 6, title: 'The Missing Letter', giver: 'Pip-7', v: 'market', when: 'day', blurb: 'A courier dropped a letter somewhere on the way.', steps: [t('market'), { k: 'goto', p: { v: 'market', x: 120, z: 60 }, say: 'Follow the courier’s trail' }, { k: 'goto', p: { v: 'nursery', x: -60, z: -40 }, say: 'Deliver the letter (it’s a love note)' }], reward: 'A blush, and a thank-you', lore: 'lost-tapes' },
  { n: 7, title: 'Stargazer', giver: 'Lumen', v: 'lookout', when: 'night', blurb: 'Lumen wants to show you the sky.', steps: [t('lookout'), { k: 'hour', when: 'night', say: 'Wait for the night' }, { k: 'still', p: { v: 'lookout', x: 40, z: -60 }, s: 6, say: 'Stop at the rim and look up' }], reward: 'The night sky’s names', lore: 'dark-side' },
  { n: 8, title: 'Hide and Seek', giver: 'The children', v: 'nursery', when: 'day', blurb: 'Eight are hiding. You’re it.', steps: [t('nursery'), { k: 'collect', ps: [{ v: 'nursery', x: 30, z: 20 }, { v: 'nursery', x: -35, z: 25 }, { v: 'nursery', x: 45, z: -30 }, { v: 'nursery', x: -40, z: -35 }, { v: 'nursery', x: 10, z: 50 }, { v: 'nursery', x: -60, z: 5 }, { v: 'nursery', x: 60, z: 10 }, { v: 'nursery', x: 0, z: -55 }], say: 'Find all eight' }], reward: 'Their best hiding place' },
  { n: 9, title: 'The Storyteller’s Proof', giver: 'Old Mott', v: 'market', when: 'day', blurb: 'Mott swears the moon rings like a bell.', steps: [t('market'), { k: 'escort', v: 'market', to: { v: 'market', x: -80, z: 90 }, say: 'Take Mott to the old seismometer' }, { k: 'still', p: { v: 'market', x: -80, z: 90 }, s: 5, say: 'Wait, and listen' }], reward: 'Mott’s respect', lore: 'ringing-moon' },
  { n: 10, title: 'Quarry Collapse', giver: 'Foreman Grit', v: 'quarry', when: 'day', blurb: 'Three are trapped under a slide.', steps: [t('quarry'), { k: 'timed', ps: [{ v: 'quarry', x: 40, z: 30 }, { v: 'quarry', x: -30, z: 45 }, { v: 'quarry', x: 10, z: -50 }], s: 90, say: 'Reach the three before the dust settles' }], reward: 'The Quarry’s thanks', lore: 'collision' },
  { n: 11, title: 'Football Final', giver: 'The Yard', v: 'yard', when: 'day', blurb: 'They need a goalkeeper.', steps: [t('yard'), { k: 'stay', p: { v: 'yard', x: 0, z: 30 }, r: 12, s: 45, say: 'Keep goal: stay in the box' }], reward: 'The cup (for a day)' },
  { n: 12, title: 'The Tower', giver: 'Stacker', v: 'yard', when: 'day', blurb: 'The tallest crate tower on the moon. Gently.', steps: [t('yard'), { k: 'still', p: { v: 'yard', x: -40, z: -30 }, s: 10, say: 'Hold dead still while they stack' }], reward: 'Your name on the tower' },
  { n: 13, title: 'The Recluse', giver: 'The hermit', v: 'lookout', when: 'night', blurb: 'Someone lives alone in a crater, and talks of the Hall.', steps: [{ k: 'hour', when: 'night', say: 'Wait for the night' }, { k: 'goto', p: { v: 'lookout', x: -120, z: 110 }, say: 'Find the hermit’s crater' }, { k: 'still', p: { v: 'lookout', x: -120, z: 110 }, s: 8, say: 'Listen' }], reward: 'A warning', lore: 'maker' },
  { n: 14, title: 'Shadow', giver: '—', v: 'tinker', when: 'day', blurb: 'Something has been following you.', steps: [{ k: 'goto', p: { v: 'tinker', x: -110, z: -40 }, say: 'Double back, quietly' }, { k: 'still', p: { v: 'tinker', x: -110, z: -40 }, s: 6, say: 'Wait for the spy to show itself' }], reward: 'A new friend' },
  { n: 15, title: 'Antenna Farm', giver: 'Lumen', v: 'lookout', when: 'day', blurb: 'Three dishes to point at Earth.', steps: [t('lookout'), { k: 'collect', ps: [{ v: 'lookout', x: 70, z: 20 }, { v: 'lookout', x: 60, z: -50 }, { v: 'lookout', x: -20, z: -80 }], say: 'Align the three dishes' }], reward: 'Moon radio', lore: 'too-perfect' },
  { n: 16, title: 'Ice Run', giver: 'Gardener Fen', v: 'quarry', when: 'day', blurb: 'Ice from a crater the Sun never sees, before it’s gone.', steps: [t('quarry'), { k: 'timed', ps: [{ v: 'quarry', x: -90, z: 120 }, { v: 'quarry', x: 0, z: 0 }], s: 110, say: 'Fetch the ice and bring it back in time' }], reward: 'Fen’s garden grows', lore: 'ice' },
  { n: 17, title: 'The Wedding', giver: 'Two minis', v: 'market', when: 'day', blurb: 'A wedding needs an escort and an arch of beacons.', steps: [t('market'), { k: 'escort', v: 'market', to: { v: 'market', x: 50, z: -60 }, say: 'Lead the couple to the arch' }], reward: 'A seat at the feast' },
  { n: 18, title: 'The Engineer Who Doubts', giver: 'Cog', v: 'tinker', when: 'any', blurb: 'Cog won’t go to the Hall tonight.', steps: [t('tinker'), { k: 'hour', when: 'night', say: 'Wait for the horn' }, { k: 'stay', p: { v: 'tinker', x: 0, z: 0 }, r: 20, s: 30, say: 'Stand guard over the empty village' }], reward: 'Cog’s secret' },
  { n: 19, title: 'The Spires', giver: 'Old Mott', v: 'market', when: 'day', blurb: 'Mott says six spires out there are alien.', steps: [t('market'), { k: 'collect', ps: [{ v: 'market', x: 100, z: 100 }, { v: 'market', x: -60, z: 130 }, { v: 'market', x: 140, z: -20 }], say: 'Photograph the spires' }], reward: 'Mott’s photo album', lore: 'blair-cuspids' },
  { n: 20, title: 'The Waving Flag', giver: 'The conspiracy club', v: 'yard', when: 'day', blurb: 'Did the flag at the lander wave in the wind?', steps: [t('yard'), { k: 'goto', p: { x: 0, z: 20 }, r: 14, say: 'Go to the lander' }, { k: 'still', p: { x: 0, z: 20 }, s: 5, say: 'Look closely' }], reward: 'The club’s badge', lore: 'waving-flag' },
  { n: 21, title: 'No Stars in the Photo', giver: 'The conspiracy club', v: 'yard', when: 'any', blurb: 'Take a photo by day and by night.', steps: [t('yard'), { k: 'still', p: { v: 'yard', x: 60, z: 40 }, s: 4, say: 'A photo by day' }, { k: 'hour', when: 'night', say: 'Wait for the night' }, { k: 'still', p: { v: 'yard', x: 60, z: 40 }, s: 4, say: 'The same photo by night' }], reward: 'A lesson in exposure', lore: 'no-stars' },
  { n: 22, title: 'Glimmer', giver: 'Lumen', v: 'lookout', when: 'night', blurb: 'Once a night, a light in a crater.', steps: [{ k: 'hour', when: 'night', say: 'Wait for the night' }, { k: 'stay', p: { v: 'lookout', x: 90, z: 90 }, r: 25, s: 20, say: 'Watch the crater' }], reward: 'A glimpse', lore: 'glimmers' },
  { n: 23, title: 'Night Shift', giver: 'Guard Ash', v: 'yard', when: 'night', blurb: 'The way down is guarded. Get past.', steps: [{ k: 'hour', when: 'night', say: 'Wait for the night' }, { k: 'goto', p: { cave: 'foot' }, say: 'Go down the Crack' }], reward: 'The guards’ grudging nod' },
  { n: 24, title: 'The Procession', giver: '—', v: 'yard', when: 'night', blurb: 'At dusk they go. Follow.', steps: [{ k: 'hour', when: 'night', say: 'Wait for the horn' }, { k: 'goto', p: { cave: 'cells' }, say: 'Follow the line into the maze' }, { k: 'goto', p: { cave: 'hall' }, say: 'Into the Hall of the Maker' }], reward: 'You saw it', lore: 'spaceship-moon' },
  { n: 25, title: 'Offering', giver: 'High cantor', v: 'quarry', when: 'night', blurb: 'The night’s offering: crystals from the Quarry.', steps: [t('quarry'), { k: 'collect', ps: [{ v: 'quarry', x: 50, z: -40 }, { v: 'quarry', x: -40, z: -60 }], say: 'Gather the crystals' }, { k: 'goto', p: { cave: 'hall' }, say: 'Bring them to the altar' }], reward: 'The cantor’s blessing', lore: 'mascons' },
  { n: 26, title: 'The Turn', giver: '—', v: 'yard', when: 'night', blurb: 'Stay through the whole service.', steps: [{ k: 'hour', when: 'night', say: 'Wait for the night' }, { k: 'goto', p: { cave: 'hall' }, say: 'Go to the Hall' }, { k: 'stay', p: { cave: 'hall' }, r: 40, s: 60, say: 'Stay through the service' }], reward: 'Every head turned to you', lore: 'apollo-20' },
  { n: 27, title: 'The Missing One', giver: 'Mama Brine', v: 'nursery', when: 'day', blurb: 'The line came back one short.', steps: [t('nursery'), { k: 'goto', p: { cave: 'cells' }, say: 'Search the maze' }, { k: 'goto', p: { v: 'nursery', x: 0, z: 0 }, say: 'Bring the news home' }], reward: 'Found', lore: 'somebody-else' },
  { n: 28, title: 'Lanterns', giver: 'The children', v: 'nursery', when: 'any', blurb: 'Light the lanterns before the line comes.', steps: [t('nursery'), { k: 'goto', p: { cave: 'foot' }, say: 'Down the Crack' }, { k: 'goto', p: { cave: 'cells' }, say: 'Light the lanterns in the maze' }], reward: 'A lantern of your own', lore: 'moon-hoax-1835' },
  { n: 29, title: 'The Racers’ Secret', giver: 'Zip', v: 'yard', when: 'night', blurb: 'Where do the racers go at night?', steps: [{ k: 'hour', when: 'night', say: 'Wait for the night' }, { k: 'route', n: 4, s: 160, say: 'Keep up with the racers' }], reward: 'They never stop', lore: 'a119' },
  { n: 30, title: 'The Sealed Door', giver: 'The hermit', v: 'lookout', when: 'night', blurb: 'Under the Hall, a way through to the Deep.', steps: [{ k: 'goto', p: { cave: 'hall' }, say: 'Go to the Hall of the Maker' }, { k: 'goto', p: { cave: 'door' }, say: 'Drive the long tunnel through to the Deep' }], reward: 'Both caves are one', lore: 'van-allen' },
]
