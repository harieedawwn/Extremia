import type { CombatAnimationClip } from '../motor6d-combat-schema.ts';

/**
 * Starter Clip 1: Idle (60f loop)
 * Balanced anime martial-arts guard stance with subtle breathing cadence,
 * slight knee bend, raised mitten fists, and forward gaze lock.
 */
export const IDLE_CLIP: CombatAnimationClip = {
  id: 'Idle',
  category: 'locomotion',
  fps: 60,
  totalFrames: 60,
  loop: true,
  tracks: {
    JNT_Root: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, -0.025, 0], easing: 'linear' },
      { frame: 30, rotDeg: [0, 0, 0], posOffset: [0, -0.012, 0], easing: 'linear' },
      { frame: 59, rotDeg: [0, 0, 0], posOffset: [0, -0.025, 0], easing: 'linear' },
    ],
    JNT_LowerTorso: [
      { frame: 0, rotDeg: [4, -14, 0], easing: 'linear' },
      { frame: 30, rotDeg: [3, -12, 0], easing: 'linear' },
      { frame: 59, rotDeg: [4, -14, 0], easing: 'linear' },
    ],
    JNT_UpperTorso: [
      { frame: 0, rotDeg: [6, -10, 0], easing: 'linear' },
      { frame: 30, rotDeg: [3, -8, 0], easing: 'linear' },
      { frame: 59, rotDeg: [6, -10, 0], easing: 'linear' },
    ],
    JNT_Neck: [
      { frame: 0, rotDeg: [-4, 10, 0], easing: 'linear' },
      { frame: 30, rotDeg: [-2, 8, 0], easing: 'linear' },
      { frame: 59, rotDeg: [-4, 10, 0], easing: 'linear' },
    ],
    JNT_Head: [
      { frame: 0, rotDeg: [-4, 14, 0], easing: 'linear' },
      { frame: 30, rotDeg: [-3, 12, 0], easing: 'linear' },
      { frame: 59, rotDeg: [-4, 14, 0], easing: 'linear' },
    ],
    // Lead left guard arm raised forward
    JNT_UpperArm_L: [
      { frame: 0, rotDeg: [-44, -12, 16], easing: 'linear' },
      { frame: 30, rotDeg: [-48, -10, 18], easing: 'linear' },
      { frame: 59, rotDeg: [-44, -12, 16], easing: 'linear' },
    ],
    JNT_LowerArm_L: [
      { frame: 0, rotDeg: [-78, 0, -10], easing: 'linear' },
      { frame: 30, rotDeg: [-82, 0, -10], easing: 'linear' },
      { frame: 59, rotDeg: [-78, 0, -10], easing: 'linear' },
    ],
    // Rear right guard arm tucked by jaw/chest
    JNT_UpperArm_R: [
      { frame: 0, rotDeg: [-34, 14, -18], easing: 'linear' },
      { frame: 30, rotDeg: [-38, 12, -20], easing: 'linear' },
      { frame: 59, rotDeg: [-34, 14, -18], easing: 'linear' },
    ],
    JNT_LowerArm_R: [
      { frame: 0, rotDeg: [-98, 0, 12], easing: 'linear' },
      { frame: 30, rotDeg: [-102, 0, 12], easing: 'linear' },
      { frame: 59, rotDeg: [-98, 0, 12], easing: 'linear' },
    ],
    // Athletic staggered boxing stance
    JNT_UpperLeg_L: [
      { frame: 0, rotDeg: [-20, 8, 6], easing: 'linear' },
      { frame: 30, rotDeg: [-16, 8, 6], easing: 'linear' },
      { frame: 59, rotDeg: [-20, 8, 6], easing: 'linear' },
    ],
    JNT_LowerLeg_L: [
      { frame: 0, rotDeg: [34, 0, 0], easing: 'linear' },
      { frame: 30, rotDeg: [28, 0, 0], easing: 'linear' },
      { frame: 59, rotDeg: [34, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_L: [
      { frame: 0, rotDeg: [-14, 0, 0], easing: 'linear' },
      { frame: 30, rotDeg: [-12, 0, 0], easing: 'linear' },
      { frame: 59, rotDeg: [-14, 0, 0], easing: 'linear' },
    ],
    JNT_UpperLeg_R: [
      { frame: 0, rotDeg: [10, -10, -8], easing: 'linear' },
      { frame: 30, rotDeg: [8, -10, -8], easing: 'linear' },
      { frame: 59, rotDeg: [10, -10, -8], easing: 'linear' },
    ],
    JNT_LowerLeg_R: [
      { frame: 0, rotDeg: [22, 0, 0], easing: 'linear' },
      { frame: 30, rotDeg: [18, 0, 0], easing: 'linear' },
      { frame: 59, rotDeg: [22, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_R: [
      { frame: 0, rotDeg: [-26, 0, 0], easing: 'linear' },
      { frame: 30, rotDeg: [-22, 0, 0], easing: 'linear' },
      { frame: 59, rotDeg: [-26, 0, 0], easing: 'linear' },
    ],
  },
  events: [],
};
