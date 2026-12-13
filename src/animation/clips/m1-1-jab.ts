import type { CombatAnimationClip } from '../motor6d-combat-schema.ts';

/**
 * Starter Clip 4: M1_1_Jab (16f)
 * Fast 5f startup left jab with crisp hip-shoulder snap, DEF_LowerArm_L volume-preserving stretch,
 * detached Motor6D fist reach (>= 25% expansion), 3f active hitbox (f5..f8), and cancel_window (f9).
 */
export const M1_1_JAB_CLIP: CombatAnimationClip = {
  id: 'M1_1_Jab',
  category: 'm1',
  fps: 60,
  totalFrames: 16,
  loop: false,
  tracks: {
    JNT_Root: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, -0.03, 0], easing: 'easeInBack' },
      { frame: 2, rotDeg: [0, 0, 0], posOffset: [0, -0.026, -0.03], easing: 'animeSnap' },
      { frame: 5, rotDeg: [0, 0, 0], posOffset: [0, -0.04, 0.08], easing: 'linear' },
      { frame: 8, rotDeg: [0, 0, 0], posOffset: [0, -0.035, 0.06], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [0, 0, 0], posOffset: [0, -0.025, 0], easing: 'linear' },
    ],
    JNT_LowerTorso: [
      { frame: 0, rotDeg: [4, -10, 0], easing: 'easeInBack' },
      { frame: 2, rotDeg: [6, 12, 0], easing: 'animeSnap' },
      { frame: 5, rotDeg: [8, -14, 0], easing: 'linear' },
      { frame: 8, rotDeg: [8, -12, 0], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [4, -14, 0], easing: 'linear' },
    ],
    JNT_UpperTorso: [
      { frame: 0, rotDeg: [6, -6, 0], easing: 'easeInBack' },
      { frame: 2, rotDeg: [8, 18, 0], easing: 'animeSnap' },
      // Impact: -28 deg local yaw (X-factor = 28 deg >= 25 deg), driving left shoulder forward into +Z
      { frame: 5, rotDeg: [10, -28, -4], easing: 'linear' },
      { frame: 8, rotDeg: [9, -24, -3], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [6, -10, 0], easing: 'linear' },
    ],
    JNT_Neck: [
      { frame: 0, rotDeg: [-4, 8, 0], easing: 'easeInBack' },
      { frame: 2, rotDeg: [-6, -14, 0], easing: 'animeSnap' },
      { frame: 5, rotDeg: [-8, 18, 2], easing: 'linear' },
      { frame: 8, rotDeg: [-7, 16, 1], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-4, 10, 0], easing: 'linear' },
    ],
    JNT_Head: [
      { frame: 0, rotDeg: [-4, 8, 0], easing: 'easeInBack' },
      { frame: 2, rotDeg: [-6, -14, 0], easing: 'animeSnap' },
      { frame: 5, rotDeg: [-8, 22, 2], easing: 'linear' },
      { frame: 8, rotDeg: [-7, 18, 1], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-4, 14, 0], easing: 'linear' },
    ],
    JNT_Shoulder_L: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, 0, 0], easing: 'easeInBack' },
      { frame: 2, rotDeg: [0, 12, 0], posOffset: [0, 0, -0.03], easing: 'animeSnap' },
      { frame: 5, rotDeg: [0, -18, 0], posOffset: [0, 0, 0.04], easing: 'linear' },
      { frame: 8, rotDeg: [0, -14, 0], posOffset: [0, 0, 0.03], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [0, 0, 0], posOffset: [0, 0, 0], easing: 'linear' },
    ],
    // Punching left arm: snappy forward jab with DEF_LowerArm_L stretch + detached hand reach
    JNT_UpperArm_L: [
      { frame: 0, rotDeg: [-42, -10, 16], easing: 'easeInBack' },
      { frame: 2, rotDeg: [-24, 18, 26], easing: 'animeSnap' },
      { frame: 5, rotDeg: [-88, -12, 8], easing: 'linear' },
      { frame: 8, rotDeg: [-84, -10, 8], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-44, -12, 16], easing: 'linear' },
    ],
    JNT_LowerArm_L: [
      { frame: 0, rotDeg: [-80, 0, -10], stretchY: 1.0, easing: 'easeInBack' },
      { frame: 2, rotDeg: [-112, 0, -8], stretchY: 0.92, easing: 'animeSnap' },
      { frame: 5, rotDeg: [-4, 0, 0], stretchY: 1.42, easing: 'linear' },
      { frame: 8, rotDeg: [-10, 0, 0], stretchY: 1.28, easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-78, 0, -10], stretchY: 1.0, easing: 'linear' },
    ],
    JNT_Hand_L: [
      { frame: 0, rotDeg: [0, 0, 0], posOffset: [0, 0, 0], easing: 'easeInBack' },
      { frame: 2, rotDeg: [0, 0, 0], posOffset: [0, 0.02, 0], easing: 'animeSnap' },
      { frame: 5, rotDeg: [0, 18, 0], posOffset: [0, -0.18, 0], easing: 'linear' },
      { frame: 8, rotDeg: [0, 14, 0], posOffset: [0, -0.12, 0], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [0, 0, 0], posOffset: [0, 0, 0], easing: 'linear' },
    ],
    // Rear right arm pulls tight to guard hip/chin
    JNT_UpperArm_R: [
      { frame: 0, rotDeg: [-34, 14, -18], easing: 'easeInBack' },
      { frame: 2, rotDeg: [-46, 18, -16], easing: 'animeSnap' },
      { frame: 5, rotDeg: [18, 12, -26], easing: 'linear' },
      { frame: 8, rotDeg: [12, 12, -24], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-34, 14, -18], easing: 'linear' },
    ],
    JNT_LowerArm_R: [
      { frame: 0, rotDeg: [-98, 0, 12], easing: 'easeInBack' },
      { frame: 5, rotDeg: [-104, 0, 14], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-98, 0, 12], easing: 'linear' },
    ],
    // Grounded lunge legs
    JNT_UpperLeg_L: [
      { frame: 0, rotDeg: [-20, 8, 6], easing: 'easeInBack' },
      { frame: 5, rotDeg: [-34, 6, 8], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-20, 8, 6], easing: 'linear' },
    ],
    JNT_LowerLeg_L: [
      { frame: 0, rotDeg: [34, 0, 0], easing: 'easeInBack' },
      { frame: 5, rotDeg: [50, 0, 0], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [34, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_L: [
      { frame: 0, rotDeg: [-14, 0, 0], easing: 'easeInBack' },
      { frame: 5, rotDeg: [-16, 0, 0], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-14, 0, 0], easing: 'linear' },
    ],
    JNT_UpperLeg_R: [
      { frame: 0, rotDeg: [10, -10, -8], easing: 'easeInBack' },
      { frame: 5, rotDeg: [24, -12, -10], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [10, -10, -8], easing: 'linear' },
    ],
    JNT_LowerLeg_R: [
      { frame: 0, rotDeg: [22, 0, 0], easing: 'easeInBack' },
      { frame: 5, rotDeg: [24, 0, 0], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [22, 0, 0], easing: 'linear' },
    ],
    JNT_Foot_R: [
      { frame: 0, rotDeg: [-26, 0, 0], easing: 'easeInBack' },
      { frame: 5, rotDeg: [-36, 0, 0], easing: 'heavyRecoil' },
      { frame: 15, rotDeg: [-26, 0, 0], easing: 'linear' },
    ],
  },
  events: [
    { frame: 3, type: 'root_impulse', id: 'jab_step', payload: { forwardSpeed: 5.5 } },
    { frame: 4, type: 'sfx', id: 'swing_light' },
    {
      frame: 5,
      type: 'hitbox_on',
      id: 'm1_1_jab',
      payload: {
        bone: 'JNT_Hand_L',
        radius: 0.52,
        damage: 8,
        guardDamage: 10,
        hitstopMs: 55,
        knockback: 4.5,
      },
    },
    { frame: 8, type: 'hitbox_off', id: 'm1_1_jab' },
    { frame: 9, type: 'cancel_window', id: 'm1_chain' },
  ],
};
