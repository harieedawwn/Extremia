import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { LEGS_LUNGE, VEX_STANCE } from './stances.ts';

/**
 * Vex_S2_BlackFlash (56f): the signature strike.
 * Heavy coiled windup: the right fist sinks behind the ribs while the chest winds 36 deg past
 * the hips (f8 -> f20), then a 3-beat tremble hold sells the cursed-energy charge (f20 -> f26)
 * -> one-frame-fast release into the IMPACT FRAME (f28): full-body straight, 36 deg X-Factor,
 * maximum DEF_LowerArm_R / DEF_Hand_R stretch and Motor6D reach -> frozen follow-through.
 */
const LEGS_WIDE = {
  JNT_UpperLeg_L: [-40, 10, 16],
  JNT_LowerLeg_L: [66, 0, 0],
  JNT_UpperLeg_R: [10, -14, -16],
  JNT_LowerLeg_R: [60, 0, 0],
} as const;

const COIL = mix(VEX_STANCE, LEGS_WIDE, {
  JNT_LowerTorso: [10, 22, 0],
  JNT_UpperTorso: [6, 30, 0],
  JNT_Shoulder_R: { p: [0, -0.01, -0.06] },
  JNT_UpperArm_R: [52, 24, -36],
  JNT_LowerArm_R: [-124, 0, 0],
  JNT_UpperArm_L: [-76, -10, 8],
  JNT_LowerArm_L: [-30, 0, 0],
});

const MAX_COIL = mix(COIL, {
  JNT_LowerTorso: [12, 28, 0],
  JNT_UpperTorso: [4, 36, 0],
  JNT_UpperArm_R: [58, 26, -38],
  JNT_LowerLeg_L: [72, 0, 0],
  JNT_LowerLeg_R: [66, 0, 0],
});

const TREMBLE_A = mix(MAX_COIL, { JNT_UpperTorso: [5, 33, 2] });
const TREMBLE_B = mix(MAX_COIL, { JNT_UpperTorso: [3, 38, -2] });

const IMPACT = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [14, -26, 0],
  JNT_UpperTorso: { r: [16, -36, 0], s: 1.06 },
  JNT_Shoulder_R: { p: [0, 0, 0.09] },
  JNT_UpperArm_R: [-118, -4, -4],
  JNT_LowerArm_R: { r: [0, 0, 0], s: 1.35 },
  JNT_Hand_R: { p: [0, -0.24, 0], s: 1.15 },
  JNT_UpperArm_L: [40, -10, 30],
  JNT_LowerArm_L: [-110, 0, -12],
  JNT_UpperLeg_L: [-58, 8, 12],
  JNT_LowerLeg_L: [70, 0, 0],
  JNT_UpperLeg_R: [38, -8, -12],
});

const FROZEN = mix(IMPACT, {
  JNT_UpperTorso: [14, -32, 0],
  JNT_LowerArm_R: [-4, 0, 0],
  JNT_Hand_R: { p: [0, -0.14, 0] },
});

const RECOVER = mix(VEX_STANCE, {
  JNT_LowerTorso: [12, -20, 0],
  JNT_UpperTorso: [14, -18, 0],
  JNT_UpperArm_R: [-60, 10, -20],
  JNT_LowerArm_R: [-80, 0, 10],
});

export const VEX_S2_BLACK_FLASH_CLIP = poseClip({
  id: 'Vex_S2_BlackFlash',
  category: 'special',
  totalFrames: 56,
  keys: [
    { f: 0, pose: VEX_STANCE, ease: EASE.antic },
    { f: 8, pose: COIL, ease: EASE.coil },
    { f: 20, pose: MAX_COIL, ease: EASE.linear },
    { f: 22, pose: TREMBLE_A, ease: EASE.linear },
    { f: 24, pose: TREMBLE_B, ease: EASE.linear },
    { f: 26, pose: TREMBLE_A, ease: EASE.whip },
    { f: 28, pose: IMPACT, ease: EASE.recoil },
    { f: 34, pose: FROZEN, ease: EASE.recoil },
    { f: 44, pose: RECOVER, ease: EASE.settle },
    { f: 55, pose: VEX_STANCE },
  ],
  events: [
    { frame: 12, type: 'vfx', id: 'void_charge' },
    { frame: 26, type: 'root_impulse', id: 'black_flash_step', payload: { forwardSpeed: 12 } },
    { frame: 27, type: 'sfx', id: 'swing_heavy' },
    ...hit('vex_black_flash', 28, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.75,
      damage: 22,
      guardDamage: 40,
      hitstopMs: 140,
      knockback: 12,
      impactFrames: 3,
      blackFlash: true,
    }),
    { frame: 28, type: 'vfx', id: 'black_flash' },
    { frame: 28, type: 'sfx', id: 'black_flash' },
    { frame: 44, type: 'cancel_window', id: 'special_end' },
  ],
});
