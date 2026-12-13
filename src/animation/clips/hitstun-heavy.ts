import { EASE, mix, poseClip } from './clip-kit.ts';
import { GUARD, LEGS_CROUCH } from './stances.ts';

/**
 * Hitstun_Heavy (30f): gut buckle.
 * The body folds around the impact on frame 0 (chest crunched forward, arms clutched,
 * knees buckling), sinks deeper at f5, then labours back up to guard.
 */
const FOLD = mix(LEGS_CROUCH, {
  JNT_Root: { p: [0, 0, -0.06] },
  JNT_LowerTorso: [12, 6, 0],
  JNT_UpperTorso: [30, 8, 0],
  JNT_Shoulder_L: { p: [0, -0.01, 0.03] },
  JNT_Shoulder_R: { p: [0, -0.01, 0.03] },
  JNT_UpperArm_L: [-36, 0, -14],
  JNT_LowerArm_L: [-120, 0, 0],
  JNT_UpperArm_R: [-34, 0, 14],
  JNT_LowerArm_R: [-120, 0, 0],
});

const DEEP = mix(FOLD, {
  JNT_Root: { p: [0, 0, -0.09] },
  JNT_UpperTorso: [36, 10, 0],
});

const LABOUR = mix(GUARD, {
  JNT_LowerTorso: [10, 0, 0],
  JNT_UpperTorso: [26, 6, 0],
  JNT_UpperArm_L: [-40, 0, 0],
  JNT_LowerArm_L: [-100, 0, 0],
  JNT_UpperLeg_L: [-30, 8, 8],
  JNT_LowerLeg_L: [50, 0, 0],
  JNT_UpperLeg_R: [4, -10, -10],
  JNT_LowerLeg_R: [42, 0, 0],
});

export const HITSTUN_HEAVY_CLIP = poseClip({
  id: 'Hitstun_Heavy',
  category: 'hitstun',
  totalFrames: 30,
  keys: [
    { f: 0, pose: FOLD, ease: EASE.recoil, gaze: [26, 6] },
    { f: 5, pose: DEEP, ease: EASE.coil, gaze: [30, 8] },
    { f: 16, pose: LABOUR, ease: EASE.settle, gaze: [18, 4] },
    { f: 29, pose: GUARD },
  ],
});
