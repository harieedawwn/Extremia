import type { CombatAnimationClip } from '../motor6d-combat-schema.ts';

/**
 * Starter Clip 2: AnimeSprint (28f loop)
 * Clean upright JJS battlegrounds run/jog with subtle 5-degree forward torso pitch
 * (zero hunched-over running, zero lateral roll), crisp natural arm/leg swing, and level gaze.
 */
export const ANIME_SPRINT_CLIP: CombatAnimationClip = {
  id: 'AnimeSprint',
  category: 'locomotion',
  fps: 60,
  totalFrames: 28,
  loop: true,
  tracks: {
    JNT_Root: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, -0.015, 0], easing: 'linear' },
      { frame: 7, rotDeg: [0, 0, 0], posOffset: [0, 0.032, 0], easing: 'linear' },
      { frame: 14, rotDeg: [0, 0, 0], posOffset: [0, -0.015, 0], easing: 'linear' },
      { frame: 21, rotDeg: [0, 0, 0], posOffset: [0, 0.032, 0], easing: 'linear' },
      { frame: 27, rotDeg: [0, 0, 0], posOffset: [0, -0.015, 0], easing: 'linear' },
    ],
    JNT_LowerTorso: [
      { frame: 0, rotDeg: [2, 8, 0], easing: 'linear' },
      { frame: 14, rotDeg: [2, -8, 0], easing: 'linear' },
      { frame: 27, rotDeg: [2, 8, 0], easing: 'linear' },
    ],
    JNT_UpperTorso: [
      { frame: 0, rotDeg: [3, -10, 0], easing: 'linear' },
      { frame: 14, rotDeg: [3, 10, 0], easing: 'linear' },
      { frame: 27, rotDeg: [3, -10, 0], easing: 'linear' },
    ],
    JNT_Neck: [
      { frame: 0, rotDeg: [-2, 1, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-2, -1, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-2, 1, 0], easing: 'linear' },
    ],
    JNT_Head: [
      { frame: 0, rotDeg: [-3, 1, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-3, -1, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-3, 1, 0], easing: 'linear' },
    ],
    // Crisp, natural upright arm swing
    JNT_UpperArm_L: [
      { frame: 0, rotDeg: [34, 0, 12], easing: 'linear' },
      { frame: 14, rotDeg: [-38, -6, 10], easing: 'linear' },
      { frame: 27, rotDeg: [34, 0, 12], easing: 'linear' },
    ],
    JNT_LowerArm_L: [
      { frame: 0, rotDeg: [-52, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-82, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-52, 0, 0], easing: 'linear' },
    ],
    JNT_UpperArm_R: [
      { frame: 0, rotDeg: [-38, 6, -10], easing: 'linear' },
      { frame: 14, rotDeg: [34, 0, -12], easing: 'linear' },
      { frame: 27, rotDeg: [-38, 6, -10], easing: 'linear' },
    ],
    JNT_LowerArm_R: [
      { frame: 0, rotDeg: [-82, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-52, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-82, 0, 0], easing: 'linear' },
    ],
    // Grounded, clean athletic jog stride (keeps soles >= -0.02m)
    JNT_UpperLeg_L: [
      { frame: 0, rotDeg: [-44, 0, 2], easing: 'linear' },
      { frame: 7, rotDeg: [-14, 0, 2], easing: 'linear' },
      { frame: 14, rotDeg: [30, 0, 2], easing: 'linear' },
      { frame: 21, rotDeg: [-8, 0, 2], easing: 'linear' },
      { frame: 27, rotDeg: [-44, 0, 2], easing: 'linear' },
    ],
    JNT_LowerLeg_L: [
      { frame: 0, rotDeg: [46, 0, 0], easing: 'linear' },
      { frame: 7, rotDeg: [26, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [36, 0, 0], easing: 'linear' },
      { frame: 21, rotDeg: [76, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [46, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_L: [
      { frame: 0, rotDeg: [6, 0, 0], easing: 'linear' },
      { frame: 7, rotDeg: [-10, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [-18, 0, 0], easing: 'linear' },
      { frame: 21, rotDeg: [8, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [6, 0, 0], easing: 'linear' },
    ],
    JNT_UpperLeg_R: [
      { frame: 0, rotDeg: [30, 0, -2], easing: 'linear' },
      { frame: 7, rotDeg: [-8, 0, -2], easing: 'linear' },
      { frame: 14, rotDeg: [-44, 0, -2], easing: 'linear' },
      { frame: 21, rotDeg: [-14, 0, -2], easing: 'linear' },
      { frame: 27, rotDeg: [30, 0, -2], easing: 'linear' },
    ],
    JNT_LowerLeg_R: [
      { frame: 0, rotDeg: [36, 0, 0], easing: 'linear' },
      { frame: 7, rotDeg: [76, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [46, 0, 0], easing: 'linear' },
      { frame: 21, rotDeg: [26, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [36, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_R: [
      { frame: 0, rotDeg: [-18, 0, 0], easing: 'linear' },
      { frame: 7, rotDeg: [8, 0, 0], easing: 'linear' },
      { frame: 14, rotDeg: [6, 0, 0], easing: 'linear' },
      { frame: 21, rotDeg: [-10, 0, 0], easing: 'linear' },
      { frame: 27, rotDeg: [-18, 0, 0], easing: 'linear' },
    ],
  },
  events: [
    { frame: 4, type: 'sfx', id: 'footstep_l' },
    { frame: 18, type: 'sfx', id: 'footstep_r' },
  ],
};
