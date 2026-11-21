import { create } from 'zustand'

/** Photo mode's state (components/PhotoMode.tsx): on, and counters for a photo asked for and saved. */
export const usePhoto = create<{ on: boolean; shoot: number; saved: number }>(() => ({ on: false, shoot: 0, saved: 0 }))
