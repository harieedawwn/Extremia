import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { LEGS_LUNGE, SORA_STANCE } from './stances.ts';

/**
 * Sora_S1_FrostStep (26f): blink step backhand slash.
 * Knife-hand cocks across to the right shoulder (f3) -> frost blink: a long low glide with
 * arms streamed back (f5, held) -> reappears mid-slash, the left knife-hand whipping outward
 * while the chest out-turns the hips (f8, 32 deg X-Factor) -> graceful follow-through.
 */
const COCK = mix(SORA_STANCE, {
  JNT_LowerTorso: [10, -40, 0],
  JNT_UpperTorso: [12, -22, 0],
  JNT_UpperArm_L: [-70, 0, -50],
  JNT_LowerArm_L: [-110, 0, 0],
  JNT_Hand_L: [0, 0, -20],
  JNT_UpperLeg_L: [-24, 10, 4],
  JNT_LowerLeg_L: [40, 0, 0],
});

const GLIDE = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [20, -20, 0],
  JNT_UpperTorso: [24, -6, 0],
  JNT_UpperArm_L: [40, 0, 20],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_UpperArm_R: [40, 0, -20],
  JNT_LowerArm_R: [-10, 0, 0],
  JNT_UpperLeg_L: [-60, 6, 6],
  JNT_LowerLeg_L: [80, 0, 0],
});

const SLASH = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [6, 6, 0],
  JNT_UpperTorso: [4, 32, 0],
  JNT_UpperArm_L: [-90, 0, 60],
  JNT_LowerArm_L: { r: [-4, 0, 0], s: 1.15 },
  JNT_Hand_L: { r: [0, 0, 10], p: [0, -0.16, 0] },
  JNT_UpperArm_R: [30, 10, -30],
  JNT_LowerArm_R: [-50, 0, 0],
});

const FOLLOW = mix(SLASH, {
  JNT_UpperTorso: [4, 38, 0],
  JNT_UpperArm_L: [-84, 0, 84],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_Hand_L: [0, 0, 16],
});

const RECOVER = mix(SORA_STANCE, {
  JNT_LowerTorso: [4, -12, 0],
  JNT_UpperTorso: [4, 8, 0],
  JNT_UpperArm_L: [-70, -4, 30],
  JNT_LowerArm_L: [-30, 0, 0],
});

export const SORA_S1_FROST_STEP_CLIP = poseClip({
  id: 'Sora_S1_FrostStep',
  category: 'special',
  totalFrames: 26,
  keys: [
    { f: 0, pose: SORA_STANCE, ease: EASE.antic },
    { f: 3, pose: COCK, ease: EASE.whip },
    { f: 5, pose: GLIDE, ease: EASE.hold },
    { f: 8, pose: SLASH, ease: EASE.recoil },
    { f: 12, pose: FOLLOW, ease: EASE.settle },
    { f: 18, pose: RECOVER, ease: EASE.settle },
    { f: 25, pose: SORA_STANCE },
  ],
  events: [
    { frame: 4, type: 'root_impulse', id: 'frost_step', payload: { forwardSpeed: 20 } },
    { frame: 4, type: 'vfx', id: 'frost_blink' },
    { frame: 4, type: 'sfx', id: 'dash_whoosh' },
    ...hit('sora_frost_step', 8, 3, {
      bone: 'JNT_Hand_L',
      radius: 0.62,
      damage: 8,
      guardDamage: 12,
      hitstopMs: 70,
      knockback: 5,
      slow: true,
    }),
    { frame: 16, type: 'cancel_window', id: 'special_end' },
  ],
});
