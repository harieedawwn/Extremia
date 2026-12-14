import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { GUARD, LEGS_CROUCH, LEGS_TUCK } from './stances.ts';

/**
 * M1_4_Downslam (32f): aerial double-axe-handle slam.
 * Crouch load (f4) -> leap and hang at the apex, back arched, fists clasped overhead (f10)
 * -> whip-fast hammer down (f14, 32 deg X-Factor, both forearms stretched) -> planted crater
 * landing (f16) -> heavy rise back to guard.
 */
const LOAD = mix(GUARD, LEGS_CROUCH, {
  JNT_LowerTorso: [16, -10, 0],
  JNT_UpperTorso: [20, -16, 0],
  JNT_UpperArm_L: [10, -10, 20],
  JNT_LowerArm_L: [-60, 0, 0],
  JNT_UpperArm_R: [10, 10, -20],
  JNT_LowerArm_R: [-60, 0, 0],
});

const APEX = mix(LEGS_TUCK, {
  JNT_Root: [-8, 0, 0],
  JNT_LowerTorso: [-8, -14, 0],
  JNT_UpperTorso: [-16, 18, 0],
  JNT_UpperArm_L: [-170, 0, -14],
  JNT_LowerArm_L: [-30, 0, 0],
  JNT_UpperArm_R: [-170, 0, 14],
  JNT_LowerArm_R: [-30, 0, 0],
});

const STRIKE = {
  JNT_Root: [18, 0, 0],
  JNT_LowerTorso: [16, 12, 0],
  JNT_UpperTorso: [24, -20, 0],
  JNT_UpperArm_L: [-40, 0, -12],
  JNT_LowerArm_L: [-4, 0, 0],
  JNT_Hand_L: { p: [0, -0.15, 0] },
  JNT_UpperArm_R: [-40, 0, 12],
  JNT_LowerArm_R: { r: [-4, 0, 0], s: 1.2 },
  JNT_Hand_R: { p: [0, -0.16, 0] },
  JNT_UpperLeg_L: [-30, 6, 8],
  JNT_LowerLeg_L: [40, 0, 0],
  JNT_Foot_L: [20, 0, 0],
  JNT_UpperLeg_R: [6, -6, -8],
  JNT_LowerLeg_R: [40, 0, 0],
  JNT_Foot_R: [20, 0, 0],
} as const;

const CRATER = {
  JNT_LowerTorso: [22, 8, 0],
  JNT_UpperTorso: [30, -24, 0],
  JNT_UpperArm_L: [-24, 0, -10],
  JNT_LowerArm_L: [-6, 0, 0],
  JNT_Hand_L: { p: [0, -0.1, 0] },
  JNT_UpperArm_R: [-24, 0, 10],
  JNT_LowerArm_R: [-6, 0, 0],
  JNT_Hand_R: { p: [0, -0.1, 0] },
  JNT_UpperLeg_L: [-70, 8, 10],
  JNT_LowerLeg_L: [100, 0, 0],
  JNT_UpperLeg_R: [-24, -10, -12],
  JNT_LowerLeg_R: [96, 0, 0],
} as const;

const RISE = mix(GUARD, LEGS_CROUCH, {
  JNT_LowerTorso: [10, -8, 0],
  JNT_UpperTorso: [14, -12, 0],
  JNT_UpperArm_L: [-30, -10, 18],
  JNT_LowerArm_L: [-70, 0, -10],
  JNT_UpperArm_R: [-24, 12, -20],
  JNT_LowerArm_R: [-80, 0, 10],
});

export const M1_4_DOWNSLAM_CLIP = poseClip({
  id: 'M1_4_Downslam',
  category: 'm1',
  totalFrames: 32,
  keys: [
    { f: 0, pose: GUARD, ease: EASE.antic },
    { f: 4, pose: LOAD, ease: EASE.snap, aim: { L: [0.6, 0.85, -0.35], R: [-0.6, 0.85, -0.35] } },
    { f: 10, pose: APEX, ease: EASE.whip, plant: false, lift: 0.42, gaze: [-8, 0], aim: { L: [0.12, 2.9, -0.55], R: [-0.12, 2.9, -0.55] } },
    { f: 14, pose: STRIKE, ease: EASE.snap, plant: false, lift: 0.1, gaze: [12, 0], aim: { L: [0.04, 0.75, 1.3], R: [-0.04, 0.75, 1.3] } },
    { f: 16, pose: CRATER, ease: EASE.recoil, gaze: [10, 0], aim: { L: [0.06, 0.2, 1.15], R: [-0.06, 0.2, 1.15] } },
    { f: 24, pose: RISE, ease: EASE.settle },
    { f: 31, pose: GUARD },
  ],
  events: [
    { frame: 5, type: 'root_impulse', id: 'downslam_leap', payload: { forwardSpeed: 4 } },
    { frame: 11, type: 'sfx', id: 'swing_heavy' },
    ...hit('m1_4_downslam', 14, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.7,
      damage: 13,
      guardDamage: 18,
      hitstopMs: 100,
      knockback: 7,
      impactFrames: 2,
    }),
    { frame: 16, type: 'vfx', id: 'ground_crack' },
    { frame: 22, type: 'cancel_window', id: 'm1_end' },
  ],
});
