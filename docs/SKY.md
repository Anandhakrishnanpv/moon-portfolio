# The lunar sky (Phase 7)

Everything in the sky is placed for one real moment: **2026-11-14 21:41 UT**, seen from the landing site
at 42.9° S, 42.0° E. `src/experience/sky/ephemeris.ts` computes it; `src/experience/world/constants.ts`
fixes the site and the moment; `src/experience/sky/Sky.tsx` draws it.

## Why that moment

The site's lighting was designed around a low morning Sun, 13° up, for long raking shadows. A morning
like that comes round once a lunar month. A search from October 2026 to March 2027 (sampled every
10 minutes) found one each month. 14 November 2026 is close to today, and it has the most in its sky:

| Body | Altitude | Azimuth | Magnitude | Note |
|---|---|---|---|---|
| Sun | 13.0° | 79.8° | | |
| Earth | 28.6° | 307.1° | | 74% lit, 1.81° across, 404,077 km |
| Venus | 34° | 56° | −4.8 | |
| Mercury | 24° | 65° | 0.0 | |
| Mars | 44° | 341° | 0.7 | |
| Jupiter | 45° | 341° | −2.1 | |

Mars and Jupiter sit together about 35° from Earth.

## How it is computed

| Part | Method | Accuracy |
|---|---|---|
| Planets, and the Earth–Moon barycentre | Keplerian elements, E. M. Standish (JPL), *Keplerian Elements for Approximate Positions of the Major Planets*, Table 1 (1800–2050) | ≲ 1′ (inner planets) to a few ′ |
| The Moon around Earth | J. Meeus, *Astronomical Algorithms* (2nd ed.), ch. 47, the largest terms, precessed to J2000 | ~0.3° |
| The Moon's orientation (which way the site faces) | IAU WGCCRE 2009 model, Archinal et al., *Celest. Mech. Dyn. Astron.* 109 (2011) | far better than needed |
| Earth's rotation | Greenwich mean sidereal time (IAU 1982); precession and nutation ignored | ~0.4° |
| Planet brightness | The Astronomical Almanac's classic magnitude formulas (Explanatory Supplement, 1992); Saturn's ring tilt ignored | ~0.1–0.5 mag |

The ephemeris is checked against 2026 events in `tests/ephemeris.test.ts`:

| Event | Computed |
|---|---|
| Earth at perihelion, early January | 0.983 AU |
| Full Moon, 3 January, 10:03 UT | 175.7° from the Sun |
| New Moon, 18 January, 19:52 UT | 3.4° from the Sun |
| Venus at superior conjunction, 6 January | 0.7° from the Sun |
| Mars at conjunction, 9 January | 1.0° from the Sun |
| Jupiter at opposition, 10 January | 179.5° from the Sun |
| Saturn at opposition, 4 October | 177.2° from the Sun |
| The Moon's near side | stays toward Earth within the libration range (±8° in longitude, ±7° in latitude) |

## What moves

- **Earth turns in real time**, one rotation in 23.93 hours, from the face it showed at the epoch. At
  that moment the point of Earth facing the site was at 83° W, 24° S, so South America and the Pacific
  are in view. From the Moon's southern hemisphere, Earth's north points down.
- **The clouds are fixed to the globe** and turn with it. The day map has no clouds, so they are
  procedural.
- **The Sun runs on the game's clock** (since 2026-12-13, `world/sunClock.ts`, `world/daynight.ts`): a day of
  10 minutes and a night of 10, at the owner's request (the real lunar day is 29.5 Earth days). It moves on its real
  path for this latitude: round the moon's pole, rising due east, 48.7° up in the north at noon, setting due west
  (the epoch's Sun, 13° up in the morning, is where every visit starts, ~1 minute after sunrise). Earth stays where it
  is, as it does from the Moon, and turns lit side to dark through the cycle with the Sun's place. The terrain's
  shadows are horizons baked toward the Sun at seven hours (sunrise, every 30° of the Sun's path, sunset) and
  compared with the Sun's height in the ground's shader. Night: earthlight, the headlights, the camera opened up.
- **Planets and stars are held too.** They move against the lunar horizon by about 0.5° an hour.

## What is drawn

- **Sky:** black, with no air to scatter light.
- **Sun:** a disc of its true size (0.54°), with a little camera glare.
- **Earth:**
  - shown at its true size and phase;
  - bright, because its albedo is three times the Moon's;
  - blue limb on the sunlit side.
- **Planets:** points at their true positions, with brightness from their magnitudes and their own colours.
- **Stars:**
  - The 57 brightest are in `sky/stars.ts`, with J2000 position, magnitude and B−V colour. The values
    were entered from the standard catalogues (Yale Bright Star Catalogue / Hipparcos) and rounded.
    **They have not yet been checked line by line against the catalogue file.**
  - About 5,900 fainter stars are generated: magnitudes follow the star-count law N(<m) ∝ 10^0.45m, and
    they are denser toward the galactic plane.
- **Milky Way:** a faint band along the true galactic plane (galactic pole 192.86°, +27.13°), brightest
  toward the galactic centre, with dust lanes.

**Exposure.** Brightness between stars and planets follows their magnitudes. The overall exposure is a
choice, though: a camera exposed for the sunlit ground records no stars at all, as in the Apollo
photographs. This sky is exposed so that stars down to about magnitude 3 and the planets show.

**Earthshine on the ground.** Sunlight reflected by Earth (albedo 0.3) from a disc 1.81° across, times
its 74% phase, is about 1/18,000 of the sunlight. It is modelled, and it changes nothing visible on
sunlit ground.

## Open

- Replace the hand-entered bright stars with the Yale Bright Star Catalogue (~9,100 stars, public
  domain). That needs the catalogue file downloaded.
- Looking at the sky: the orbit camera can't look higher than about 22° above the horizon, so Earth
  (28.6° up) is seen from a distance. A "look up" view belongs to the Phase 9 interactions.

## The game's look (2026-11-03)

The sky and light are lit like a game rather than a photograph (`world/look.ts`, `world/Lighting.tsx`,
`sky/Sky.tsx`):
- **Key:** the low Sun, warm, with its long shadows.
- **Fill:** a cool hemisphere light from the sky and a warm bounce from the ground, so the shadow side is
  blue-grey, not black. The terrain's baked shadows get 22% cool bounce light (was 10%).
- **Sky dome:** a glow along the horizon, deep blue-black overhead where the stars show, a small warm
  halo around the Sun. The environment map the metals reflect has the same sky.
- **Haze:** exponential distance haze the colour of the horizon glow, so the far plain melts into it.
- **Exposure** 1.2 (was 1.05).
- **Massifs** (`world/Massifs.tsx`): a ring of mountains 9–14.5 km out, up to ~2.2 km high, beyond the
  drivable map, like the walls of Apollo 17's valley. The curvature hides flat ground past ~2.5 km, so
  without them the horizon was a bare line. Lit like the ground, with haze laid over them in the shader,
  thicker at the foot than on the peaks, so the ranges stand in layers. One mesh (~15k vertices).
- **Haze** density 0.00042 (was 0.00032).
- **Sky distance** 16 km (was 12 km), beyond the massifs. Sun and Earth keep their true angular sizes.

## Constellations (`sky/constellations.ts`)

Sixteen figures drawn as faint blue lines between their true stars (J2000 catalogue positions, rounded):
Orion, Canis Major, Crux, Centaurus, Scorpius, Sagittarius, Leo, Gemini, Taurus, Corvus, Triangulum
Australe, Aquila, Cygnus, Pegasus, Grus, Carina. From 42.9° S the southern ones climb high and some
northern ones never rise. Plus **the P**: a figure of our own, a letter P in gold stars, 30° west of
Earth's azimuth, so it's in the opening view. The lines draw first, in the opaque pass with the stars:
as transparent objects they drew last and showed through the massifs' far ridges.
