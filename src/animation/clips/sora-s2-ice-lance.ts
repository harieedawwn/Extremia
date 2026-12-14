import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { LEGS_LUNGE, SORA_STANCE } from './stances.ts';

/**
 * Sora_S2_IceLance (32f): crystalline spear thrust.
 * Javelin draw: the lead palm sights the target while the right hand cocks by the ear and
 * the chest winds 30 deg past the hips (f6) -> full-body piercing thrust (f10, 32 deg
 * X-Factor, DEF_LowerArm_R stretch, long Motor6D reach) -> held extension -> fencer recovery.
 */
const DRAW = mix(SORA_STANCE, {
  JNT_LowerTorso: [2, -24, 0],
  JNT_UpperTorso: [-4, -50, 0],
  JNT_Shoulder_R: { p: [0, 0, -0.06] },
  JNT_LowerArm_R: [-96, 0, 0],
  JNT_LowerArm_L: [-6, 0, 0],
  JNT_Hand_L: [0, 0, -10],
  JNT_UpperLeg_L: [-20, 10, 4],
  JNT_LowerLeg_L: [20, 0, 0],
  JNT_UpperLeg_R: [6, -18, -4],
  JNT_LowerLeg_R: [40, 0, 0],
});

const THRUST = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [8, 18, 0],
  JNT_UpperTorso: [10, 54, 0],
  JNT_Shoulder_R: { p: [0, 0.01, 0.09] },
  JNT_LowerArm_R: { r: [0, 0, 0], s: 1.32 },
  JNT_Hand_R: { p: [0, -0.24, 0] },
  JNT_LowerArm_L: [-30, 0, 0],
});

const HOLD = mix(THRUST, {
  JNT_UpperTorso: [10, 58, 0],
  JNT_LowerArm_R: { r: [-4, 0, 0], s: 1.16 },
  JNT_Hand_R: { p: [0, -0.16, 0] },
});

const RECOVER = mix(SORA_STANCE, {
  JNT_LowerTorso: [4, -20, 0],
  JNT_UpperTorso: [6, -14, 0],
  JNT_UpperArm_R: [-40, 10, -20],
  JNT_LowerArm_R: [-60, 0, 0],
});

export const SORA_S2_ICE_LANCE_CLIP = poseClip({
  id: 'Sora_S2_IceLance',
  category: 'special',
  totalFrames: 32,
  keys: [
    { f: 0, pose: SORA_STANCE, ease: EASE.antic },
    { f: 6, pose: DRAW, ease: EASE.snap, aim: { R: [-0.7, 1.55, -0.45], L: [0.15, 1.4, 1.25] } },
    { f: 10, pose: THRUST, ease: EASE.recoil, aim: { R: [0.02, 1.3, 1.9], L: [0.75, 1.15, -0.45] } },
    { f: 15, pose: HOLD, ease: EASE.recoil, aim: { R: [0.12, 1.3, 1.8], L: [0.75, 1.15, -0.45] } },
    { f: 22, pose: RECOVER, ease: EASE.settle },
    { f: 31, pose: SORA_STANCE },
  ],
  events: [
    { frame: 6, type: 'vfx', id: 'ice_lance_form' },
    { frame: 8, type: 'root_impulse', id: 'lance_lunge', payload: { forwardSpeed: 10 } },
    { frame: 9, type: 'sfx', id: 'swing_heavy' },
    ...hit('sora_ice_lance', 10, 4, {
      bone: 'JNT_Hand_R',
      radius: 0.6,
      damage: 10,
      guardDamage: 18,
      hitstopMs: 85,
      knockback: 6,
      slow: true,
    }),
    { frame: 22, type: 'cancel_window', id: 'special_end' },
  ],
});
