import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { VEX_STANCE } from './stances.ts';

/**
 * Vex_S4_GravityPull (42f): cursed tether yank.
 * Open palm fires forward with a long Motor6D reach (f6, tether hitbox f8) -> the palm
 * clenches and the whole body loads (f14) -> violent yank: elbow drives back past the ribs
 * as the hips and chest rock back (f20), dragging the target into M1 range.
 */
const LEGS_BRACE = {
  JNT_UpperLeg_L: [-36, 10, 16],
  JNT_LowerLeg_L: [54, 0, 0],
  JNT_UpperLeg_R: [14, -14, -16],
  JNT_LowerLeg_R: [36, 0, 0],
} as const;

const PALM = mix(VEX_STANCE, LEGS_BRACE, {
  JNT_LowerTorso: [8, 14, 0],
  JNT_UpperTorso: [8, 46, 0],
  JNT_Shoulder_R: { p: [0, 0.01, 0.09] },
  JNT_LowerArm_R: { r: [0, 0, 0], s: 1.2 },
  JNT_Hand_R: { r: [-20, 0, 0], p: [0, -0.2, 0] },
  JNT_UpperArm_L: [-30, -16, 30],
  JNT_LowerArm_L: [-100, 0, -16],
});

const GRIP = mix(PALM, {
  JNT_UpperTorso: [10, 42, 0],
  JNT_LowerArm_R: [-6, 0, 0],
  JNT_Hand_R: { r: [24, 0, 0], p: [0, -0.16, 0] },
});

const YANK = mix(VEX_STANCE, {
  JNT_LowerTorso: [-6, -14, 0],
  JNT_UpperTorso: [-10, -40, 0],
  JNT_Shoulder_R: { p: [0, 0, -0.06] },
  JNT_UpperArm_R: [36, 20, -30],
  JNT_LowerArm_R: [-130, 0, 0],
  JNT_Hand_R: [24, 0, 0],
  JNT_UpperArm_L: [-60, -16, 24],
  JNT_LowerArm_L: [-90, 0, -16],
  JNT_UpperLeg_L: [-18, 10, 16],
  JNT_LowerLeg_L: [36, 0, 0],
  JNT_UpperLeg_R: [-4, -14, -16],
  JNT_LowerLeg_R: [66, 0, 0],
});

const SETTLE = mix(VEX_STANCE, {
  JNT_LowerTorso: [6, 4, 0],
  JNT_UpperTorso: [8, 4, 0],
});

export const VEX_S4_GRAVITY_PULL_CLIP = poseClip({
  id: 'Vex_S4_GravityPull',
  category: 'special',
  totalFrames: 42,
  keys: [
    { f: 0, pose: VEX_STANCE, ease: EASE.antic },
    { f: 6, pose: PALM, ease: EASE.recoil, aim: { R: [0.02, 1.3, 1.85], L: [0.5, 1.05, -0.3] } },
    { f: 14, pose: GRIP, ease: EASE.snap, aim: { R: [0.06, 1.3, 1.75], L: [0.5, 1.05, -0.3] } },
    { f: 20, pose: YANK, ease: EASE.recoil },
    { f: 28, pose: SETTLE, ease: EASE.settle },
    { f: 41, pose: VEX_STANCE },
  ],
  events: [
    { frame: 6, type: 'vfx', id: 'void_tether' },
    ...hit('vex_gravity_tether', 8, 3, {
      bone: 'JNT_Hand_R',
      radius: 1.6,
      damage: 4,
      guardDamage: 6,
      hitstopMs: 50,
      knockback: -9,
      pull: true,
    }),
    { frame: 18, type: 'vfx', id: 'void_pull' },
    { frame: 18, type: 'sfx', id: 'swing_heavy' },
    { frame: 30, type: 'cancel_window', id: 'special_end' },
  ],
});
