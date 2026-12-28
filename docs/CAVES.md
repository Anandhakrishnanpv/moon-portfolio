# The Deep — the caves under the moon

*Story and design proposal, for the owner's review before the game flow is built. Status 2026-12-12: the
environment is built (below, "What exists now"); everything under "Proposal" is a proposal, nothing of it is
built yet.*

---

## What exists now

- **The mouth and the lift hall.** In the hidden crater (`world/cavePlace.ts`, `CAVE_CHART`) an outcrop of dark
  rock with an arch in its face and two amber beacons either side (`experience/cave/CaveMouth.tsx`). Behind the
  arch a hall is carved out of the rock round the lift (`LiftHall.tsx`): a steel headframe over the shaft with two
  cable wheels that turn as the lift runs, a concrete apron, a guard rail open toward the
  arch, four caged amber lamps (their light baked into the rock), a console, cable trays. The ground under the
  hall is levelled (`terrain/heightfield.ts`, `hallFloor`).
- **The lift** (`lift.ts`, `LiftShaft.tsx`, `CaveDirector.tsx`). Drive onto the platform just inside the arch: it
  takes the rover, the camera eases to a shot over its shoulder, and the platform sinks down a lamp-lit shaft. The
  caves load and build during the ride (at least 7 s of it; the chunks nearest the landing first, and the ride lands
  once those within `NEAR_R` = 120 m are in); it catches a rover heading for the middle up to ~7 m out, at speed,
  and brakes at the end rather than slowing all the way; then the ride crosses, seamlessly, into the caves' own
  shaft and sets the rover down on the pad at the **Shaft Foot**, facing the first tunnel. One shot, no black. On
  the pad below, E rides it back up; at the top the platform turns so the rover faces out.
  The deck (`liftDeck.ts`) is 7.2 m across, solid to its edge, and at every stop — the mouth, the Crack, both pads
  below — a steel collar closes the ground to it, flush: there is no gap to drop a wheel in; its outer side is a
  15° ramp, for where the caves' floor dips (up to 0.9 m, at a tunnel's opening). At the mouth the deck sits just
  over the highest ground under it, the ground is open over the shaft (`pitUniforms`, terrainMaterial.ts: drawn
  only — the physics ground stays, the deck stands on top of it) and the outcrop's rock is bored through. While it carries the
  rover, the deck, the camera and the rover are all drawn from the same frame's ride (`CaveDirector.tsx` runs first;
  `roverControl.place` sets the rover on the deck after the physics has drawn its bodies).
- **Loaded only when you go in.** The caves' code, layout and meshes are a separate bundle, loaded when the lift
  starts down; their meshes are built in workers while the screen is black, and everything (geometry,
  colliders, materials) is dropped when you come back up. On the surface nothing of them is drawn or kept.
- **50 chambers in a maze** (`experience/cave/layout.ts`): 49 chambers on a ring 115–330 m out from the core,
  joined by 62 tunnels that never cross (a Gabriel graph cut back to a random spanning tree plus about one loop
  in five), so there are dead ends, circuits and shortcuts. Every chamber is reachable; no tunnel climbs more
  than 12°. Three tunnels only lead into the **Heart Hall**, a 120 m dome at the moon's centre.
- **Kinds of chamber**: grotto (15), crystal (7), lamp moss (6), gallery (5), the old marks (5), shaft (4),
  lake (3), choir (3), the Shaft Foot and the Heart Hall. Each has its own light baked into the rock.
- **Real rock.** The caves are a signed distance field (`sdf.ts`): ellipsoid chambers on flat floors, elliptic
  tunnels on sloping floors, blended with a smooth minimum, roughened by noise and horizontal strata. They are
  meshed with surface nets on a 1 m grid in 32 m chunks (`build.ts`): ~920 000 triangles in 449 chunks, closed
  (no holes, tested), and the same triangles are the physics' ground and walls. Grown on them: stalactites,
  stalagmites, boulders, glowing crystals, lamp-moss caps, standing stones with an original script. The rock's
  material is triplanar (no stretching), with a normal map, iron-stained strata and pale dust where it faces up.
- **The puzzle** (`maze.ts`, `Keystones.tsx`). The Heart Hall's three ways in are sealed by veils of light. Three
  keystones stand in three of the maze's dead ends, farthest from the lift and far apart; reach one and it wakes
  (a bell, a caption). There is no trail or waypoint (the owner's wish: the way is the player's to find). On
  arrival a caption says what to do; at a sealed veil another says what opens it. With all three awake the veils
  fall.
- **Real equipment** (`props/PropField.tsx`, 2026-12-16): crates, radios, work lamps, NASA's lander and Z2 suit about the
  myth sets, the lift hall, and the expedition's camp beside the lift's pad (layout `CAMP`). One instanced mesh a part,
  only what's within 85 m drawn; each piece carries the two nearest glow lights itself, by the rock's own light law.
  The rock's relief and tone are a scanned rock face (`textures/moon/cave-rock.jpg`).
- **Moon myths** (`MythSets.tsx`, `content/moonMyths.ts`, layout `MYTH_SITES`). Every chamber but the Heart and the
  Shaft Foot holds a set for one of eleven Moon conspiracy theories (the faked landings, the hollow Moon, far-side
  bases, the "dark side", the Moon as a ship, glass towers, the Tranquility spires, the "Apollo 20" wreck, lights
  on the Moon, secret army bases, the Moon as a hologram), placed between the chamber's ways in, under its own
  work lamp. Near one, a plaque on screen gives the claim and what the record shows. Built from plain shapes,
  one set a frame, nearest first.
- **The Heart** (`HoloMachine.tsx`). Under the Heart a machine: a stepped dais, four curved pylons, an emitter
  lens, eight consoles with scrolling script, conduits across the floor. On it the owner as a hologram (the dotted
  figure from their earlier project's About page, `OwnerFigure.tsx`, ~9.5 m, turning). Arriving, the owner's story
  of the moon (`content/moonStory.ts`, a first draft to be changed) is spoken by the browser's voice and captioned;
  E replays it.
- **Sound below** (`systems/audio/caveVoices.ts`). A deep sub-bass pressure and a far rush of air, and every
  7–20 s something like a voice in the dark: a throat through moving vowels, a whispered chatter, a sliding moan.
  No creatures (removed 2026-12-13 at the owner's request); no sunlight anywhere below.
- **Level gravity below.** Deep in the moon gravity points straight down (`world/deep.ts`), so the caves are
  built as level chambers round the core; on the surface it pulls toward the centre as before.
- **Measured** (headless, `scripts/qa/caves.js`, GPU time per frame from timer queries, full resolution):

  | | surface by the mouth | caves (10 views) |
  |---|---|---|
  | GTX 1650 | 6.5–6.7 ms | 1.5–2.2 ms |
  | Iris Xe (Edge) | 17–19 ms | 8.3–9.6 ms |

  The caves cost about a third (GTX) to a half (Iris Xe) of what the surface does. Building them takes ~2 s of
  CPU in four workers; the ride down is 4–6 s on the dev machine, up to ~11 s when the CPU is busy.
- **The mini workers' temple** (2026-12-14, docs/MINI-WORKERS.md): a second way down — the Crack, on the surface
  at chart (−90, 450): drive onto its dais and the same lift takes you to the **Crack Foot** (`lift.gate`: the
  platform waits in whichever gate is nearer). From there a maze of ten **cells** leads to the **Hall of the
  Maker** (42 m across; the minis' own way down is a stair-house on the dais's far side, `crackPlace.ts STAIR`): the owner's hologram ~38 m tall, eight tall stones between red rim lights, and at night
  up to 200 minis in rings, bowing in waves, chanting (`temple/MakerHall.tsx`, `systems/audio/hallChant.ts`).
  A wide tunnel runs from the Hall on to the nearest chamber of the Deep: drive it, no lift. The temple's
  chambers are kind `temple` / `crackfoot` / `cell` (`layout.ts` addTemple, `isTemple`), with no myth sets
  and no keystones. Measured (`scripts/qa/temple.js`, full resolution): the Hall at night 3.3 ms (GTX 1650),
  ~13.4 ms (Iris Xe, Edge); empty by day 2.1 / ~9–10 ms.

---

## Research notes (what shaped this)

- **Knowledge as progression.** Outer Wilds is built on curiosity-driven exploration where knowledge is the only
  lasting reward: every place pays out something you learn, even when it isn't the answer you wanted
  ([GDC Vault: Sparking Curiosity-Driven Exploration Through Narrative in Outer Wilds](https://gdcvault.com/play/1027008/Independent-Games-Summit-Sparking-Curiosity);
  [Game Developer: how Outer Wilds piques curiosity](https://www.gamedeveloper.com/design/live-die-repeat-how-i-outer-wilds-i-piques-curiosity-in-an-ambivalent-solar-system)).
  → The maze should reward every detour with a fact, not a key.
- **Environmental storytelling.** Arranging the world so that objects suggest a story; when storytelling is
  central, the level's shape mirrors the story's
  ([Game Developer: environmental storytelling](https://gamedeveloper.com/design/environmental-storytelling);
  [GDC Vault](https://gdcvault.com/play/1025178/contactUs)). → The descent into the core *is* the plot.
- **Sightlines and sound in the dark.** Subnautica's caves work through what you can't see as much as what you
  can, through location-specific music and positional audio cues
  ([Game Developer: inside the design of Subnautica](https://www.gamedeveloper.com/design/video-inside-the-design-of-i-subnautica-i-)).
  → Sound is the navigation aid underground (see Sound).
- **Procedural caves.** SDF caves combined with a smooth minimum and warped by noise, culled by chunk
  ([ProcGrotto](https://quinti.itch.io/procgrotto)); caves as unions of passages with varied cross-sections
  ([Infinite Photorealistic Worlds](https://arxiv.org/pdf/2306.09310)); surface nets as the mesher
  ([fast-surface-nets](https://docs.rs/fast-surface-nets/0.1.0/src/fast_surface_nets/lib.rs.html)).
- **The real Moon.** Lava-tube skylights such as the Marius Hills pit (~65 m across, ~34 m deep) are real
  candidate cave entrances ([NASA](https://science.nasa.gov/photojournal/marius-hills-pit-lava-tube-skylight/);
  [ESA](https://www.esa.int/ESA_Multimedia/Images/2020/10/Skylight_on_the_Moon)).
- **The conspiracy.** The "Spaceship Moon" idea (Vasin and Shcherbakov, 1970) and the Apollo 12 "rang like a
  bell" seismic reading are the root of the hollow-moon theory; science says the Moon is solid with a small
  dense core ([Wikipedia: Hollow Moon](https://en.wikipedia.org/wiki/Hollow_Moon);
  [Skeptoid](https://skeptoid.com/episodes/4776)). → We use the theory as in-world folklore the player can test,
  never as a claim about the real Moon.

---

## Proposal: the story

### Premise

The relay is down. ECHO, the relay satellite, has been carrying the Commander's link home. Repairing the eight
surface stations restores the network — but one signal ECHO can't account for keeps cutting across every
channel: a slow pulse, twelve seconds apart, coming from *inside* the moon.

### The three acts

1. **Signal lost (the Shaft Foot and the outer ring).** Going down cuts the Commander off: ECHO's voice breaks up
   and is gone by the first tunnel. The Shaft Foot holds the last expedition's camp — the amber lamps are
   theirs — and their logs say they followed the pulse down. The player's tool is a **seismic sounder** on the
   rover: tap the ground and the rock answers. The pulse is louder toward the core.
2. **The marks (the middle ring).** The standing stones carry a script that is counted, not written: rows of
   strokes. The five ruin chambers each give one rule of it. Crystals ring when sung to (the choir chambers);
   lakes hold perfectly still water that shows the ceiling's marks reflected. The player learns that the marks
   are a **map of the maze as a sound** — each chamber has a tone, and the script spells routes in tones.
3. **The Heart (the core).** The three ways in are sealed by tone locks: play a chamber-route in tones and a seal
   opens. In the Heart Hall the pulse is the Heart itself — a transmitter older than the Moon's crust, broadcasting
   the same twelve-second beat for four billion years. **The twist:** it isn't calling anyone. It's *listening*,
   and the pulse is an echo-sounder: it pings the solar system and waits. The relay outage on the surface was the
   Heart's ping drowning ECHO's carrier. The player re-tunes the Heart's beat to ECHO's carrier, which (a)
   restores the link home and (b) answers the Heart for the first time in its existence.

### The ending beat (ties into the existing ending)

Back on the surface ECHO's signal is clean. The launch home plays as now — but with the Heart's tone woven into
the countdown, and one new line from ECHO over the closing card: *"Commander… something just answered us back."*

### Mysteries that unfold

- Who the last expedition were, and why their camp is six hundred metres down with no way they could have built
  the lift (the lift predates them).
- Why gravity is level in the caves (the Heart's field holds them — the "hollow moon" isn't hollow, it's *held*).
- Why the moon "rings like a bell" (in-world: the Heart's ping; the Apollo 12 reading becomes a found document).
- Whether the visitors' ship in the crater (already in the game) came for the Heart, or because of it.

---

## Proposal: gameplay

**Core loop:** drive → listen (sounder) → read the rock (marks, crystals, water) → learn a rule → open a way.
Progress is knowledge, not inventory, so nothing is lost if you leave and come back.

| Mechanic | What it does | Uses |
|---|---|---|
| Seismic sounder (hold F) | A ring of sound travels out through the rock; the direction and delay of the echo show on the HUD as a soft arc. | Finding the way toward the pulse; finding hollow walls (secret passages). |
| Tone (E at a crystal/stalagmite) | Each choir pipe and crystal rings a pitch. | Learning chamber tones; opening seals. |
| Mark reading (E at a stone) | Shows the stroke rows as a staff; one rule per ruin chamber. | Decoding routes. |
| Tone locks (the Heart's three gates) | Play a route as a sequence of tones. | The last gate. |
| Survey map | The map fills in as you drive (fog of war), chambers named as found. | Navigation; completion %. |
| Lamp beacons | Drop an amber beacon (B) to mark where you've been. | Breadcrumbs in the maze. |

Puzzles follow the house rule of the surface stations: original designs, inspired by the clarity of the great
puzzle games, no copying of any game's look or puzzle set.

## Proposal: controls (additions only)

- **F (hold)** — sounder ping (on foot, F still gets out of the rover: the sounder moves to **T** if that clashes).
- **E** — interact (ring, read, place on a seal) — as on the surface.
- **B** — drop a beacon.
- **M** — the survey map (the pause map shows the caves when you're below).
- Gamepad: sounder on LB, beacon on D-pad down.

## Proposal: sound design

- **Silence is the base layer.** Below, the surface ambience and radio stop; there is only the rover, the rock and
  the pulse.
- **The pulse**: a deep, slow thump every 12 s, positional, low-passed by the rock between you and the Heart —
  the player can navigate by it with eyes closed.
- **Each chamber kind has a voice**: drips and their echoes (grottoes, with the echo time set from the chamber's
  size), crystal shimmer (high, glassy), moss (a soft breathy hiss), choir (resonant hum that swells when you
  stop), lakes (a dead, damped stillness), the shaft (wind from above).
- **Reverb by place**: tunnels short and tight, chambers long, the Heart Hall cathedral-long.
- **ECHO's radio** breaks up with depth (bit-crushed, dropouts) — the "signal lost" feeling is heard first.
- All Web Audio synthesis, as the rest of the game (no new audio downloads).

## Proposal: interactive things

Choir pipes (ring), crystals (ring, glow brighter when rung), standing stones (read), the lake surfaces (show the
roof's marks reflected), the last expedition's camp (logs, a broken rover, their lamps), the lift (ride),
loose boulders on slopes (roll when bumped), stalactites that drop if the sounder is used under them (a hazard).

## Proposal: secrets and easter eggs

- **Hollow walls**: some dead ends ring hollow under the sounder; drive through the thin rock (it crumbles) into a
  hidden chamber. (The maze's dead ends are where these go.)
- **The 13th tone**: the script has twelve tones; one stone has a thirteenth. Playing it at the Heart gives a
  different closing line.
- **The bell**: tap the sounder exactly on the pulse's beat in the Heart Hall: the whole moon rings, the camera
  shakes, and a document unlocks — the Apollo 12 seismic reading (a real-history nod, presented as in-world folklore).
- **Footprints that aren't ours** in one lake chamber's mud, leading into the wall.
- **The expedition's portfolio**: one of the logs is the owner's own work, written as a field journal
  (the portfolio content, in-world).

## Proposal: conspiracy threads (in-world folklore only)

- *Spaceship Moon*: a found pamphlet arguing the moon is a hollow ship; the caves half-prove and half-mock it
  (it isn't hollow — it's held).
- *It rings like a bell*: the Apollo 12 reading, and the Heart's ping as the in-world explanation.
- *The far-side lights*: the existing surface events (lights, a streak, a watcher) are the Heart's ping seen
  from outside.
- *The visitors*: the crater ship's crew have been down before — their marks are older than ours but younger
  than the stones.

These are written as things characters believe, never as claims about the real Moon.

---

## Questions for the owner

1. **Tone**: mystery-and-wonder (as proposed), or the older underground's horror? (The archive on branch
   `archive/hollow-moon` was horror-led.)
2. **On foot below?** At present the rover only (getting out is off underground). Should the astronaut walk in the
   caves (closer, more intimate puzzles), or stay a driving game throughout?
3. **How hard is the maze?** Pure maze with the sounder as the only guide, or a guided route (the waypoint) with
   the maze as optional exploration?
4. **The Heart's ending**: is "it was listening; we answered" the right twist, and should it change the existing
   launch ending as proposed?
5. **Length**: the whole underground is ~20–40 minutes as proposed. Shorter or longer?
6. **The portfolio**: should any of the portfolio content live in the caves (the expedition's logs), or keep the
   caves purely story?

---

## Where things are (for the next session)

- `src/experience/cave/layout.ts` — the master layout (chambers, tunnels, glows, lift pad); pinned by
  `tests/caveLayout.test.ts`.
- `sdf.ts` — the field; `build.ts` — chunk meshing, baked light, props; `cave.worker.ts` — the builder's worker.
- `CaveWorld.tsx` (lazy) — meshes, colliders, culling; `Heart.tsx`; `caveMaterial.ts`.
- `CaveMouth.tsx` and `CaveDirector.tsx` — the surface entrance and the lift (in the main bundle; small).
- `stores/cave.ts`, `components/CaveTransit.tsx`, `styles/cave.css` — state and the ride's overlay.
- `world/deep.ts` — level gravity deep in the moon (`rover/vehicle.ts`, `world/planet.ts` use it).
- `temple/` — the Crack on the surface (`CrackGate.tsx`, `crackPlace.ts`) and the Hall's crowd and figure (`MakerHall.tsx`).
- QA: `scripts/qa/caves.js` (the full round trip, frame times, screenshots), `scripts/qa/cavesprobe.js`,
  `scripts/qa/lifts.js` (both lifts, crept onto, down and up: caught, no drop, no jitter),
  `scripts/qa/temple.js` (down through the Crack, the Hall, a cell, the tunnel on).
