import type { CombatAnimationClip } from '../motor6d-combat-schema.ts';

/**
 * Starter Clip 5: M1_2_Cross (20f)
 * Heavy twisting right cross with dramatic hip-shoulder X-factor (>= 34 deg),
 * explosive animeSnap drive at frame 6, DEF_LowerArm_R volume-preserving stretch (1.50),
 * detached Motor6D fist reach (>= 35% expansion), 3f active hitbox (f6..f9), and gaze lock.
 */
export const M1_2_CROSS_CLIP: CombatAnimationClip = {
  id: 'M1_2_Cross',
  category: 'm1',
  fps: 60,
  totalFrames: 20,
  loop: false,
  tracks: {
    JNT_Root: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, -0.035, 0], easing: 'easeInBack' },
      { frame: 3, rotDeg: [0, 0, 0], posOffset: [0, -0.065, -0.05], easing: 'animeSnap' },
      { frame: 6, rotDeg: [0, 0, 0], posOffset: [0, -0.055, 0.11], easing: 'linear' },
      { frame: 10, rotDeg: [0, 0, 0], posOffset: [0, -0.045, 0.08], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [0, 0, 0], posOffset: [0, -0.025, 0], easing: 'linear' },
    ],
    JNT_LowerTorso: [
      { frame: 0, rotDeg: [6, -12, 0], easing: 'easeInBack' },
      // Coil hips right before unloading
      { frame: 3, rotDeg: [8, -18, 0], easing: 'animeSnap' },
      // Uncoil hips left into punch
      { frame: 6, rotDeg: [10, 18, 0], easing: 'linear' },
      { frame: 10, rotDeg: [9, 14, 0], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [4, -14, 0], easing: 'linear' },
    ],
    JNT_UpperTorso: [
      { frame: 0, rotDeg: [8, -14, 0], easing: 'easeInBack' },
      // Deep windup coil: -30 deg local yaw (X-factor = 30 deg)
      { frame: 3, rotDeg: [10, -30, 5], easing: 'animeSnap' },
      // Impact frame 6: +36 deg local yaw (X-factor = 36 deg >= 25 deg!), total chest yaw +54 deg
      { frame: 6, rotDeg: [14, 36, 8], easing: 'linear' },
      { frame: 10, rotDeg: [12, 30, 6], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [6, -10, 0], easing: 'linear' },
    ],
    JNT_Neck: [
      { frame: 0, rotDeg: [-5, 12, 0], easing: 'easeInBack' },
      { frame: 3, rotDeg: [-6, 22, -2], easing: 'animeSnap' },
      // Counter-yaw neck + head so gaze remains locked squarely on +Z (within +/-5 deg)
      { frame: 6, rotDeg: [-10, -24, -4], easing: 'linear' },
      { frame: 10, rotDeg: [-8, -20, -3], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-4, 10, 0], easing: 'linear' },
    ],
    JNT_Head: [
      { frame: 0, rotDeg: [-5, 14, 0], easing: 'easeInBack' },
      { frame: 3, rotDeg: [-8, 24, -2], easing: 'animeSnap' },
      { frame: 6, rotDeg: [-10, -28, -4], easing: 'linear' },
      { frame: 10, rotDeg: [-8, -22, -3], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-4, 14, 0], easing: 'linear' },
    ],
    JNT_Shoulder_R: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, 0, 0], easing: 'easeInBack' },
      { frame: 3, rotDeg: [0, -18, 0], posOffset: [0, 0, -0.04], easing: 'animeSnap' },
      { frame: 6, rotDeg: [0, 22, 0], posOffset: [0, 0, 0.05], easing: 'linear' },
      { frame: 10, rotDeg: [0, 18, 0], posOffset: [0, 0, 0.03], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [0, 0, 0], posOffset: [0, 0, 0], easing: 'linear' },
    ],
    // Punching right arm: pulled far back on f3, explodes forward on f6 with full stretch + detached fist reach
    JNT_UpperArm_R: [
      { frame: 0, rotDeg: [-32, 12, -18], easing: 'easeInBack' },
      { frame: 3, rotDeg: [32, -20, -34], easing: 'animeSnap' },
      { frame: 6, rotDeg: [-90, 14, -8], easing: 'linear' },
      { frame: 10, rotDeg: [-84, 10, -10], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-34, 14, -18], easing: 'linear' },
    ],
    JNT_LowerArm_R: [
      { frame: 0, rotDeg: [-96, 0, 12], stretchY: 1.0, easing: 'easeInBack' },
      { frame: 3, rotDeg: [-116, 0, 14], stretchY: 0.9, easing: 'animeSnap' },
      { frame: 6, rotDeg: [-4, 0, 0], stretchY: 1.5, easing: 'linear' },
      { frame: 10, rotDeg: [-14, 0, 0], stretchY: 1.28, easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-98, 0, 12], stretchY: 1.0, easing: 'linear' },
    ],
    JNT_Hand_R: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, 0, 0], easing: 'easeInBack' },
      { frame: 3, rotDeg: [0, 0, 0], posOffset: [0, 0.02, 0], easing: 'animeSnap' },
      { frame: 6, rotDeg: [0, -24, 0], posOffset: [0, -0.21, 0], easing: 'linear' },
      { frame: 10, rotDeg: [0, -16, 0], posOffset: [0, -0.14, 0], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [0, 0, 0], posOffset: [0, 0, 0], easing: 'linear' },
    ],
    // Non-punching left arm counter-balances violently back across ribs
    JNT_UpperArm_L: [
      { frame: 0, rotDeg: [-48, -12, 16], easing: 'easeInBack' },
      { frame: 3, rotDeg: [-66, -16, 14], easing: 'animeSnap' },
      { frame: 6, rotDeg: [34, -12, 30], easing: 'linear' },
      { frame: 10, rotDeg: [22, -10, 24], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-44, -12, 16], easing: 'linear' },
    ],
    JNT_LowerArm_L: [
      { frame: 0, rotDeg: [-74, 0, -10], easing: 'easeInBack' },
      { frame: 3, rotDeg: [-64, 0, -10], easing: 'animeSnap' },
      { frame: 6, rotDeg: [-106, 0, -12], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-78, 0, -10], easing: 'linear' },
    ],
    // Deep planted power stance driving forward off back foot
    JNT_UpperLeg_L: [
      { frame: 0, rotDeg: [-22, 8, 6], easing: 'easeInBack' },
      { frame: 3, rotDeg: [-32, 10, 10], easing: 'animeSnap' },
      { frame: 6, rotDeg: [-42, 6, 10], easing: 'linear' },
      { frame: 10, rotDeg: [-36, 6, 8], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-20, 8, 6], easing: 'linear' },
    ],
    JNT_LowerLeg_L: [
      { frame: 0, rotDeg: [36, 0, 0], easing: 'easeInBack' },
      { frame: 3, rotDeg: [52, 0, 0], easing: 'animeSnap' },
      { frame: 6, rotDeg: [60, 0, 0], easing: 'linear' },
      { frame: 10, rotDeg: [52, 0, 0], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [34, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_L: [
      { frame: 0, rotDeg: [-14, 0, 0], easing: 'easeInBack' },
      { frame: 6, rotDeg: [-18, 0, 0], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-14, 0, 0], easing: 'linear' },
    ],
    JNT_UpperLeg_R: [
      { frame: 0, rotDeg: [12, -10, -8], easing: 'easeInBack' },
      { frame: 3, rotDeg: [20, -14, -12], easing: 'animeSnap' },
      { frame: 6, rotDeg: [32, 10, -10], easing: 'linear' },
      { frame: 10, rotDeg: [24, 4, -10], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [10, -10, -8], easing: 'linear' },
    ],
    JNT_LowerLeg_R: [
      { frame: 0, rotDeg: [22, 0, 0], easing: 'easeInBack' },
      { frame: 3, rotDeg: [34, 0, 0], easing: 'animeSnap' },
      { frame: 6, rotDeg: [26, 0, 0], easing: 'linear' },
      { frame: 10, rotDeg: [24, 0, 0], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [22, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_R: [
      { frame: 0, rotDeg: [-26, 0, 0], easing: 'easeInBack' },
      { frame: 6, rotDeg: [-40, 0, 0], easing: 'heavyRecoil' },
      { frame: 19, rotDeg: [-26, 0, 0], easing: 'linear' },
    ],
  },
  events: [
    { frame: 4, type: 'root_impulse', id: 'cross_lunge', payload: { forwardSpeed: 7.2 } },
    { frame: 5, type: 'sfx', id: 'swing_heavy' },
    {
      frame: 6,
      type: 'hitbox_on',
      id: 'm1_2_cross',
      payload: {
        bone: 'JNT_Hand_R',
        radius: 0.58,
        damage: 12,
        guardDamage: 16,
        hitstopMs: 85,
        knockback: 8.5,
        impactFrames: 2,
      },
    },
    { frame: 9, type: 'hitbox_off', id: 'm1_2_cross' },
    { frame: 11, type: 'cancel_window', id: 'm1_chain' },
  ],
};
