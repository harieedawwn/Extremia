import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { GUARD, LEGS_CROUCH } from './stances.ts';

/**
 * M1_4_Uppercut (30f): rising launcher.
 * Deep coiled dip with the right fist dropped behind the hip (f5) -> legs fire and the fist
 * rips vertically through the target (f9, 36 deg X-Factor, DEF_LowerArm_R stretch, small hop)
 * -> airborne hang with eyes following the launch -> soft crouch landing -> guard.
 */
const DIP = mix(GUARD, LEGS_CROUCH, {
  JNT_Root: [6, 0, 0],
  JNT_LowerTorso: [14, -22, 0],
  JNT_UpperTorso: [18, -30, 0],
  JNT_Shoulder_R: { p: [0, -0.02, -0.03] },
  JNT_UpperArm_R: [30, 10, -24],
  JNT_LowerArm_R: [-70, 0, 10],
  JNT_LowerArm_L: [-40, 0, -8],
});

const STRIKE = mix(GUARD, {
  JNT_Root: [-6, 0, 0],
  JNT_LowerTorso: [-4, 10, 0],
  JNT_UpperTorso: [-12, 36, 0],
  JNT_Shoulder_R: { p: [0, 0.03, 0.02] },
  JNT_UpperArm_R: [-158, 0, 8],
  JNT_LowerArm_R: { r: [-6, 0, 0], s: 1.3 },
  JNT_Hand_R: { p: [0, -0.2, 0] },
  JNT_LowerArm_L: [-64, 0, -10],
  JNT_UpperLeg_L: [-8, 4, 4],
  JNT_LowerLeg_L: [10, 0, 0],
  JNT_Foot_L: [30, 0, 0],
  JNT_UpperLeg_R: [12, -4, -6],
  JNT_LowerLeg_R: [26, 0, 0],
  JNT_Foot_R: [36, 0, 0],
});

const APEX = mix(STRIKE, {
  JNT_UpperTorso: [-10, 30, 0],
  JNT_UpperArm_R: [-166, 0, 6],
  JNT_LowerArm_R: { r: [-12, 0, 0], s: 1.12 },
  JNT_Hand_R: { p: [0, -0.1, 0] },
});

const LAND = mix(GUARD, {
  JNT_LowerTorso: [10, -6, 0],
  JNT_UpperTorso: [12, -8, 0],
  JNT_UpperArm_R: [-70, 14, -18],
  JNT_LowerArm_R: [-90, 0, 12],
  JNT_UpperLeg_L: [-36, 8, 8],
  JNT_LowerLeg_L: [60, 0, 0],
  JNT_UpperLeg_R: [0, -10, -10],
  JNT_LowerLeg_R: [50, 0, 0],
});

export const M1_4_UPPERCUT_CLIP = poseClip({
  id: 'M1_4_Uppercut',
  category: 'm1',
  totalFrames: 30,
  keys: [
    { f: 0, pose: GUARD, ease: EASE.antic },
    { f: 5, pose: DIP, ease: EASE.snap, aim: { R: [-0.55, 0.78, -0.3], L: [0.32, 1.28, 0.75] } },
    { f: 9, pose: STRIKE, ease: EASE.recoil, plant: false, lift: 0.12, gaze: [-22, 0], aim: { R: [-0.02, 2.05, 0.95], L: [0.5, 1.0, -0.3] } },
    { f: 13, pose: APEX, ease: EASE.settle, plant: false, lift: 0.2, gaze: [-26, 0], aim: { R: [0.18, 2.6, 0.45], L: [0.55, 1.1, -0.25] } },
    { f: 20, pose: LAND, ease: EASE.settle },
    { f: 29, pose: GUARD },
  ],
  events: [
    { frame: 6, type: 'root_impulse', id: 'uppercut_step', payload: { forwardSpeed: 5 } },
    { frame: 7, type: 'sfx', id: 'swing_heavy' },
    ...hit('m1_4_uppercut', 9, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.6,
      damage: 11,
      guardDamage: 14,
      hitstopMs: 90,
      knockback: 3,
      launch: true,
    }),
    { frame: 17, type: 'cancel_window', id: 'air_downslam' },
  ],
});
