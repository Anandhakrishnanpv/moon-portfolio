/**
 * The twins: two Perseverance-class rovers who live on this little moon — brothers, built side by side,
 * identical down to the last bolt but for their paint (systems/npc/twins.ts plays their story).
 *
 * THE STORY
 * PERCY and OPTI came off the same assembly line on the same morning. Percy, the elder by eleven minutes,
 * was given the white paint and the serious job: survey every station on the moon, site by site, rock by
 * rock. Opti — short for Optimism — got the sunset-orange paint nobody else wanted, and the job of driving
 * every route first, to make sure it was safe for his brother. He drove them all. Twice. Backwards.
 * Now they share the moon: Percy keeps to his survey, careful and proud of it; Opti zips between the
 * signals, turns on the spot for anyone who'll watch, and keeps finding excuses to visit his brother.
 * Every so often their routes cross, and they stop nose to nose and talk over the radio.
 * When you arrive, they both notice. Percy is polite. Opti is delighted.
 *
 * THE RELAY (2026-12-01): two more of the same class came down on the second landing. VEGA, the mapper, drives
 * the long loop through every station, keeping the routes charted for the others; JUNO, the courier, runs the
 * stations the other way round, carrying data from site to site so the signals stay lit. Between the four of
 * them every station is visited, in turn, all day. They give way to visitors — and if you park on their road,
 * they'll find another way round you.
 *
 * The lines below play as radio captions when you're within earshot (45 m of whoever speaks).
 */
export const TWINS = {
  percy: { name: 'Percy', role: 'The elder · surveyor', paint: '#e9e6df', dot: '#efe9df' },
  opti: { name: 'Opti', role: 'The younger · scout', paint: '#d9692d', dot: '#ff7a3d' },
  vega: { name: 'Vega', role: 'The mapper · route keeper', paint: '#8fa3b8', dot: '#a9bdd2' },
  juno: { name: 'Juno', role: 'The courier · data relay', paint: '#c9a24e', dot: '#e2bd68' },
} as const

export type Who = keyof typeof TWINS
export type Line = [Who, string]

/** When their routes cross: a short exchange, nose to nose. One is picked each time, in turn. */
export const MEETINGS: Line[][] = [
  [
    ['opti', 'Brother! Over here!'],
    ['percy', 'Morning, Opti. Mind the crater by station four.'],
    ['opti', 'Already drove it. Twice. Backwards.'],
    ['percy', 'Of course you did.'],
  ],
  [
    ['percy', 'You’re supposed to be scouting the far side.'],
    ['opti', 'I was! It’s mostly rocks. Very nice rocks.'],
    ['percy', 'Did you sample any?'],
    ['opti', '…I looked at them really hard.'],
  ],
  [
    ['opti', 'Race you to the next signal?'],
    ['percy', 'Science first. Then maybe.'],
    ['opti', 'That’s what you said last time.'],
    ['percy', 'And I was right last time.'],
  ],
  [
    ['percy', 'Battery?'],
    ['opti', 'Ninety-four percent. Yours?'],
    ['percy', 'Ninety-six. I don’t do donuts.'],
    ['opti', 'Your loss.'],
  ],
  [
    ['opti', 'Did you see the new rover? With the dish?'],
    ['percy', 'I did. Be nice. It’s reading our stations.'],
    ['opti', 'I’m always nice.'],
    ['percy', 'You spun at it for a full minute.'],
  ],
]

/** The player comes near. */
export const GREET: Record<Who, string[]> = {
  percy: [
    'Oh — a visitor. The stations glow for you; follow the signal.',
    'Careful, the regolith here is soft. Take it slow.',
    'Percy, surveyor. Pleased to meet you. Please don’t run over my samples.',
    'If you see my brother, tell him I’m at the next site. He’ll know.',
  ],
  opti: [
    'New rover! Want to see how fast I can turn on the spot?',
    'Hi! I’m Opti. The orange one. The fun one.',
    'Follow me — I know every shortcut on this moon.',
    'Don’t tell Percy, but your rover is faster than his.',
  ],
  vega: [
    'Vega, mapping. I keep the roads between the stations true.',
    'Every station, in order, every loop. You’re welcome to follow.',
    'New track in the regolith — yours? I’ll add it to the map.',
  ],
  juno: [
    'Juno, courier. Data from one station to the next — signals stay lit.',
    'Running the loop the other way round. Mind the gap!',
    'Package for the Contact station. Always for the Contact station.',
  ],
}
/** Opti, showing off (a spin on the spot), and tagging along. */
export const SHOW: string[] = ['Watch this!', 'Three-sixty! Percy can’t do that. Well, he can. He won’t.', 'Ta-da!']
export const TAG: string[] = ['I’ll ride with you a bit!', 'Wait for me!', 'Where are we going? Anywhere? Great.']
export const TAG_END: string[] = ['Okay, I should check on Percy. Bye!', 'Back to scouting. That was fun!']
/** At a survey site. */
export const SCIENCE: Record<Who, string[]> = {
  percy: ['Arm out. Laser on target. Basalt, again.', 'Logging site. Dust grain size: lovely.', 'Panorama complete. Filing it under “moon”.'],
  opti: ['Zapping rocks is my favourite part.', 'Pew. Pew pew.', 'This rock looks like Percy.'],
  vega: ['Waypoint logged. Route updated.', 'Checking the slope here. Still drivable.'],
  juno: ['Uplink complete. Next station.', 'Data handed off. Signal holding.'],
}
/** Waiting for the player to get out of the way. */
export const YIELD: Record<Who, string[]> = {
  percy: ['After you.', 'I’ll wait. No rush.'],
  opti: ['No horns on the moon, so: excuse me!', 'Beep beep! …I mean, after you.'],
  vega: ['You’re on my route — I’ll take the long way round.', 'Re-routing round you.'],
  juno: ['Coming through — going round!', 'New path. No problem.'],
}
/** Opti heading off to find his brother. */
export const VISIT: string[] = ['Going to see what Percy’s up to.', 'Percy’s been quiet. Checking on him.']
