/**
 * The moon's conspiracy lore (docs/MINI-WORKERS.md section 8): the pages of the journal (the pause map), told by the
 * mini workers' storytellers. Each page: what people claim, what is true, and where that comes from. Theories are
 * labelled as theories; nothing untrue is told as true. Checked against the sources named (2026-12-13).
 * Pages are found by listening to a storyteller to the end, and by side missions (content/missions.ts).
 */
export interface LorePage {
  id: string
  title: string
  claim: string
  truth: string
  /** 'myth' a theory or hoax, 'fact' it's true, 'open' real but its cause is debated */
  verdict: 'myth' | 'fact' | 'open'
  source: string
}

export const LORE: LorePage[] = [
  {
    id: 'fake-landing',
    title: 'The Fake Landing',
    claim: 'The Apollo landings were filmed in a studio on Earth.',
    truth: 'Refuted many times over: the retroreflectors the crews left are still used for laser ranging, the missions were tracked independently, 382 kg of samples came back, and orbiters have since photographed the landing sites.',
    verdict: 'myth',
    source: 'Wikipedia: Moon landing conspiracy theories',
  },
  {
    id: 'waving-flag',
    title: 'The Waving Flag',
    claim: 'The flag waves in the films, so there was air.',
    truth: 'A horizontal rod held the flag out. It moved only while an astronaut was handling it, and with no air to damp it the motion carried on a little longer.',
    verdict: 'myth',
    source: 'Wikipedia: Moon landing conspiracy theories',
  },
  {
    id: 'no-stars',
    title: 'No Stars',
    claim: 'There are no stars in the photographs from the moon.',
    truth: 'The cameras were set for the bright sunlit ground and suits; faint stars do not show at those exposures.',
    verdict: 'myth',
    source: 'Wikipedia: Moon landing conspiracy theories',
  },
  {
    id: 'ringing-moon',
    title: 'The Ringing Moon',
    claim: 'The moon rang like a bell for an hour.',
    truth: 'True in a sense: when Apollo 12’s ascent stage was crashed into the moon, the seismometers left on the surface recorded the reverberation for nearly an hour. The dry, broken crust carries vibrations a long time.',
    verdict: 'fact',
    source: 'Wikipedia: Moonquake; Apollo Lunar Surface Experiments Package',
  },
  {
    id: 'spaceship-moon',
    title: 'Spaceship Moon',
    claim: 'The moon is a hollow alien ship (Vasin and Shcherbakov, 1970).',
    truth: 'Its measured moment of inertia and its seismology show a solid body with a dense core.',
    verdict: 'myth',
    source: 'Wikipedia: Hollow Moon',
  },
  {
    id: 'moon-hoax-1835',
    title: 'The Great Moon Hoax',
    claim: 'Bat-winged people live on the moon, seen through a great telescope (The Sun, New York, 1835).',
    truth: 'A newspaper hoax, a series of made-up articles.',
    verdict: 'myth',
    source: 'Wikipedia: Great Moon Hoax',
  },
  {
    id: 'a119',
    title: 'Project A119',
    claim: 'The United States planned to set off a nuclear bomb on the moon.',
    truth: 'True: a secret study of 1958–59 looked at it. It was never carried out.',
    verdict: 'fact',
    source: 'Wikipedia: Project A119',
  },
  {
    id: 'blair-cuspids',
    title: 'The Spires',
    claim: 'Spires photographed by Lunar Orbiter 2 are built structures.',
    truth: 'Ordinary rocks, lit by a low Sun: their shadows are long.',
    verdict: 'myth',
    source: 'Wikipedia: Blair cuspids',
  },
  {
    id: 'somebody-else',
    title: 'Somebody Else Is on the Moon',
    claim: 'Giant machines work in the craters (George H. Leonard’s book, 1976).',
    truth: 'The book reads engineering into ordinary photographs of hills, plains and craters; its author later disowned it.',
    verdict: 'myth',
    source: 'The Encyclopedia of Science Fiction: Leonard, George H',
  },
  {
    id: 'apollo-20',
    title: 'Apollo 20',
    claim: 'A secret mission found an alien woman asleep in a ship.',
    truth: 'Apollo 20 was cancelled and never flew. The videos were posted in 2007 by a French artist, who later said the story is fiction.',
    verdict: 'myth',
    source: 'Wikipedia: Apollo 20 hoax',
  },
  {
    id: 'dark-side',
    title: 'The Dark Side',
    claim: 'One side of the moon is always dark.',
    truth: 'The far side has day and night like the near side; it is only never seen from Earth.',
    verdict: 'myth',
    source: 'Wikipedia: Far side of the Moon',
  },
  {
    id: 'glimmers',
    title: 'Glimmers',
    claim: 'Lights flash in the craters.',
    truth: 'There are real reports of brief glows and colour changes (transient lunar phenomena). Their causes are still debated.',
    verdict: 'open',
    source: 'Wikipedia: Transient lunar phenomenon',
  },
  {
    id: 'too-perfect',
    title: 'Too Perfect',
    claim: 'The moon covers the Sun exactly in an eclipse, so it was put there.',
    truth: 'A coincidence of this age: the moon is moving away by about 3.8 cm a year, so in time total eclipses will end.',
    verdict: 'myth',
    source: 'Wikipedia: Lunar Laser Ranging experiments',
  },
  {
    id: 'mascons',
    title: 'Mascons',
    claim: 'Hidden structures lie under the dark seas.',
    truth: 'There are real mass concentrations under the maria — dense rock, not structures — mapped by the GRAIL probes.',
    verdict: 'fact',
    source: 'Wikipedia: Mass concentration (astronomy)',
  },
  {
    id: 'mystery-hut',
    title: 'The Mystery Hut',
    claim: 'China’s rover found a hut on the far side (2021).',
    truth: 'Up close it was a rock.',
    verdict: 'myth',
    source: 'Wikipedia: Yutu-2',
  },
  {
    id: 'lost-tapes',
    title: 'The Lost Tapes',
    claim: 'NASA erased the original landing tapes.',
    truth: 'Partly true: the original Apollo 11 telemetry tapes were likely reused. The broadcast itself survives in other recordings.',
    verdict: 'fact',
    source: 'Wikipedia: Apollo 11 missing tapes',
  },
  {
    id: 'fake-rock',
    title: 'The Fake Moon Rock',
    claim: 'A museum’s moon rock was petrified wood.',
    truth: 'True (Rijksmuseum, 2009). It was a private gift, never from NASA’s samples.',
    verdict: 'fact',
    source: 'Wikipedia: Moon rock',
  },
  {
    id: 'van-allen',
    title: 'The Radiation Belts',
    claim: 'The astronauts would have died crossing the Van Allen belts.',
    truth: 'The flights crossed the belts quickly, on paths that missed their worst; the dose was small.',
    verdict: 'myth',
    source: 'Wikipedia: Van Allen radiation belt',
  },
  {
    id: 'lunacy',
    title: 'Lunacy',
    claim: 'The full moon makes people mad.',
    truth: 'Studies find no reliable effect.',
    verdict: 'myth',
    source: 'Wikipedia: Lunar effect',
  },
  {
    id: 'collision',
    title: 'Born of a Collision',
    claim: 'The moon came out of the Earth.',
    truth: 'The leading idea: a giant impact between the young Earth and a body called Theia threw out the matter the moon formed from.',
    verdict: 'fact',
    source: 'Wikipedia: Giant-impact hypothesis',
  },
  {
    id: 'ice',
    title: 'Ice in the Dark',
    claim: 'There is water on the moon.',
    truth: 'True: water ice lies in craters near the poles where sunlight never reaches.',
    verdict: 'fact',
    source: 'Wikipedia: Lunar water',
  },
  {
    id: 'swirls',
    title: 'The Swirls',
    claim: 'Bright swirls on the moon never darken with age.',
    truth: 'Real (Reiner Gamma is the best known). They go with local magnetic fields, which may shield them from the solar wind.',
    verdict: 'open',
    source: 'Wikipedia: Lunar swirls',
  },
  {
    id: 'maker',
    title: 'The Maker (the minis’ own myth)',
    claim: 'The moon was built by the Maker, who left the minis to keep it until the Maker returns.',
    truth: 'Only a story — the mini workers’ own. Their tellers mix the real tales above into it. Whether the Maker is you, the one whose figure stands in the Hall, or something under the Deep, nobody here can say.',
    verdict: 'myth',
    source: 'This game',
  },
]
