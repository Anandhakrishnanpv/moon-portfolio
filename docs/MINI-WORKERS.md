# The Little Ones — a civilisation of mini workers

*Direction for the owner's review, 2026-12-13. Nothing in this document is built yet. It turns the owner's
idea into a plan: what exists, what we will make, the lists the owner asked for (100 routines, 30 side
missions, the conspiracy lore), the order to build it in, the risks, and the agents that will do the work.
Answer the questions in "Decisions for the owner" (at the end) and we start with Phase 1.*

*Status: Phase 1 (the clock) built 2026-12-13; Phases 2–3 (the minis in six villages, the racers, the fan club, their
voices) and the Crack on the surface built 2026-12-14; Phases 4–6 (the Crack's lift, the night procession, the Hall of
the Maker, the tunnel to the Deep), Phase 7 (side missions, tales, the journal) and Phase 8
(measured on both GPUs, a gallery) built 2026-12-14 (docs/HISTORY.md). Left from Phase 8: subtitles for the
chatter, a horror-intensity setting, a cinematic camera for the procession, colliders for the Hall's crowd. The owner asked for every phase without
stopping to ask, with the recommended answers.*

---

## 1. The idea in one paragraph

The moon is not empty. Beside the 80 worker rovers that keep the stations, a whole people of **mini workers**
lives on the open ground: about 200 of them, half the workers' size, with **children** a third the size. By
**day** (10 minutes) they work, play, race, gossip, follow the player and tell anyone who stops the moon's
"secret history". At **dusk** a low horn sounds across the moon. They put down their tools, fall into one long
line and walk to a crack in the ground that nobody noticed by day. Down a spiral ramp, through a maze, into a
vast hall where a hologram of the owner, built of glowing dots and taller than a building, floats over an altar.
For the **night** (10 minutes) they worship it, in chant, light and silence. The player can follow them in,
drive the maze and watch from the dark, or walk on through a tunnel into the Deep (the existing caves). At
**dawn** the hologram dims, the line forms again, and they come back up into the light and go back to work
as if nothing happened. **The tone:** charming by day, a cult by night. The film references are *Wall-E* for
the day and *Midsommar* or *The Wicker Man* for the night: bright, kind and orderly, then wrong.

---

## 2. What exists that we build on

| Exists | Where | How we use it |
|---|---|---|
| 80 worker rovers, ByteBuddy model, instanced with LOD, own ground shadows, lanes between stations | `experience/workers`, `systems/workers` | The mini workers reuse the model, shader, instancing and sim (scaled 0.5, children 0.33, new liveries). The worker rovers become the "adults" or foremen of the society. |
| A planner that keeps routes clear of everything (A* with keep-out circles, in a Web Worker) | `systems/route`, `systems/workers/network.ts` | Routes for the procession, the 5 racers' circuit around the moon, and the followers. |
| The Deep: 50 chambers in a maze, the Heart Hall, a lift, built in workers when you go down | `experience/cave`, `docs/CAVES.md` | The new cave links to it by a tunnel the player can drive (no lift). |
| The owner as a dotted hologram (70 000 points, one draw call) | `experience/cave/OwnerFigure.tsx` | The idol in the worship hall, much bigger (~40 m). |
| Procedural cave voices (formant throats, whispers) in Web Audio | `systems/audio/caveVoices.ts` | The start of the mini workers' gibberish voices and the chant. |
| Missions with title cards (each station is a mission) | `systems/missions/missions.ts`, `MissionBanner` | Extended to side missions (a giver, steps, a reward). |
| A fixed sky at one real moment, terrain shadows baked for that sun | `experience/sky`, `docs/SKY.md` | **The day and night cycle is the hardest change** (see section 5). |
| NPC rover, keepers, trials, stunts, collectables | `experience/npc`, `keepers`, `trials`, `stunts`, `collect` | Hooks for missions (races, deliveries, collecting). |

---

## 3. The mini workers

- **Look.** The ByteBuddy body at half size (~0.8 m tall); children at a third (~0.55 m), with bigger heads and
  screens and short wheelbases, so they read as young. Each one has a livery from its clan colour plus a
  personal mark (a stripe, a dent, a sticker or an antenna flag), so a crowd never looks cloned. All drawn in
  one instanced batch, with near and far LOD like the workers.
- **Faces.** The screen already shows eyes, blinking and a scan line. We add expressions (happy, curious, scared,
  sleepy, singing, reverent) as shader states, so 200 faces cost nothing more.
- **Names and roles.** Every mini has a generated name ("Pip-7", "Old Rattle", "Wren") and a role: worker,
  racer, storyteller, child, elder, guard, cantor (leads the chant). The ones with missions have fixed names and
  a fixed home.
- **Voice (an original sound, not a copy of any film's characters).** A small invented language of nonsense
  syllables, made in Web Audio: a little formant voice, pitched high for children and low for elders, with
  chirps, giggles, sighs, "huh?", alarmed squeaks and a hum when idle. No samples and no real words borrowed
  from any film. Since there is no air on the moon, we hear them as the rover hears them: over the radio when
  close (a light band-pass and crackle), and through the ground as a thump when they bump the rover.
- **Animation (procedural, no rigs needed):** wheel spin, a lean into turns, a squash on landing, the head
  looking at things, a nod, a head shake, a hop (a quick spring), a wobble when scared, a spin for joy, a bow
  (head pitch plus body dip), and a sway in time with the chant. The workers' pose spring already does lean and
  head; we add a small "gesture" curve library on top.
- **Count and cost.** ~200 minis, 5 super-fast racers and 80 workers. With instancing that is about 6 draw calls.
  The sim uses the same tiered updates as the workers: every frame near the player, a few times a second far
  away. Anything beyond ~450 m is a dot on the far LOD or isn't drawn at all. Target: no change in GPU time on
  the GTX 1650 and at most +0.5 ms on the Iris Xe, measured headless before and after each phase.

### Where they live: the vacant places

The surface between stations is mostly empty. We place **six villages** (the chart positions are chosen with the
route planner, clear of stations, the ship, the craters' jumps and the cave mouth):

1. **The Yard**: the big flat plain. Football, races, tag, the drag strip.
2. **Tinker's Hollow**: a crater bowl full of scrap. Building, repairing, a junk sculpture that grows each day.
3. **The Nursery**: a ring of soft dunes. Children with two elders: school, games, nap time.
4. **The Market**: a crossroads of the worker lanes. Trading crates, gossip, the storyteller's stage.
5. **The Lookout**: a rim with a view of Earth. Stargazers, the "conspiracy club" and an antenna farm.
6. **The Quarry**: a scarp. Mining crystals, carts, a little rail line with no rails.

Each village has a few props: crates, lamps, a tent made of a solar panel, a flag, a fire that is really a
heater. They are built from the kit we already have, plus 4–5 new small models made procedurally.

---

## 4. One hundred routines

A routine is a small loop with a start, a middle and an end. Each mini picks one by its role, its village, the
time of day and what is near (the player, a friend, a prop). **Bold** = in the first batch (Phase 2).

**Work (day): 1–25**
1. **Inspect a panel**: drive up, scan with the head light, nod, move on.
2. **Carry a crate** from the Market to a village (a crate rides on its back).
3. **Sweep dust** off a solar panel, going back and forth.
4. **Dig**: a hole grows, dust puffs and the digger is buried halfway.
5. **Tow** a broken mini home on a cable.
6. **Survey**: stop, raise the head, sweep the horizon, beep a reading.
7. **Plant beacons** along a line and light them one by one.
8. **Repair a friend**: two face each other, sparks, a happy spin.
9. Polish the hologram guides at a station.
10. Paint lane markings with a stripe left behind that fades.
11. **Mine crystals** at the Quarry: a chip, a glint, into the cart.
12. Push a cart in a team of three, one lagging.
13. Stack crates into a tower; sometimes it falls and they all stare at it.
14. Fix the antenna farm: climb a ramp, adjust, a test beep echoes back.
15. Measure a crater by driving round its rim, counting aloud.
16. Deliver a "letter" (a blinking data cube) to a named mini in another village.
17. Guard duty at the cave mouth (by day it is just a crack; they look nervous).
18. Clean the player's tracks out of the dust behind the rover.
19. Unload the lander's cargo with the worker rovers.
20. Recharge: park facing the Sun with the screen dimmed, a slow fill bar.
21. Weld the junk sculpture at Tinker's Hollow (it grows a little every day).
22. Count stars at the Lookout with a clicker sound.
23. Water the crystals (an ice cube from a crater shadow, carried and tipped).
24. Teach: an elder in front of a row of children, a pointer, call and answer.
25. Inventory: drive along a row of crates, tapping each.

**Play (day): 26–50**
26. **A race to a rock and back**: three or four line up, a countdown beep, go; the winner spins.
27. **Tag**: one chases, the others scatter, and whoever is tagged turns red.
28. **Follow the leader** in a snake behind a child.
29. **Football** with a boulder-ball at the Yard; two goals made of crates.
30. **Hide and seek** behind rocks; the seeker's screen shows counting.
31. Jump the stunt ramps (one rolls, everyone laughs).
32. Donuts in the dust, leaving spiral tracks.
33. Bumper-cars: gentle bumps, giggles.
34. Musical chairs around the market crates.
35. **Dance circle**: bounce in time with a hum; the circle grows as others join.
36. Draw in the dust (a smiley or a star; the player can spot it from the map).
37. Skip "stones" (pebbles) across a smooth crater floor.
38. Ride the low gravity: a big hop off a rim, floating down.
39. A tug-of-war with a cable; the losers tumble.
40. Stack themselves into a tower, wobbling, then collapsing.
41. Chase the rover's shadow.
42. Watch Earth rise at the Lookout, silent, in a row.
43. Copy the player: mimic the rover's turns and stops.
44. A drag race on the long flat, with a timer board.
45. A slalom through beacons.
46. King of the hill on a mound.
47. Play "statues": they freeze whenever the player looks at them.
48. A marble run down a crater wall with crystal balls.
49. Fireworks: a flare popped from a mortar tube, everyone looks up.
50. A sing-along at the Market stage.

**Social (day): 51–70**
51. **Gossip**: two face each other and chatter, glancing at the player.
52. **The storyteller**: a crowd sits in an arc while the elder tells a conspiracy story (section 8).
53. Argue: loud chatter, head shakes, one drives off in a huff.
54. Make up: they meet again, a small bump, a heart icon.
55. A wedding (two minis, arches of beacons, rice made of pebbles).
56. A birthday: a cake with a candle (a little lamp), singing.
57. Elders' council: a ring of five, slow nods.
58. Welcome a new child (a crate opens, a tiny mini rolls out, everyone cheers).
59. A funeral for a broken mini: a line, heads bowed, a beacon left on the spot.
60. Wave at the player (a head tilt and a chirp).
61. Children ask the player's rover to play (they circle it and beep).
62. Shy ones hide behind a parent.
63. Show-off: wheelie in front of friends.
64. A queue at the charging post; someone cuts in; a squabble.
65. Trading at the Market: swap crates, haggle chatter.
66. A news crier with a megaphone (the day's events: "the racer won again!").
67. Pranks: a child sneaks up behind a sleeping elder and beeps.
68. Photo time: a group poses in front of the lander, a flash.
69. Mourning the old moon: an elder alone at the Lookout.
70. A parade on festival days down the worker lanes.

**Following and reacting to the player: 71–80**
71. **Follow the player** at a distance: hiding when the player turns, peeking out.
72. **Fan club**: a gang that chases the rover, cheering whenever it jumps.
73. Escort: a guard rides ahead to clear the way (on missions).
74. Copycat tracks: a child drives exactly in the rover's tracks.
75. Scatter when the rover drives fast through a village.
76. Freeze and stare when the rover stops near the cave mouth at dusk.
77. Hitch a ride: one jumps on the rover's back for a few seconds.
78. A spy reports the player's position to the elders (a radio blip).
79. Block the way to the cave at night (the guards).
80. Celebrate when a station is opened (a "mission passed" crowd cheer).

**Dusk, night and dawn (the ritual): 81–95**
81. **The horn**: everyone stops, turns towards the cave, and the screens go dark red.
82. **Put tools down**: crates set in rows, beacons switched off one by one.
83. **Form the line**: minis come in from every village into one line, in order of rank.
84. **The procession**: the line walks the lanes to the cave mouth, the cantors humming.
85. Children carried on their parents' backs, sleepy.
86. **Into the crack**: down the spiral ramp, lights winking off as they pass.
87. The maze: the line threads the turns; lanterns mark the way.
88. **The hall**: they fill the rings around the altar, row after row.
89. **The chant**: call and response, swelling in waves, the screens pulsing together.
90. **The bow**: thousands of small heads dip at once; the hologram flickers.
91. The offering: crystals mined by day placed on the altar's steps.
92. The sermon: the high cantor speaks; the others whisper back.
93. Trance: still, screens showing the owner's dots.
94. The turn: if the player is seen, every head turns at once (the horror beat).
95. **Dawn**: the hologram dims, the line forms, and back up into the light.

**Special characters: 96–100**
96. **The five super-fast racers**: a never-ending race around the moon on a great circle, in and out of each
    other's slipstream; they pass the player with a whoosh, and a leaderboard on the map shows the laps.
97. The hermit: lives alone in a crater and only talks at night.
98. The prophet: wanders, ringing a bell, warning of "the Maker's return".
99. The lost child: wanders off every day; the parents search, chattering anxiously.
100. The engineer who doesn't believe: the one mini who doesn't go to the cave at night (a mission).

---

## 5. Day and night, 20 minutes

**A 10-minute day and a 10-minute night.** (The real lunar day is 29.5 Earth days; this is an artistic clock.)

| Clock | Phase | What happens |
|---|---|---|
| 0:00–0:45 | Dawn | Sun rises, long shadows, the line comes out of the cave, the villages wake up. |
| 0:45–8:30 | Day | Work and play (routines 1–80). The racers circle. Missions are given. |
| 8:30–10:00 | Dusk | The horn (81), the tools down, the line forms and walks (82–85). Sun goes down. |
| 10:00–10:45 | Descent | The line goes down the ramp and through the maze (86–87). |
| 10:45–19:15 | Night | Worship in the hall (88–94). On the surface: empty villages, beacons, Earthshine. |
| 19:15–20:00 | Pre-dawn | The hologram dims; the line comes back up (95). |

**How the light changes.** Today the Sun is held at one moment and the terrain's shadows are baked for it. A
full Sun sweep across the sky would need the terrain lighting rebuilt every frame (too expensive on the Iris
Xe). The plan:

- The Sun **rises and sets along its present azimuth**: its elevation goes from about −8° to a noon of about 35°
  and back. The baked terrain shadows are **blended** between three bakes (low sun, mid sun and high sun, made
  once, offline). The shadow map for rovers and props redraws on a slow timer while the Sun moves.
- **Night is Earthshine**: Earth, almost full, lights the ground a cold blue at ~2 % of sunlight; stars and the
  Milky Way come up in the grade; beacons, villages and the cave mouth glow warm. The colorist owns the look of
  dawn, dusk and night (`moon-colorist`).
- The **sky's real-moment ephemeris** stays for Earth, planets and stars; only the Sun's elevation follows the game
  clock. A small sun-and-moon dial on the HUD shows the time (kept minimal), and the pause map shows "night in
  2:10".
- **Player options:** skip to night or dawn (in the pause menu), freeze the clock, and `?x=day` / `?x=night` for QA.

---

**As built (2026-12-14):** the call up is at `DAWN_OUT` = 4 min before sunrise; they come up their stair-house on the
Crack's dais (four a second) and walk home, all home ~45 s after sunrise. Nobody appears or vanishes: they walk in
through the stair's door at dusk and out at dawn, and walk the Hall's aisles to their places (`ritual.ts hallTimes`).
What each does by day is chosen by its wants (energy, company, fun, work), its nature (social, diligent, curious,
bold) and the hour; each remembers how the player treated it (`trust`).

---

## 6. The new cave: the Crack, the Maze and the Hall of the Maker

**The entrance.** By day, a long dark crack in a plain with two leaning slabs either side, carved with the same
script as the Deep's standing stones, and nothing else. At dusk thin lines of light run up the slabs, the crack
breathes out dust, and the minis' lanterns gather round it. A **wide spiral ramp** (no lift) leads down; the
rover can drive it. As you go down, the surface fades out and the cave streams in (built in workers, as the
Deep's caves are), and gravity turns smoothly from "towards the centre" to "straight down".

**The maze.** About 40 narrow galleries in a hand-made labyrinth (not random: it is a temple), with switchbacks,
false ends, a "hall of eyes" (hundreds of dark screens set in the walls that light up as you pass), niches of
sleeping minis (by day), and a little shrine at every junction. The minis' path is lit by their lanterns at
night; by day it is dark and the player needs the rover's lights.

**The Hall of the Maker.** A cathedral-sized hall (~200 m across, ~90 m high), stepped rings of terraces down
to an altar, with pillars of crystal and a slit in the roof where Earth's light falls on the altar at midnight.
Over the altar floats **the owner's dotted hologram at ~40 m**, turning slowly, eyes as two brighter clusters.
At night: up to 200 minis on the terraces, every screen pulsing with the chant. By day it is empty and silent;
the hologram is a faint idle flicker.

**The connection to the Deep.** At the bottom of the maze a sealed door. Open it (Side mission 30) and a long
driveable tunnel (~400 m, sloping down at under 12°) runs to one of the Deep's outer chambers. From then on the
Deep can be entered either way: by the lift, or on wheels through the Hall. Both caves stream as one network.

**The cinematic night (the "absolute cinema" part).**
- **Camera.** When the player first follows the line in at dusk, an optional cinematic: a slow crane down the
  ramp behind the lanterns, the line snaking into the dark, the doors closing behind. In the hall a wide shot
  of the terraces filling, then a push on the hologram.
- **Sound.** The horn (a low brass-like drone made in Web Audio); in the hall a chant built from hundreds of
  little voices (a few voices granulated into a choir), a sub-bass pulse, a bell at each bow, and true silence
  at the moment every head turns. Reverb sized to the hall.
- **Horror beats, rare and quiet:** the turn (94), a child that looks at the player and whispers your name in
  their language; the hologram's head turns to the player once a night; lanterns go out behind the player in the
  maze; the line on the way out is one shorter than on the way in.
- **Never cheap:** no jump scares with a loud noise, nothing gory. Unsettling, never cruel (the owner's portfolio
  is still a portfolio).

---

## 7. Thirty side missions

Each one has a **giver** (a named mini with a marker on the map and a face), 2–5 steps, a short cutscene at
start and end, and a reward (a collectable, a rover livery, a lore page, a new ability). Like the stranger
missions of story-driven open-world games: small human stories, not chores. They are given at a fixed time of
day and some only at night.

| # | Title | Giver | When | What you do |
|---|---|---|---|---|
| 1 | Lost Child | Mama Brine | Day | Find Wren, who wandered off; follow the tiny tracks to a crater; bring her home on the rover's back. |
| 2 | The Racer's Challenge | Bolt (one of the five) | Day | Race the racers for one lap of the moon; three tries; win a racing livery. |
| 3 | Fan Mail | The fan club | Day | Do three stunts in front of the fans; they make you a flag. |
| 4 | Crate Run | Old Tally (Market) | Day | Deliver five crates against the clock without dropping one. |
| 5 | Junk Art | Tinker | Day | Bring three special pieces of scrap from three wrecks to finish the sculpture. |
| 6 | The Missing Letter | Pip-7 | Day | Follow a courier's trail to a letter dropped in a crater; it is a love note. |
| 7 | Stargazer | Lumen (Lookout) | Day | Point the rover's camera at five named stars and planets (real sky). |
| 8 | Hide and Seek | Children | Day | Find eight hidden children in a village. |
| 9 | The Storyteller's Proof | Old Mott | Day | He says the moon "rings like a bell"; take him to a seismometer to "prove it" (real Apollo fact). |
| 10 | Quarry Collapse | Foreman Grit | Day | Dig out three trapped minis with the rover's arm before the dust settles. |
| 11 | Football Final | The Yard | Day | Play goalkeeper with the rover for one match. |
| 12 | The Tower | Stacker | Day | Help stack the tallest crate tower; don't topple it with the rover. |
| 13 | The Recluse | The hermit | Night | Find him in his crater and listen to his story; he warns you about the Hall. |
| 14 | Shadow | — | Day | You are being followed; catch the spy (routine 71) without scaring it off. |
| 15 | Antenna Farm | Lumen | Day | Align three dishes to Earth; the moon gets "radio" (a music station of their chatter). |
| 16 | Ice Run | Gardener Fen | Day | Fetch ice from a permanently shadowed crater (real lunar fact) before it sublimates. |
| 17 | The Wedding | Two minis | Day | Escort the couple through the village; bring the beacon arch. |
| 18 | The Engineer Who Doubts | Cog | Day → Night | Help Cog hide from the horn; at night, cover for him in the empty village. |
| 19 | Blair's Spires | Old Mott | Day | Find the six "spires" he swears are alien; photograph them (they cast long shadows at dawn). |
| 20 | The Waving Flag | The conspiracy club | Day | Investigate the "flag that waves in a vacuum" at the lander (the answer: it was the rod and the wiggle). |
| 21 | No Stars in the Photo | The conspiracy club | Night | Take a photo by day and by night; learn about exposure. |
| 22 | Glimmer | Lumen | Night | Watch for a transient lunar phenomenon at a named crater; it happens once a night. |
| 23 | Night Shift | Guard Ash | Night | Sneak past the cave guards without being seen (a stealth mission). |
| 24 | The Procession | — | Dusk | Follow the line all the way into the Hall without being noticed. |
| 25 | Offering | High cantor | Night | Bring the night's offering (crystals from the Quarry) to the altar. |
| 26 | The Turn | — | Night | Stay in the Hall through the whole service; survive the moment every head turns. |
| 27 | The Missing One | Mama Brine | Dawn | The line came out one short; find who is missing in the maze. |
| 28 | Lanterns | Children | Dusk | Light the 12 lanterns of the maze before the line arrives. |
| 29 | The Racers' Secret | Bolt | Night | Follow a racer that leaves the circuit at night; where do the racers go? |
| 30 | The Sealed Door | The hermit | Night | Find three keys in the Hall and the maze; open the door to the Deep; drive through. |

---

## 8. The moon's conspiracy lore

The **storyteller**, the **conspiracy club** and the **prophet** tell these. Each one has an in-game "lore page"
(a card in the pause map's journal) with **what people claim**, **what is true** and a source. Facts are
facts; theories are labelled as theories; nothing is presented as true when it is not. Sources: the Wikipedia
articles named below. Every claim is checked against the article before it goes in the game, and a short
"Sources" line is shown in the journal.

| Lore | Claim | The truth (from the article) | Wikipedia |
|---|---|---|---|
| The Fake Landing | The Apollo landings were filmed on Earth. | Thoroughly refuted: retroreflectors still used today, independent tracking, 382 kg of samples, LRO photos of the sites. | *Moon landing conspiracy theories* |
| The Waving Flag | The flag waves, so there was air. | A horizontal rod held it out; it moved only while handled. | same |
| No Stars | There are no stars in the photos. | Exposure set for the sunlit ground. | same |
| The Ringing Moon | "The moon rang like a bell for an hour." | True that Apollo 12's ascent stage impact made the seismometers ring for nearly an hour; explained by the dry, broken crust. | *Apollo Lunar Surface Experiments Package*, *Moonquake* |
| Spaceship Moon | The moon is a hollow alien ship (Vasin and Shcherbakov, 1970). | No: its moment of inertia and seismology show a dense core. | *Hollow Moon* |
| The Great Moon Hoax | Bat-winged people live on the moon (*The Sun*, New York, 1835). | A newspaper hoax. | *Great Moon Hoax* |
| Project A119 | The US planned to set off a nuclear bomb on the moon. | True (1958–59), never carried out. | *Project A119* |
| Blair Cuspids | Spires photographed by Lunar Orbiter 2 are artificial. | Long shadows from a low sun on rocks. | *Blair cuspids* |
| Somebody Else Is on the Moon | Giant machines in the craters (George Leonard, 1976). | Misread photos. | to be sourced (search Wikipedia for Leonard) |
| Apollo 20 | A secret mission found an alien woman. | A 2007 internet hoax. | *Apollo 20* (the cancelled mission; check the hoax is covered, else find a source) |
| The Nazi Base | A secret base on the far side. | Fiction and myth. | *Nazi UFOs* |
| The Dark Side | One side is always dark. | The far side has day and night; it is just never seen from Earth. | *Far side of the Moon* |
| Glimmers | Lights seen flashing in craters. | Real reports (transient lunar phenomena), causes debated. | *Transient lunar phenomenon* |
| Too Perfect | The moon fits the Sun exactly in an eclipse, so it was placed. | A coincidence of this age; the moon is moving away 3.8 cm a year. | *Solar eclipse*, *Lunar Laser Ranging experiment* |
| Mascons | Hidden structures under the maria. | Real dense mass concentrations, mapped by GRAIL. | *Mass concentration (astronomy)* |
| The Mystery Hut | China's rover found a hut on the far side (2021). | It was a rock. | *Yutu-2* |
| The Lost Tapes | NASA erased the original landing tapes. | True that some original telemetry tapes were reused; the broadcast survives. | *Apollo 11 missing tapes* |
| The Fake Moon Rock | A museum's moon rock was petrified wood. | True (Rijksmuseum, 2009); it was a gift, not from NASA's samples. | *Moon rock* |
| The Van Allen Belts | Astronauts would have died in the radiation. | The trajectory crossed the belts quickly; the dose was small. | *Van Allen radiation belt* |
| Lunacy | The full moon makes people mad. | Studies find no reliable effect. | *Lunar effect* |
| Born of a Collision | The moon came from Earth. | True: the leading idea is a giant impact (Theia). | *Giant-impact hypothesis* |
| Ice in the Dark | There is water on the moon. | True: ice in permanently shadowed craters. | *Lunar water* |
| The Swirls | Strange bright swirls that defy weathering. | Real (Reiner Gamma), tied to magnetic anomalies. | *Lunar swirls* |

**The game's own myth** (the "shocking thing" inside the world, original to this game): the minis believe the
moon was built by "the Maker" (the owner), who left them to keep it until the Maker's return. Their
storytellers mix the real conspiracies above into this myth ("the Maker rang the moon like a bell to wake
us"). The Hall is the proof they show the player. Whether the Maker is the player, the owner, or something
under the Deep is left open (decision 6).

---

## 9. The order to build it

| Phase | What | Done when |
|---|---|---|
| 1 | **The clock**: day/night cycle (sun elevation, blended shadow bakes, night grade, Earthshine), HUD dial, `?x=day/night`, skip in the pause menu | A 20-minute loop runs; GPU time ≤ +0.3 ms on both GPUs; screenshots of dawn, noon, dusk, night |
| 2 | **The minis**: model variants (mini, child), liveries, expressions, gesture library, voices, the six villages, routines in bold | 200 minis living by day; no FPS loss |
| 3 | **The racers and followers**: the 5 around the moon, followers and fan club, the remaining day routines | Racers lap the moon; leaderboard on the map |
| 4 | **The Crack, Maze and Hall**: the cave, streaming, ramp, gravity blend, the giant hologram | Driveable from the surface into the Hall and back |
| 5 | **The ritual**: horn, procession, descent, worship, dawn return; sound design; cinematic camera | One full night watched headless, frame by frame |
| 6 | **The tunnel to the Deep** | Drive from the Hall into the Deep and back without the lift |
| 7 | **Side missions** 1–30 and the mission journal; the lore pages | Every mission can be finished; tests for each step |
| 8 | **Polish**: grade, sound mix, accessibility (subtitles for the chatter, a horror-intensity setting), QA on both GPUs | Release |

Every phase is committed, pushed to master and deployed when it is done (the owner's rule).

---

## 10. Risks and how we handle them

- **Frame rate on the Iris Xe.** The surface already costs 17–19 ms there (over the 16.7 ms budget). Adding life
  must come with savings: crowds drawn only near the player, impostor dots far away, the sim in a worker. Each
  phase is measured on both GPUs; nothing ships that costs more than its budget.
- **The baked lighting.** A moving Sun breaks the baked terrain shadows; the three-bake blend is the cheapest
  answer that still looks right. If the bakes are too big to download, the night can be faked with the Sun
  held low (a "long dusk").
- **The cave in the surface world.** Today caves load only when the lift goes down. The walkable ramp needs the
  load to start as the rover approaches and finish before the ramp ends (the ramp's length buys the time).
- **Loading weight.** New audio is synthesised (no files). New models are tiny or procedural. The hologram is
  already there.
- **Originality.** The minis' design, voices and names are our own, not any film's characters. The side
  missions borrow only the structure of stranger missions, never any game's content.
- **Tone.** The night is a cult, not a gore show; a setting lets players turn the horror down or skip the
  ritual.

---

## 11. The team (agents)

Existing agents and their parts: `moon-technical-director` (plans and checks), `moon-performance-engineer`
(every phase's budget), `moon-world-graphics` (the clock, the light, the villages), `moon-colorist` (dawn, dusk,
night), `moon-cave-builder` (the Crack, the Maze, the Hall, the tunnel), `moon-animation-vfx` (gestures,
expressions, dust, the hologram), `moon-sound-designer` (voices, horn, chant), `moon-gameplay-ux` (cinematic
camera, missions UI), `moon-narrative-designer` (the myth, the dialogue), `moon-qa-release` (headless checks).

New agents for this work (in `.claude/agents`):
- **`moon-crowd-ai`**: the civilisation simulation: schedules, routines, roles, villages, the procession, the
  racers, followers, and the budget for 300 agents.
- **`moon-mission-designer`**: the 30 side missions, the giver characters, steps, rewards, journal and tests.
- **`moon-cinematic-director`**: the night as cinema: shots, pacing, horror beats, the ritual's choreography
  with sound and light.
- **`moon-lore-researcher`**: the conspiracy lore pages, every claim checked against its Wikipedia article,
  sources recorded.

---

## Decisions for the owner

1. **Day length.** 10 minutes of day and 10 of night, as asked, or a shorter night (e.g. 7 minutes) so players
   are not in the dark too long?
2. **Who is worshipped.** The hologram of the owner (the dotted figure we have), as asked: confirm.
3. **How many minis.** ~200 minis plus 30 children plus 5 racers (recommended for the Iris Xe), or more?
4. **Horror level.** Unsettling and quiet (recommended), or darker?
5. **Where the Crack is.** A new site on the big plain between the stations (recommended), or next to the
   existing cave mouth?
6. **The myth's answer.** Leave open what the Maker is (recommended), or reveal it in mission 30?
7. **Start with Phase 1 (the clock)?** It changes the whole moon's look and everything else depends on it.
