import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { GUARD } from './stances.ts';

/**
 * M1_1_Jab (16f): long, loose lead-hand snap.
 * Open-chest load (f2): the lead shoulder rolls back, the lead fist draws wide and the rear arm
 * floats out for balance -> full arm-span extension on the centerline (f5, near-straight elbow,
 * shoulder driven forward, DEF_LowerArm_L stretch + detached Motor6D fist reach) -> the fist
 * swings on past the centerline (f8) -> relaxed settle back to guard.
 */
const LOAD = mix(GUARD, {
  JNT_Root: { p: [0, -0.04, -0.03] },
  JNT_LowerTorso: [6, -2, 0],
  JNT_UpperTorso: [4, 16, 0],
  JNT_Shoulder_L: { p: [0, 0, -0.04] },
  JNT_LowerArm_L: [-72, 0, -8],
  JNT_LowerArm_R: [-58, 0, 10],
});

const IMPACT = mix(GUARD, {
  JNT_Root: { p: [0, -0.05, 0.1] },
  JNT_LowerTorso: [8, -8, 0],
  JNT_UpperTorso: [10, -40, -4],
  JNT_Shoulder_L: { p: [0, 0.01, 0.07] },
  JNT_LowerArm_L: { r: [-3, 0, 0], s: 1.4 },
  JNT_Hand_L: { p: [0, -0.2, 0] },
  JNT_LowerArm_R: [-70, 0, 12],
  JNT_UpperLeg_L: [-36, 6, 8],
  JNT_LowerLeg_L: [52, 0, 0],
  JNT_UpperLeg_R: [26, -12, -10],
  JNT_LowerLeg_R: [22, 0, 0],
});

const SWING_THROUGH = mix(IMPACT, {
  JNT_UpperTorso: [10, -48, -4],
  JNT_LowerArm_L: { r: [-10, 0, 0], s: 1.2 },
  JNT_Hand_L: { p: [0, -0.12, 0] },
});

const SETTLE = mix(GUARD, {
  JNT_LowerTorso: [6, -12, 0],
  JNT_UpperTorso: [8, -18, 0],
  JNT_LowerArm_L: [-58, 0, -10],
});

export const M1_1_JAB_CLIP = poseClip({
  id: 'M1_1_Jab',
  category: 'm1',
  totalFrames: 16,
  keys: [
    { f: 0, pose: GUARD, ease: EASE.antic },
    { f: 2, pose: LOAD, ease: EASE.snap, aim: { L: [0.5, 1.12, -0.02], R: [-0.55, 1.18, 0.25] } },
    { f: 5, pose: IMPACT, ease: EASE.recoil, aim: { L: [-0.02, 1.32, 1.6], R: [-0.42, 1.0, -0.3] } },
    { f: 8, pose: SWING_THROUGH, ease: EASE.settle, aim: { L: [-0.42, 1.24, 1.35], R: [-0.4, 1.02, -0.28] } },
    { f: 12, pose: SETTLE, ease: EASE.settle },
    { f: 15, pose: GUARD },
  ],
  events: [
    { frame: 3, type: 'root_impulse', id: 'jab_step', payload: { forwardSpeed: 5.5 } },
    { frame: 4, type: 'sfx', id: 'swing_light' },
    ...hit('m1_1_jab', 5, 3, {
      bone: 'JNT_Hand_L',
      radius: 0.52,
      damage: 8,
      guardDamage: 10,
      hitstopMs: 55,
      knockback: 4.5,
    }),
    { frame: 9, type: 'cancel_window', id: 'm1_chain' },
  ],
});
