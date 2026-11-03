# Exploration and interaction (Phase 9)

## Stations

Seven stations stand across the plain, one per portfolio section (`content/stations.ts`): About, Skills,
Projects, Experience, Education, Certifications and Contact.

**Placement.**
- About is 24 m from the landing point, in the opening view. The others are 175–611 m out, to be found.
- Each stands on the flattest, least rocky ground near a spread of nominal spots: relief under 0.5 m
  within 4 m, checked in `tests/interaction.test.ts`.
- Rocks are cleared within 9 m. The clearing is applied in the rock scatter itself, so the drawn rocks and
  the physics rocks agree.

**What each one is** (`experience/stations/Stations.tsx`): a small surface instrument package in the
manner of the Apollo surface experiments:
- a gold-foil base and a white electronics box;
- a solar panel turned square to the real Sun;
- a mast with a small dish aimed at Earth, and a beacon that flashes every 2 s;
- solid colliders, so the rover can't drive through it.

**Finding them.**
- **Beam:** a beam of light rises from each station. It stays at least ~2 px wide on screen, so it can be
  seen across the plain, and fades as the rover arrives.
- **Ring:** the terrain shader draws a ring on the ground at the interaction radius (7 m). It follows
  every bump, brightens as the rover nears, and pulses once the rover is in reach.
- **Compass** (top of the screen): every station's direction and distance, with its name once it has
  been discovered (within 40 m). Discoveries are remembered on the device. Marks off the strip sit at its
  edge, and marks in the same direction stack instead of overlapping.

## Interacting (`systems/interaction/`)

The interaction system is data-driven. Anything interactable is an entry with a place, a radius and a
label (`INTERACTABLES`), and adding entries needs no new code.

| Input | Action |
|---|---|
| Drive within 7 m of a station | The prompt shows "E Open About" (or that station's name) |
| E | Opens the station's panel. The rover is held still while it's open. |
| Esc, or Close | Closes the panel |

**The panel** (`components/StationUI.tsx`):
- It is a slide-over on the right, so the world stays in view.
- Focus moves to its Close button when it opens, Tab stays inside the panel, and focus returns to where
  it was when it closes.
- It respects reduced motion.
- The section content comes from `content/sections.ts`, which is empty until Phase 10. Until then each
  panel says so.

## Checks

- `tests/interaction.test.ts`: reach and radius, discovery (once), opening only in reach, closing, the
  rover lock, station sites level and clear of rocks, compass bearings.
- `scripts/qa/station.js`: in the app, the beams from afar, a station up close with its ring and the
  prompt, E to open (focus on Close), Esc to close.
