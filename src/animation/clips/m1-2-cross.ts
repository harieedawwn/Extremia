import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { GUARD, LEGS_CROUCH } from './stances.ts';

/**
 * M1_2_Cross (20f): sweeping committed rear-hand cross.
 * Big open wind-up (f3): hips and chest coil right, the rear fist draws wide behind the
 * shoulder line and the lead arm reaches out as a counterweight -> hips fire, then the chest
 * (32 deg X-Factor) and the right arm unrolls to full span on the centerline (f6, near-straight
 * elbow, DEF_LowerArm_R stretch, detached fist reach) while the lead arm pulls back to the hip
 * -> the fist sweeps on past center (f10) -> relaxed recovery to guard.
 */
const WINDUP = mix(GUARD, LEGS_CROUCH, {
  JNT_Root: { p: [0, -0.05, -0.05] },
  JNT_LowerTorso: [8, -22, 0],
  JNT_UpperTorso: [6, -34, 0],
  JNT_Shoulder_R: { p: [0, 0, -0.05] },
  JNT_LowerArm_R: [-82, 0, 10],
  JNT_LowerArm_L: [-24, 0, -6],
});

const IMPACT = mix(GUARD, {
  JNT_Root: { p: [0, -0.06, 0.12] },
  JNT_LowerTorso: [10, 16, 0],
  JNT_UpperTorso: [12, 48, 0],
  JNT_Shoulder_R: { p: [0, 0.01, 0.08] },
  JNT_LowerArm_R: { r: [-2, 0, 0], s: 1.45 },
  JNT_Hand_R: { p: [0, -0.22, 0] },
  JNT_LowerArm_L: [-78, 0, -12],
  JNT_UpperLeg_L: [-42, 6, 8],
  JNT_LowerLeg_L: [58, 0, 0],
  JNT_UpperLeg_R: [30, -10, -8],
  JNT_LowerLeg_R: [18, 0, 0],
});

const SWEEP = mix(IMPACT, {
  JNT_LowerTorso: [10, 20, 0],
  JNT_UpperTorso: [12, 58, 0],
  JNT_LowerArm_R: { r: [-10, 0, 0], s: 1.2 },
  JNT_Hand_R: { p: [0, -0.12, 0] },
});

const RECOVER = mix(GUARD, {
  JNT_LowerTorso: [6, 2, 0],
  JNT_UpperTorso: [8, 14, 0],
  JNT_LowerArm_R: [-64, 0, 12],
});

export const M1_2_CROSS_CLIP = poseClip({
  id: 'M1_2_Cross',
  category: 'm1',
  totalFrames: 20,
  keys: [
    { f: 0, pose: GUARD, ease: EASE.antic },
    { f: 3, pose: WINDUP, ease: EASE.snap, aim: { R: [-0.62, 1.2, -0.32], L: [0.22, 1.32, 0.95] } },
    { f: 6, pose: IMPACT, ease: EASE.recoil, aim: { R: [0.02, 1.32, 1.65], L: [0.44, 1.02, -0.3] } },
    { f: 10, pose: SWEEP, ease: EASE.settle, aim: { R: [0.45, 1.22, 1.35], L: [0.44, 1.02, -0.28] } },
    { f: 15, pose: RECOVER, ease: EASE.settle },
    { f: 19, pose: GUARD },
  ],
  events: [
    { frame: 4, type: 'root_impulse', id: 'cross_lunge', payload: { forwardSpeed: 7.2 } },
    { frame: 5, type: 'sfx', id: 'swing_heavy' },
    ...hit('m1_2_cross', 6, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.58,
      damage: 12,
      guardDamage: 16,
      hitstopMs: 85,
      knockback: 8.5,
      impactFrames: 2,
    }),
    { frame: 11, type: 'cancel_window', id: 'm1_chain' },
  ],
});
