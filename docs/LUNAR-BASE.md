# The base — what each site is for, and how they work together

The station sites are one working lunar outpost, modelled on the architecture NASA and its partners have published for a sustained surface presence:
- the Artemis Base Camp concept and the Moon to Mars architecture;
- the Fission Surface Power and Vertical Solar Array Technology (VSAT) projects;
- PRIME-1 / TRIDENT and VIPER (ice prospecting);
- IPEx (excavation) and molten-regolith oxygen extraction (ISRU);
- LuSEE-Night and the FARSIDE array (radio astronomy);
- LunaNet and the LTE network flown on IM-2 (communications);
- the Farside Seismic Suite, laser retroreflectors and the Lunar Environment Monitoring Station (science).

Each site has one job. They depend on each other through two networks you can see on the ground: **power cables** run out from the power station to every site, and every site has a **comms antenna** aimed at the comms hub's tower. The site pages under `src/experience/stations/` build exactly this.

| Station (portfolio) | Site | Its job in the base | Takes | Gives |
|---|---|---|---|---|
| Certifications | **Power station** | A 40 kWe fission reactor (shielded core buried in a regolith berm, its radiator wings spread like petals, on a mast) and a VSAT tower: vertical solar blankets turning with the Sun, for daytime peaks and backup. A power management unit distributes the power. | Nothing: the base's root. | Power over cables to every site. |
| Contact | **Comms hub** | Direct-to-Earth: a 6 m Ka/S-band dish that tracks Earth. A lattice LTE tower serves the base's local network (every rover, suit and site), and an optical (laser) terminal handles high-rate links. | Power; data from every site. | The base's voice to Earth, and the local network. |
| About | **Crew habitat** | A rigid surface habitat for four, horizontal on its legs: a regolith-bag radiation berm round its lower half, an airlock with two suitports (EVA suits docked on the back), a window cupola, and radiators on the roof. | Power; oxygen from ISRU; comms. | Crew. |
| Experience | **Ice prospecting drill** | A 1 m-class rotary-percussive drill (TRIDENT-style) on a lander-style deck. It drills in steps and brings up cuttings, and a mass spectrometer reads the volatiles (water, CO₂…) in them. A core rack holds the drilled sections. | Power; comms. | Where the ice is, for ISRU. |
| Projects | **ISRU plant** | An excavator (counter-rotating bucket drums, IPEx-style) shuttles regolith to a hopper. A reactor extracts oxygen from it (molten-regolith electrolysis). A liquefier and insulated LOX tanks store the product. A regolith 3D-printing gantry builds pads and berms. | Power; regolith; comms. | Oxygen (to the habitat and for landers' propellant), and construction. |
| Skills | **Science station** | Geophysics and a sample lab: a seismometer under its gold thermal blanket, a laser retroreflector array (aimed at Earth), an environment mast (dust, radiation, plasma), and a mobile sample-analysis rover whose arm picks up, scans and stows samples. | Power; comms. | Science data. |
| Education | **Radio observatory** | Far-side-style low-frequency radio astronomy: crossed dipole antennas laid out across the ground, a receiver hub, and a small optical telescope on a pier that slews between targets. | Power; comms. | Science data. |
| Building (start) | **The lander** | How everything arrived (the existing lander model). | | |

## What moves
- **Power station:** the VSAT blankets turn to follow the Sun, the reactor's status lights pulse, and the radiators are static.
- **Comms hub:** the dish holds Earth with small corrections, the laser terminal's turret holds its link, and the LTE tower's obstruction lights blink.
- **Habitat:** the cupola is lit, the airlock's status lights change (cycling), and a suitport hatch opens and closes now and then.
- **Drill:** the drill string turns and plunges in steps, then lifts to clear cuttings, which spill out.
- **ISRU plant:** the excavator drives back and forth with its drums turning, the 3D printer's gantry and head trace a pattern, and the plant's lights pulse.
- **Science station:** the sample rover's arm reaches, scans and stows, the environment mast's sensor head turns, and the seismometer's light blinks.
- **Observatory:** the telescope slews between targets and pauses on each, and the receiver lights blink.

## What sounds (heard close, through the suit: structure-borne)
- **Power station:** a deep electrical hum.
- **Comms hub:** servo whirs as the dish corrects, and data chirps.
- **Habitat:** life-support pumps and fans.
- **Drill:** a grinding rumble that rises as it bites.
- **ISRU plant:** the excavator's grinding drums and the plant's pumps.
- **Science station:** the arm's servos and instrument beeps.
- **Observatory:** the telescope's slew motors, and quiet electronics.
