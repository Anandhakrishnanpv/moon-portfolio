import { create } from 'zustand'
import type * as THREE from 'three'

/**
 * The rocket (experience/rocket/Rocket.tsx): whether the visitor is flying it (key 2 switches between it and the
 * rover), and its live readings for the flight HUD (components/FlightHud.tsx), written each frame by the rocket.
 */
/** Whether the rocket can be flown. Off (2026-12-01, the owner's call): it stands by Certifications as scenery. */
export const ROCKET_FLIGHT = false

export const useFlight = create<{ on: boolean; set: (on: boolean) => void }>((set) => ({
  on: false,
  set: (on) => set({ on }),
}))

export const fly = {
  /** m/s, relative to the moon */
  speed: 0,
  /** m above the ground under it */
  alt: 0,
  /** m/s up (+) or down (−), along the local vertical */
  climb: 0,
  /** m to the mothership (0: not known yet) */
  dist: 0,
  /** 0…1, the main engine */
  throttle: 0,
  boost: false,
  landed: true,
  /** m from the rover to the rocket (for the "board" hint) */
  roverDist: 1e9,
  /** where the mothership really is, while flying (world m): the sky's picture of it made reachable (sky/Mothership.tsx) */
  anchor: null as THREE.Vector3 | null,
  /** the camera's pose as the rocket hands back to the rover: CameraShot glides on from it */
  glideFrom: null as null | { p: THREE.Vector3; q: THREE.Quaternion },
  /** m to the mothership's hangar mouth while flying (0: not known), and whether the rocket is docked in it */
  dock: 0,
  /** 0…1: how far the round globe has taken over from the ground below (camera/OrbitMoon.tsx), climbing */
  high: 0,
  docked: false,
  /** 0…1: the tank (the main engine burns it, boost four times as fast; refilled on the ground and when docked) */
  fuel: 1,
  /** the nearest landing pad's distance (m) and the last pad landing's score */
  pad: 0,
  score: 0,
  /** keys held by the on-screen flight controls (components/TouchControls.tsx), read with the keyboard's */
  touchKeys: new Set<string>(),
}

if (import.meta.env.DEV) (globalThis as unknown as { __fly: typeof fly }).__fly = fly
