import type { CombatAnimationClip } from '../motor6d-combat-schema.ts';

/**
 * Starter Clip 3: FlashStep_Dash (18f)
 * Explosive low-profile anime flash-step dash with aerodynamic crouch,
 * trailing leg stretch on DEF_LowerLeg_R, root_impulse on frame 1, and cancel_window at frame 11.
 */
export const FLASH_STEP_DASH_CLIP: CombatAnimationClip = {
  id: 'FlashStep_Dash',
  category: 'evasive',
  fps: 60,
  totalFrames: 18,
  loop: false,
  tracks: {
    JNT_Root: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, -0.08, -0.04], easing: 'animeSnap' },
      { frame: 3, rotDeg: [6, 0, 0], posOffset: [0, -0.04, 0.08], easing: 'linear' },
      { frame: 10, rotDeg: [4, 0, 0], posOffset: [0, -0.05, 0.04], easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [0, 0, 0], posOffset: [0, -0.025, 0], easing: 'linear' },
    ],
    JNT_LowerTorso: [
      { frame: 0, rotDeg: [14, -12, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [18, -16, 0], easing: 'linear' },
      { frame: 11, rotDeg: [12, -12, 0], easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [4, -12, 0], easing: 'linear' },
    ],
    JNT_UpperTorso: [
      { frame: 0, rotDeg: [18, -10, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [24, -14, 0], easing: 'linear' },
      { frame: 11, rotDeg: [14, -10, 0], easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [6, -10, 0], easing: 'linear' },
    ],
    JNT_Neck: [
      { frame: 0, rotDeg: [-14, 10, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [-18, 14, 0], easing: 'linear' },
      { frame: 17, rotDeg: [-4, 10, 0], easing: 'linear' },
    ],
    JNT_Head: [
      { frame: 0, rotDeg: [-14, 12, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [-18, 16, 0], easing: 'linear' },
      { frame: 17, rotDeg: [-4, 12, 0], easing: 'linear' },
    ],
    // Both arms swept sleekly behind torso during high-speed burst
    JNT_UpperArm_L: [
      { frame: 0, rotDeg: [28, 0, 20], easing: 'animeSnap' },
      { frame: 3, rotDeg: [56, -10, 24], easing: 'linear' },
      { frame: 11, rotDeg: [22, -6, 18], easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [-42, -12, 16], easing: 'linear' },
    ],
    JNT_LowerArm_L: [
      { frame: 0, rotDeg: [-45, 0, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [-22, 0, 0], stretchY: 1.18, easing: 'linear' },
      { frame: 11, rotDeg: [-52, 0, 0], stretchY: 1.0, easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [-78, 0, -10], stretchY: 1.0, easing: 'linear' },
    ],
    JNT_UpperArm_R: [
      { frame: 0, rotDeg: [32, 0, -20], easing: 'animeSnap' },
      { frame: 3, rotDeg: [62, 10, -24], easing: 'linear' },
      { frame: 11, rotDeg: [18, 8, -18], easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [-34, 14, -18], easing: 'linear' },
    ],
    JNT_LowerArm_R: [
      { frame: 0, rotDeg: [-42, 0, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [-18, 0, 0], stretchY: 1.18, easing: 'linear' },
      { frame: 11, rotDeg: [-60, 0, 0], stretchY: 1.0, easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [-98, 0, 12], stretchY: 1.0, easing: 'linear' },
    ],
    // Lead knee driven forward, trail leg extended back with subtle speed stretch
    JNT_UpperLeg_L: [
      { frame: 0, rotDeg: [-44, 6, 6], easing: 'animeSnap' },
      { frame: 3, rotDeg: [-62, 4, 4], easing: 'linear' },
      { frame: 11, rotDeg: [-36, 6, 6], easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [-20, 8, 6], easing: 'linear' },
    ],
    JNT_LowerLeg_L: [
      { frame: 0, rotDeg: [70, 0, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [88, 0, 0], easing: 'linear' },
      { frame: 11, rotDeg: [54, 0, 0], easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [34, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_L: [
      { frame: 0, rotDeg: [-20, 0, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [14, 0, 0], easing: 'linear' },
      { frame: 17, rotDeg: [-14, 0, 0], easing: 'linear' },
    ],
    JNT_UpperLeg_R: [
      { frame: 0, rotDeg: [24, -6, -6], easing: 'animeSnap' },
      { frame: 3, rotDeg: [48, -6, -6], stretchY: 1.14, easing: 'linear' },
      { frame: 11, rotDeg: [22, -8, -8], stretchY: 1.0, easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [10, -10, -8], stretchY: 1.0, easing: 'linear' },
    ],
    JNT_LowerLeg_R: [
      { frame: 0, rotDeg: [32, 0, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [24, 0, 0], stretchY: 1.22, easing: 'linear' },
      { frame: 11, rotDeg: [30, 0, 0], stretchY: 1.0, easing: 'heavyRecoil' },
      { frame: 17, rotDeg: [22, 0, 0], stretchY: 1.0, easing: 'linear' },
    ],
    JNT_Foot_R: [
      { frame: 0, rotDeg: [-24, 0, 0], easing: 'animeSnap' },
      { frame: 3, rotDeg: [18, 0, 0], easing: 'linear' },
      { frame: 17, rotDeg: [-26, 0, 0], easing: 'linear' },
    ],
  },
  events: [
    { frame: 1, type: 'root_impulse', id: 'dash_burst', payload: { forwardSpeed: 17.5 } },
    { frame: 1, type: 'vfx', id: 'dash_burst' },
    { frame: 1, type: 'sfx', id: 'dash_whoosh' },
    { frame: 11, type: 'cancel_window', id: 'dash_cancel' },
  ],
};
