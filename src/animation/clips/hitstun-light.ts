import { EASE, mix, poseClip } from './clip-kit.ts';
import { GUARD } from './stances.ts';

/**
 * Hitstun_Light (18f): face flinch.
 * Head and chest snap back with a small twist on frame 0, peak at f4, settle to guard.
 */
const FLINCH = mix(GUARD, {
  JNT_Root: { p: [0, 0, -0.03] },
  JNT_LowerTorso: [-2, 4, 0],
  JNT_UpperTorso: [-12, 14, 4],
  JNT_UpperArm_L: [-30, -8, 26],
  JNT_LowerArm_L: [-70, 0, -10],
  JNT_UpperArm_R: [-20, 10, -30],
  JNT_LowerArm_R: [-80, 0, 10],
});

const PEAK = mix(FLINCH, {
  JNT_Root: { p: [0, 0, -0.04] },
  JNT_UpperTorso: [-14, 16, 6],
});

const RETURN = mix(GUARD, {
  JNT_UpperTorso: [2, 2, 0],
});

export const HITSTUN_LIGHT_CLIP = poseClip({
  id: 'Hitstun_Light',
  category: 'hitstun',
  totalFrames: 18,
  keys: [
    { f: 0, pose: FLINCH, ease: EASE.recoil, gaze: [-16, 10] },
    { f: 4, pose: PEAK, ease: EASE.settle, gaze: [-18, 12] },
    { f: 11, pose: RETURN, ease: EASE.settle, gaze: [-4, 2] },
    { f: 17, pose: GUARD },
  ],
});
