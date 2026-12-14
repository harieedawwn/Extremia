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
  JNT_LowerTorso: [10, -20, 0],
  JNT_UpperTorso: [6, -48, 0],
  JNT_Shoulder_R: { p: [0, -0.01, -0.07] },
  JNT_LowerArm_R: [-78, 0, 0],
  JNT_LowerArm_L: [-18, 0, 0],
});

const MAX_COIL = mix(COIL, {
  JNT_LowerTorso: [12, -24, 0],
  JNT_UpperTorso: [4, -60, 0],
  JNT_LowerLeg_L: [72, 0, 0],
  JNT_LowerLeg_R: [66, 0, 0],
});

const TREMBLE_A = mix(MAX_COIL, { JNT_UpperTorso: [5, -57, 2] });
const TREMBLE_B = mix(MAX_COIL, { JNT_UpperTorso: [3, -62, -2] });

const IMPACT = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [14, 22, 0],
  JNT_UpperTorso: { r: [16, 60, 0], s: 1.06 },
  JNT_Shoulder_R: { p: [0, 0.01, 0.1] },
  JNT_LowerArm_R: { r: [0, 0, 0], s: 1.42 },
  JNT_Hand_R: { p: [0, -0.26, 0], s: 1.15 },
  JNT_LowerArm_L: [-66, 0, -12],
  JNT_UpperLeg_L: [-58, 8, 12],
  JNT_LowerLeg_L: [70, 0, 0],
  JNT_UpperLeg_R: [38, -8, -12],
});

const FROZEN = mix(IMPACT, {
  JNT_UpperTorso: [14, 66, 0],
  JNT_LowerArm_R: { r: [-6, 0, 0], s: 1.2 },
  JNT_Hand_R: { p: [0, -0.16, 0] },
});

const RECOVER = mix(VEX_STANCE, {
  JNT_LowerTorso: [12, 0, 0],
  JNT_UpperTorso: [14, 16, 0],
  JNT_LowerArm_R: [-70, 0, 10],
});

export const VEX_S2_BLACK_FLASH_CLIP = poseClip({
  id: 'Vex_S2_BlackFlash',
  category: 'special',
  totalFrames: 56,
  keys: [
    { f: 0, pose: VEX_STANCE, ease: EASE.antic },
    { f: 8, pose: COIL, ease: EASE.coil, aim: { R: [-0.72, 1.15, -0.55], L: [0.1, 1.35, 1.2] } },
    { f: 20, pose: MAX_COIL, ease: EASE.linear, aim: { R: [-0.78, 1.2, -0.68], L: [0.08, 1.38, 1.25] } },
    { f: 22, pose: TREMBLE_A, ease: EASE.linear, aim: { R: [-0.78, 1.22, -0.66], L: [0.08, 1.38, 1.25] } },
    { f: 24, pose: TREMBLE_B, ease: EASE.linear, aim: { R: [-0.8, 1.18, -0.7], L: [0.08, 1.38, 1.25] } },
    { f: 26, pose: TREMBLE_A, ease: EASE.whip, aim: { R: [-0.78, 1.22, -0.66], L: [0.08, 1.38, 1.25] } },
    { f: 28, pose: IMPACT, ease: EASE.recoil, aim: { R: [0.02, 1.28, 1.85], L: [0.5, 0.98, -0.4] } },
    { f: 34, pose: FROZEN, ease: EASE.recoil, aim: { R: [0.4, 1.22, 1.55], L: [0.5, 0.98, -0.38] } },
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
