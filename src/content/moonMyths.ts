/**
 * The Moon's conspiracy theories, one to a chamber in the Deep (experience/cave/MythSets.tsx builds each one's
 * set; components/CaveCaption.tsx shows its plaque): what is claimed, and what the record shows.
 */
export interface MoonMyth {
  /** Which set builds it (MythSets.tsx). */
  set: 'stage' | 'bell' | 'farbase' | 'darkside' | 'hull' | 'glass' | 'spires' | 'wreck' | 'lights' | 'horizon' | 'hologram'
  title: string
  claim: string
  record: string
}

export const MOON_MYTHS: readonly MoonMyth[] = [
  {
    set: 'stage',
    title: 'The landings were filmed on a stage',
    claim: 'Apollo never left Earth orbit: the Moon walks were shot in a studio, the flag waving in a draught.',
    record:
      'Apollo brought back 382 kg of Moon rock, studied in labs worldwide. The reflectors left by Apollo 11, 14 and 15 still return laser pulses fired from Earth, and LRO photographed every landing site from orbit.',
  },
  {
    set: 'bell',
    title: 'The Moon is hollow',
    claim: 'When Apollo 12’s spent lander struck it, the Moon “rang like a bell” for nearly an hour, so it must be hollow.',
    record:
      'Dry, shattered rock scatters seismic waves for a long time, so the ringing was expected. The Moon’s moment of inertia (0.393) and GRAIL’s gravity maps show solid rock, denser towards a small iron core.',
  },
  {
    set: 'farbase',
    title: 'Alien bases on the far side',
    claim: 'The far side always faces away from us, so aliens built their bases there, out of sight.',
    record:
      'The far side has been mapped in full from orbit, by Lunar Orbiter, Clementine, LRO and others. China’s Chang’e 4 landed there in 2019, and Chang’e 6 brought samples home from it in 2024.',
  },
  {
    set: 'darkside',
    title: 'The dark side of the Moon',
    claim: 'One side of the Moon never sees the Sun.',
    record:
      'The far side gets as much sunlight as the near side: at new Moon it is in full day. It is only ever turned away from Earth, because the Moon spins once for every orbit (tidal locking).',
  },
  {
    set: 'hull',
    title: 'The Moon is a spaceship',
    claim: 'A 1970 article argued the Moon is a hollowed-out craft with an armoured metal hull under its dust.',
    record:
      'Apollo’s seismometers and GRAIL found a rock crust about 35 to 45 km thick over a rocky mantle and a small core. There is no metal shell.',
  },
  {
    set: 'glass',
    title: 'Glass towers on the Moon',
    claim: 'Old Moon photos show vast glass towers and domes, worn ruins of an ancient civilisation.',
    record:
      'The “towers” are film scratches, copying and scanning flaws, and lens flare. Later, sharper cameras (Clementine, Kaguya, LRO) show bare ground in the same places.',
  },
  {
    set: 'spires',
    title: 'The spires of Tranquility',
    claim: 'In 1966 Lunar Orbiter 2 photographed a pattern of tall spires in the Sea of Tranquility, laid out like a monument.',
    record: 'They are ordinary boulders. The Sun was low when the photo was taken, so their shadows were stretched to many times their height.',
  },
  {
    set: 'wreck',
    title: 'The crashed ship of “Apollo 20”',
    claim: 'A secret Apollo 20 mission flew to the far side in 1976 and filmed a huge crashed alien ship.',
    record: 'Apollo ended with Apollo 17 in 1972; Apollos 18 to 20 were cancelled. The man behind the 2007 videos later admitted he made them with models.',
  },
  {
    set: 'lights',
    title: 'Lights on the Moon',
    claim: 'Flashes and glows seen on the Moon are alien craft or bases switching on.',
    record:
      'The brief flashes are meteoroids striking the ground: NASA has filmed hundreds of them since 2005. Some longer glows may be gas leaking from the ground; they are studied as “transient lunar phenomena”.',
  },
  {
    set: 'horizon',
    title: 'Secret military Moon bases',
    claim: 'Armies have secretly built bases on the Moon.',
    record: 'The US Army really drew one up: Project Horizon, in 1959, planned a 12-person outpost by 1966. It was never funded, and nothing was ever built.',
  },
  {
    set: 'hologram',
    title: 'The Moon is a hologram',
    claim: 'The Moon is not there at all: it is a projection in the sky.',
    record: 'It blocks the Sun in eclipses, raises the tides, returns laser and radar pulses sent from Earth, and twelve people have walked on it.',
  },
]
