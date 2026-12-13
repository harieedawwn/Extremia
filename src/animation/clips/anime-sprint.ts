import type { CombatAnimationClip } from '../motor6d-combat-schema.ts';

/**
 * Starter Clip 2: AnimeSprint (28f loop)
 * Aggressive forward-leaning anime battlegrounds sprint with crisp reciprocal arm/leg pump,
 * slight airborne stride lift, and forward gaze lock.
 */
export const ANIME_SPRINT_CLIP: CombatAnimationClip = {
  id: 'AnimeSprint',
  category: 'locomotion',
  fps: 60,
  totalFrames: 28,
  loop: true,
  tracks: {
    JNT_Root: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, -0.02, 0], easing: 'linear' },
      { frame: 7, rotDeg: [0, 0, 0], posOffset: [0, 0.045, 0], easing: 'linear' },
      { frame: 14, rotDeg: [0, 0, 0], posOffset: [0, -0.02, 0], easing: 'linear' },
      { frame: 21, rotDeg: [0, 0, 0], posOffset: [0, 0.045, 0], easing: 'linear' },
      { frame: 27, rotDeg: [0, 0, 0], posOffset: [0, -0.02, 0], easing: 'linear' },
    ],
    JNT_LowerTorso: [
      { frame: 0, rotDeg: [10, 12, 0], easing: 'linear' },
      { frame: 14, rotDeg: [10, -12, 0], easing: 'linear' },
      { frame: 27, rotDeg: [10, 12, 0], easing: 'linear' },
    ],
    JNT_UpperTorso: [
      { frame: 0, rotDeg: [16, -18, 0], easing: 'linear' },
      { frame: 14, rotDeg: [16, 18, 0], easing: 'linear' },
      { frame: 27, rotDeg: [16, -18, 0], easing: 'linear' },
    ],
    JNT_Neck: [
      { frame: 0, rotDeg: [-12, 4, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-12, -4, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-12, 4, 0], easing: 'linear' },
    ],
    JNT_Head: [
      { frame: 0, rotDeg: [-12, 2, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-12, -2, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-12, 2, 0], easing: 'linear' },
    ],
    // Reciprocal anime sprint arm drive
    JNT_UpperArm_L: [
      { frame: 0, rotDeg: [46, 0, 14], easing: 'linear' },
      { frame: 14, rotDeg: [-54, -8, 12], easing: 'linear' },
      { frame: 27, rotDeg: [46, 0, 14], easing: 'linear' },
    ],
    JNT_LowerArm_L: [
      { frame: 0, rotDeg: [-58, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-92, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-58, 0, 0], easing: 'linear' },
    ],
    JNT_UpperArm_R: [
      { frame: 0, rotDeg: [-54, 8, -12], easing: 'linear' },
      { frame: 14, rotDeg: [46, 0, -14], easing: 'linear' },
      { frame: 27, rotDeg: [-54, 8, -12], easing: 'linear' },
    ],
    JNT_LowerArm_R: [
      { frame: 0, rotDeg: [-92, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-58, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-92, 0, 0], easing: 'linear' },
    ],
    // High-knee athletic sprint stride (keeps soles >= -0.02m)
    JNT_UpperLeg_L: [
      { frame: 0, rotDeg: [-56, 0, 2], easing: 'linear' },
      { frame: 7, rotDeg: [-18, 0, 2], easing: 'linear' },
      { frame: 14, rotDeg: [38, 0, 2], easing: 'linear' },
      { frame: 21, rotDeg: [-8, 0, 2], easing: 'linear' },
      { frame: 27, rotDeg: [-56, 0, 2], easing: 'linear' },
    ],
    JNT_LowerLeg_L: [
      { frame: 0, rotDeg: [52, 0, 0], easing: 'linear' },
      { frame: 7, rotDeg: [32, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [42, 0, 0], easing: 'linear' },
      { frame: 21, rotDeg: [86, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [52, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_L: [
      { frame: 0, rotDeg: [8, 0, 0], easing: 'linear' },
      { frame: 7, rotDeg: [-14, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-24, 0, 0], easing: 'linear' },
      { frame: 21, rotDeg: [10, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [8, 0, 0], easing: 'linear' },
    ],
    JNT_UpperLeg_R: [
      { frame: 0, rotDeg: [38, 0, -2], easing: 'linear' },
      { frame: 7, rotDeg: [-8, 0, -2], easing: 'linear' },
      { frame: 14, rotDeg: [-56, 0, -2], easing: 'linear' },
      { frame: 21, rotDeg: [-18, 0, -2], easing: 'linear' },
      { frame: 27, rotDeg: [38, 0, -2], easing: 'linear' },
    ],
    JNT_LowerLeg_R: [
      { frame: 0, rotDeg: [42, 0, 0], easing: 'linear' },
      { frame: 7, rotDeg: [86, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [52, 0, 0], easing: 'linear' },
      { frame: 21, rotDeg: [32, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [42, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_R: [
      { frame: 0, rotDeg: [-24, 0, 0], easing: 'linear' },
      { frame: 7, rotDeg: [10, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [8, 0, 0], easing: 'linear' },
      { frame: 21, rotDeg: [-14, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-24, 0, 0], easing: 'linear' },
    ],
  },
  events: [
    { frame: 4, type: 'sfx', id: 'footstep_l' },
    { frame: 18, type: 'sfx', id: 'footstep_r' },
  ],
};
