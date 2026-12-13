/**
 * The owner's story of the moon, as the hologram at the Heart tells it (experience/cave/HoloMachine.tsx), in the
 * first person, one line per caption. A first draft, written for the owner to change: edit the lines here and
 * the voice and captions follow. `pause` is the silence after a line, in seconds.
 */
export interface StoryLine {
  text: string
  pause?: number
}

export const MOON_STORY: readonly StoryLine[] = [
  { text: 'You found the Heart. Not many drive this far down.', pause: 1.2 },
  { text: 'When I was a child, I thought the moon followed me home.', pause: 0.6 },
  { text: 'Every road, every night, it kept pace with the car window, patient and silent.', pause: 1 },
  { text: 'I wanted to know what it was hiding. So I started building things to find out.', pause: 0.8 },
  { text: 'Lines of code became roads. Roads became this world.', pause: 1 },
  { text: 'Every station up there is a part of me: what I learned, what I made, where I worked.', pause: 0.8 },
  { text: 'But this place, the dark, the maze, the long way down, is how it feels to build something real.', pause: 1 },
  { text: 'You get lost. You hit dead ends. You turn around and try another way.', pause: 0.8 },
  { text: 'And if you keep going, you reach the light at the centre.', pause: 1.2 },
  { text: 'Thank you for coming all this way. The moon is yours now. Drive it well.', pause: 0 },
]
