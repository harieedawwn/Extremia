import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { KAI_STANCE, LEGS_CROUCH, LEGS_TUCK } from './stances.ts';

/**
 * Kai_S3_RisingFlame (38f): rising flame knee + flip kick launcher (2 hits).
 * Deep coil (f6) -> knee and uppercut rip upward together (f10, hit 1) -> body tips back
 * into a flip kick that launches the target (f14, hit 2) -> tucked descent -> crouch landing.
 */
const COIL = mix(KAI_STANCE, LEGS_CROUCH, {
  JNT_LowerTorso: [18, -20, 0],
  JNT_UpperTorso: [24, -34, 0],
  JNT_UpperLeg_L: [-54, 10, 10],
  JNT_LowerLeg_L: [96, 0, 0],
  JNT_UpperArm_R: [30, 10, -24],
  JNT_LowerArm_R: [-80, 0, 10],
  JNT_UpperArm_L: [-60, -10, 20],
  JNT_LowerArm_L: [-100, 0, -12],
});

const KNEE_RISE = {
  JNT_LowerTorso: [-6, 14, 0],
  JNT_UpperTorso: [-12, 42, 0],
  JNT_UpperArm_R: [-160, 0, 8],
  JNT_LowerArm_R: { r: [-8, 0, 0], s: 1.15 },
  JNT_Hand_R: { p: [0, -0.16, 0] },
  JNT_UpperArm_L: [24, 0, 24],
  JNT_LowerArm_L: [-90, 0, -10],
  JNT_UpperLeg_R: [-100, -6, -8],
  JNT_LowerLeg_R: [120, 0, 0],
  JNT_Foot_R: [30, 0, 0],
  JNT_UpperLeg_L: [6, 6, 6],
  JNT_LowerLeg_L: [16, 0, 0],
  JNT_Foot_L: [36, 0, 0],
} as const;

const FLIP_KICK = {
  JNT_Root: [-38, 0, 0],
  JNT_LowerTorso: [-4, 6, 0],
  JNT_UpperTorso: [-8, 22, 0],
  JNT_UpperArm_L: [40, 0, 40],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_UpperArm_R: [40, 0, -40],
  JNT_LowerArm_R: [-10, 0, 0],
  JNT_UpperLeg_L: [-130, 6, 6],
  JNT_LowerLeg_L: { r: [6, 0, 0], s: 1.14 },
  JNT_Foot_L: [40, 0, 0],
  JNT_UpperLeg_R: [-40, -6, -8],
  JNT_LowerLeg_R: [100, 0, 0],
  JNT_Foot_R: [30, 0, 0],
} as const;

const DESCENT = mix(LEGS_TUCK, {
  JNT_Root: [-10, 0, 0],
  JNT_UpperArm_L: [-40, 0, 50],
  JNT_LowerArm_L: [-30, 0, 0],
  JNT_UpperArm_R: [-40, 0, -50],
  JNT_LowerArm_R: [-30, 0, 0],
});

const LAND = mix(KAI_STANCE, LEGS_CROUCH, {
  JNT_LowerTorso: [14, -10, 0],
  JNT_UpperTorso: [16, -6, 0],
});

export const KAI_S3_RISING_FLAME_CLIP = poseClip({
  id: 'Kai_S3_RisingFlame',
  category: 'special',
  totalFrames: 38,
  keys: [
    { f: 0, pose: KAI_STANCE, ease: EASE.antic },
    { f: 6, pose: COIL, ease: EASE.snap },
    { f: 10, pose: KNEE_RISE, ease: EASE.snap, plant: false, lift: 0.35, gaze: [-20, 0] },
    { f: 14, pose: FLIP_KICK, ease: EASE.coil, plant: false, lift: 0.6, gaze: [-22, 0] },
    { f: 22, pose: DESCENT, ease: EASE.snap, plant: false, lift: 0.3 },
    { f: 27, pose: LAND, ease: EASE.settle },
    { f: 37, pose: KAI_STANCE },
  ],
  events: [
    { frame: 8, type: 'root_impulse', id: 'rising_step', payload: { forwardSpeed: 5 } },
    { frame: 9, type: 'sfx', id: 'swing_heavy' },
    { frame: 10, type: 'vfx', id: 'flame_pillar' },
    ...hit('kai_rising_knee', 10, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.62,
      damage: 8,
      guardDamage: 12,
      hitstopMs: 70,
      knockback: 2,
      launch: true,
    }),
    ...hit('kai_rising_flip', 14, 3, {
      bone: 'JNT_Foot_L',
      radius: 0.66,
      damage: 9,
      guardDamage: 14,
      hitstopMs: 90,
      knockback: 4,
      launch: true,
    }),
    { frame: 28, type: 'cancel_window', id: 'special_end' },
  ],
});
