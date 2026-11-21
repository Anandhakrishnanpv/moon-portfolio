/**
 * The astronaut's skeleton, in the source model's own coordinates and pose (references/astronaut/
 * astronaut-source.glb: a spacewalker floating diagonally, helmet up at +x, boots down at −x, facing +z;
 * found from the parts' axes and checked over the model in dev/astro-rig.html). Every vertex is weighted
 * to its nearest bones (astroSkin.ts), the skeleton is posed standing, and the joints are animated.
 */
export type JointName =
  | 'pelvis'
  | 'chest'
  | 'neck'
  | 'head'
  | 'shoulderR'
  | 'elbowR'
  | 'wristR'
  | 'handR'
  | 'shoulderL'
  | 'elbowL'
  | 'wristL'
  | 'handL'
  | 'hipR'
  | 'kneeR'
  | 'ankleR'
  | 'toeR'
  | 'hipL'
  | 'kneeL'
  | 'ankleL'
  | 'toeL'

export const JOINTS: Record<JointName, [number, number, number]> = {
  pelvis: [0.0, 0.4, 0.03],
  chest: [0.17, 0.6, 0.02],
  neck: [0.25, 0.72, 0.03],
  head: [0.33, 0.83, 0.06],
  shoulderR: [0.15, 0.78, -0.03],
  elbowR: [0.0, 0.74, -0.06],
  wristR: [-0.24, 0.77, 0.03],
  handR: [-0.34, 0.73, 0.07],
  shoulderL: [0.33, 0.64, 0.04],
  elbowL: [0.345, 0.42, 0.04],
  wristL: [0.35, 0.27, 0.13],
  handL: [0.3, 0.15, 0.22],
  hipR: [-0.07, 0.44, 0.1],
  kneeR: [-0.22, 0.43, 0.18],
  ankleR: [-0.37, 0.27, 0.0],
  toeR: [-0.47, 0.19, 0.05],
  hipL: [0.03, 0.34, 0.02],
  kneeL: [-0.09, 0.24, 0.14],
  ankleL: [-0.31, 0.09, -0.15],
  toeL: [-0.42, 0.03, -0.07],
}

/** Bones: [from, to] (the 'to' joint is the bone's tip). */
export const BONES: [JointName, JointName][] = [
  ['pelvis', 'chest'],
  ['chest', 'neck'],
  ['neck', 'head'],
  ['chest', 'shoulderR'],
  ['shoulderR', 'elbowR'],
  ['elbowR', 'wristR'],
  ['wristR', 'handR'],
  ['chest', 'shoulderL'],
  ['shoulderL', 'elbowL'],
  ['elbowL', 'wristL'],
  ['wristL', 'handL'],
  ['pelvis', 'hipR'],
  ['hipR', 'kneeR'],
  ['kneeR', 'ankleR'],
  ['ankleR', 'toeR'],
  ['pelvis', 'hipL'],
  ['hipL', 'kneeL'],
  ['kneeL', 'ankleL'],
  ['ankleL', 'toeL'],
]
