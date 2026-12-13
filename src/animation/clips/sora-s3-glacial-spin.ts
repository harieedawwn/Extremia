import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { SORA_STANCE } from './stances.ts';

/**
 * Sora_S3_GlacialSpin (42f): three-beat spinning frost slashes.
 * Wrap-up coil (f5) -> hips whip left while the chest lags, left knife-hand sweeping wide
 * (f9, hit 1) -> counter-whip right with the right hand (f19, hit 2) -> rising V-slash hop
 * with both arms overhead (f25, hit 3, launcher) -> soft landing.
 */
const LEGS_PIVOT = {
  JNT_UpperLeg_L: [-18, 10, 6],
  JNT_LowerLeg_L: [30, 0, 0],
  JNT_UpperLeg_R: [10, -14, -6],
  JNT_LowerLeg_R: [28, 0, 0],
} as const;

const COIL = mix(SORA_STANCE, LEGS_PIVOT, {
  JNT_Root: [0, -30, 0],
  JNT_LowerTorso: [2, -10, 0],
  JNT_UpperTorso: [4, -26, 0],
  JNT_UpperArm_L: [-80, 0, -40],
  JNT_LowerArm_L: [-100, 0, 0],
  JNT_UpperArm_R: [-20, 10, -20],
  JNT_LowerArm_R: [-90, 0, 0],
});

const SWEEP_L = mix(LEGS_PIVOT, {
  JNT_Root: [0, 30, -8],
  JNT_LowerTorso: [2, 20, 0],
  JNT_UpperTorso: [0, -32, 0],
  JNT_UpperArm_L: [-90, 0, 70],
  JNT_LowerArm_L: { r: [-2, 0, 0], s: 1.14 },
  JNT_Hand_L: { p: [0, -0.15, 0] },
  JNT_UpperArm_R: [-60, 0, 20],
  JNT_LowerArm_R: [-110, 0, 0],
});

const TRANSIT = mix(LEGS_PIVOT, {
  JNT_Root: [0, 6, -2],
  JNT_LowerTorso: [2, 0, 0],
  JNT_UpperTorso: [2, 10, 0],
  JNT_UpperArm_L: [-70, 0, -20],
  JNT_LowerArm_L: [-90, 0, 0],
  JNT_UpperArm_R: [-80, 0, 40],
  JNT_LowerArm_R: [-100, 0, 0],
});

const SWEEP_R = mix(LEGS_PIVOT, {
  JNT_Root: [0, -30, 8],
  JNT_LowerTorso: [2, -20, 0],
  JNT_UpperTorso: [0, 32, 0],
  JNT_UpperArm_R: [-90, 0, -70],
  JNT_LowerArm_R: { r: [-2, 0, 0], s: 1.14 },
  JNT_Hand_R: { p: [0, -0.15, 0] },
  JNT_UpperArm_L: [-60, 0, -20],
  JNT_LowerArm_L: [-110, 0, 0],
});

const V_SLASH = {
  JNT_Root: [-6, 0, 0],
  JNT_LowerTorso: [-4, 0, 0],
  JNT_UpperTorso: [-10, 0, 0],
  JNT_UpperArm_L: [-150, 0, 30],
  JNT_LowerArm_L: { r: [-2, 0, 0], s: 1.12 },
  JNT_Hand_L: { p: [0, -0.15, 0] },
  JNT_UpperArm_R: [-150, 0, -30],
  JNT_LowerArm_R: { r: [-2, 0, 0], s: 1.12 },
  JNT_Hand_R: { p: [0, -0.15, 0] },
  JNT_UpperLeg_L: [-10, 4, 4],
  JNT_LowerLeg_L: [20, 0, 0],
  JNT_Foot_L: [36, 0, 0],
  JNT_UpperLeg_R: [8, -4, -4],
  JNT_LowerLeg_R: [30, 0, 0],
  JNT_Foot_R: [36, 0, 0],
} as const;

const LAND = mix(SORA_STANCE, {
  JNT_LowerTorso: [8, -16, 0],
  JNT_UpperTorso: [10, -6, 0],
  JNT_UpperLeg_L: [-30, 10, 6],
  JNT_LowerLeg_L: [50, 0, 0],
  JNT_UpperLeg_R: [4, -18, -4],
  JNT_LowerLeg_R: [44, 0, 0],
});

const SLASH_PAYLOAD = {
  radius: 0.66,
  damage: 6,
  guardDamage: 10,
  hitstopMs: 60,
  knockback: 3,
  slow: true,
} as const;

export const SORA_S3_GLACIAL_SPIN_CLIP = poseClip({
  id: 'Sora_S3_GlacialSpin',
  category: 'special',
  totalFrames: 42,
  keys: [
    { f: 0, pose: SORA_STANCE, ease: EASE.antic },
    { f: 5, pose: COIL, ease: EASE.snap },
    { f: 9, pose: SWEEP_L, ease: EASE.recoil },
    { f: 15, pose: TRANSIT, ease: EASE.snap },
    { f: 19, pose: SWEEP_R, ease: EASE.recoil },
    { f: 22, pose: SWEEP_R, ease: EASE.snap },
    { f: 25, pose: V_SLASH, ease: EASE.recoil, plant: false, lift: 0.14, gaze: [-14, 0] },
    { f: 31, pose: LAND, ease: EASE.settle },
    { f: 41, pose: SORA_STANCE },
  ],
  events: [
    { frame: 9, type: 'vfx', id: 'frost_ring' },
    ...hit('sora_spin_1', 9, 3, { ...SLASH_PAYLOAD, bone: 'JNT_Hand_L' }),
    { frame: 19, type: 'vfx', id: 'frost_ring' },
    ...hit('sora_spin_2', 19, 3, { ...SLASH_PAYLOAD, bone: 'JNT_Hand_R' }),
    { frame: 25, type: 'vfx', id: 'frost_ring' },
    ...hit('sora_spin_3', 25, 3, {
      ...SLASH_PAYLOAD,
      bone: 'JNT_Hand_L',
      radius: 0.8,
      damage: 8,
      hitstopMs: 85,
      launch: true,
    }),
    { frame: 32, type: 'cancel_window', id: 'special_end' },
  ],
});
