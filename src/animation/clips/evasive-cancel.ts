import { EASE, mix, poseClip } from './clip-kit.ts';
import { GUARD, LEGS_CROUCH, LEGS_TUCK } from './stances.ts';

/**
 * Evasive_Cancel (24f): explosive burst-out.
 * Curled defensive ball on frame 0 -> limbs explode outward in a star burst (f3) as the body
 * blasts backward -> twisting aerial back-tuck (f10) -> low three-point landing (f15) -> guard.
 */
const CURL = mix(LEGS_TUCK, {
  JNT_LowerTorso: [14, 0, 0],
  JNT_UpperTorso: [20, 0, 0],
  JNT_UpperArm_L: [-70, 0, -20],
  JNT_LowerArm_L: [-120, 0, 0],
  JNT_UpperArm_R: [-70, 0, 20],
  JNT_LowerArm_R: [-120, 0, 0],
});

const BURST = {
  JNT_Root: [-16, 0, 0],
  JNT_LowerTorso: [-6, -10, 0],
  JNT_UpperTorso: [-14, 18, 0],
  JNT_UpperArm_L: [-30, 0, 100],
  JNT_LowerArm_L: [-6, 0, 0],
  JNT_UpperArm_R: [-30, 0, -100],
  JNT_LowerArm_R: [-6, 0, 0],
  JNT_UpperLeg_L: [-40, 0, 30],
  JNT_LowerLeg_L: [10, 0, 0],
  JNT_Foot_L: [30, 0, 0],
  JNT_UpperLeg_R: [24, 0, -30],
  JNT_LowerLeg_R: [14, 0, 0],
  JNT_Foot_R: [30, 0, 0],
} as const;

const TWIST = mix(LEGS_TUCK, {
  JNT_Root: [-24, 20, -28],
  JNT_UpperArm_L: [-40, 0, 30],
  JNT_LowerArm_L: [-90, 0, 0],
  JNT_UpperArm_R: [-40, 0, -30],
  JNT_LowerArm_R: [-90, 0, 0],
});

const THREE_POINT = mix(LEGS_CROUCH, {
  JNT_LowerTorso: [16, -10, 0],
  JNT_UpperTorso: [24, 0, 0],
  JNT_UpperLeg_L: [-56, 8, 10],
  JNT_LowerLeg_L: [96, 0, 0],
  JNT_UpperArm_R: [-20, 0, -20],
  JNT_LowerArm_R: [-4, 0, 0],
  JNT_UpperArm_L: [10, 0, 40],
  JNT_LowerArm_L: [-40, 0, 0],
});

export const EVASIVE_CANCEL_CLIP = poseClip({
  id: 'Evasive_Cancel',
  category: 'evasive',
  totalFrames: 24,
  keys: [
    { f: 0, pose: CURL, ease: EASE.whip, plant: false, lift: 0.1, gaze: [10, 0] },
    { f: 3, pose: BURST, ease: EASE.recoil, plant: false, lift: 0.35, gaze: [-6, 0] },
    { f: 10, pose: TWIST, ease: EASE.snap, plant: false, lift: 0.45 },
    { f: 15, pose: THREE_POINT, ease: EASE.settle, gaze: [4, 0] },
    { f: 23, pose: GUARD },
  ],
  events: [
    { frame: 0, type: 'vfx', id: 'evasive_burst' },
    { frame: 2, type: 'root_impulse', id: 'evasive_blast', payload: { forwardSpeed: -10 } },
    { frame: 2, type: 'sfx', id: 'dash_whoosh' },
    { frame: 16, type: 'cancel_window', id: 'evasive_recover' },
  ],
});
