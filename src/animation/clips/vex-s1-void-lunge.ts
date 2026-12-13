import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { LEGS_CROUCH, LEGS_LUNGE, VEX_STANCE } from './stances.ts';

/**
 * Vex_S1_VoidLunge (36f): armored shoulder-first lunge into a power straight.
 * Hunched coil with the fist cocked at the hip (f6) -> explodes forward shoulder-first
 * (f10) -> hips turn over and the right straight lands with full Motor6D reach and
 * DEF_LowerArm_R stretch (f14, 32 deg X-Factor) -> heavy follow-through.
 */
const COIL = mix(VEX_STANCE, LEGS_CROUCH, {
  JNT_LowerTorso: [16, 16, 0],
  JNT_UpperTorso: [20, 28, 0],
  JNT_UpperArm_R: [40, 16, -30],
  JNT_LowerArm_R: [-110, 0, 0],
  JNT_UpperArm_L: [-70, -10, 10],
  JNT_LowerArm_L: [-70, 0, 0],
  JNT_UpperLeg_L: [-50, 10, 16],
  JNT_UpperLeg_R: [-4, -14, -16],
});

const SHOULDER_DRIVE = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [22, -10, 0],
  JNT_UpperTorso: [24, -22, 0],
  JNT_Shoulder_L: { p: [0, 0, 0.06] },
  JNT_UpperArm_L: [-40, -10, 10],
  JNT_LowerArm_L: [-110, 0, 0],
  JNT_UpperArm_R: [40, 16, -30],
  JNT_LowerArm_R: [-110, 0, 0],
});

const STRAIGHT = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [12, -24, 0],
  JNT_UpperTorso: [14, -32, 0],
  JNT_Shoulder_R: { p: [0, 0, 0.08] },
  JNT_UpperArm_R: [-114, -4, -4],
  JNT_LowerArm_R: { r: [0, 0, 0], s: 1.24 },
  JNT_Hand_R: { p: [0, -0.2, 0], s: 1.1 },
  JNT_UpperArm_L: [36, -10, 26],
  JNT_LowerArm_L: [-104, 0, -12],
});

const FOLLOW = mix(STRAIGHT, {
  JNT_UpperTorso: [12, -28, 0],
  JNT_LowerArm_R: [-8, 0, 0],
  JNT_Hand_R: { p: [0, -0.1, 0] },
});

const RECOVER = mix(VEX_STANCE, {
  JNT_LowerTorso: [12, -18, 0],
  JNT_UpperTorso: [14, -16, 0],
});

export const VEX_S1_VOID_LUNGE_CLIP = poseClip({
  id: 'Vex_S1_VoidLunge',
  category: 'special',
  totalFrames: 36,
  keys: [
    { f: 0, pose: VEX_STANCE, ease: EASE.antic },
    { f: 6, pose: COIL, ease: EASE.snap },
    { f: 10, pose: SHOULDER_DRIVE, ease: EASE.snap },
    { f: 14, pose: STRAIGHT, ease: EASE.recoil },
    { f: 20, pose: FOLLOW, ease: EASE.recoil },
    { f: 28, pose: RECOVER, ease: EASE.settle },
    { f: 35, pose: VEX_STANCE },
  ],
  events: [
    { frame: 9, type: 'root_impulse', id: 'void_lunge', payload: { forwardSpeed: 14 } },
    { frame: 9, type: 'vfx', id: 'void_trail' },
    { frame: 12, type: 'sfx', id: 'swing_heavy' },
    ...hit('vex_void_lunge', 14, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.68,
      damage: 11,
      guardDamage: 20,
      hitstopMs: 90,
      knockback: 8,
    }),
    { frame: 26, type: 'cancel_window', id: 'special_end' },
  ],
});
