import { EASE, mix, poseClip } from './clip-kit.ts';
import { LEGS_CROUCH, VEX_STANCE } from './stances.ts';

/**
 * Vex_Awakening_CrimsonDomain (82f): domain expansion.
 * Hunched gather, fists clenched by the ribs, head down (f10) -> rises upright into the
 * domain hand sign: right hand held vertical before the face, left fist low (f26 -> f40)
 * -> the domain bursts open on f46: arms thrown wide, chest up, chin raised -> heavy hold
 * -> sinks back into the brawler stance.
 */
const GATHER = mix(VEX_STANCE, LEGS_CROUCH, {
  JNT_LowerTorso: [18, 0, 0],
  JNT_UpperTorso: [28, 0, 0],
  JNT_UpperArm_L: [10, -10, 20],
  JNT_LowerArm_L: [-120, 0, 0],
  JNT_UpperArm_R: [10, 10, -20],
  JNT_LowerArm_R: [-120, 0, 0],
  JNT_UpperLeg_L: [-50, 10, 18],
  JNT_UpperLeg_R: [-10, -10, -18],
});

const HAND_SIGN = {
  JNT_LowerTorso: [2, 0, 0],
  JNT_UpperTorso: [0, -6, 0],
  JNT_UpperArm_R: [-60, 0, 22],
  JNT_LowerArm_R: [-112, 0, 0],
  JNT_Hand_R: [0, 0, 0],
  JNT_UpperArm_L: [6, 0, 14],
  JNT_LowerArm_L: [-20, 0, 0],
  JNT_UpperLeg_L: [-10, 0, 14],
  JNT_LowerLeg_L: [20, 0, 0],
  JNT_UpperLeg_R: [-10, 0, -14],
  JNT_LowerLeg_R: [20, 0, 0],
} as const;

const SIGN_HOLD = mix(HAND_SIGN, {
  JNT_UpperTorso: [-2, -6, 0],
  JNT_UpperArm_R: [-62, 0, 22],
});

const EXPAND = {
  JNT_LowerTorso: [-4, 0, 0],
  JNT_UpperTorso: { r: [-16, 0, 0], s: 1.06 },
  JNT_Shoulder_L: { p: [0, 0.02, -0.02] },
  JNT_Shoulder_R: { p: [0, 0.02, -0.02] },
  JNT_UpperArm_L: [-30, 0, 70],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_UpperArm_R: [-30, 0, -70],
  JNT_LowerArm_R: [-10, 0, 0],
  JNT_UpperLeg_L: [-24, 0, 22],
  JNT_LowerLeg_L: [40, 0, 0],
  JNT_UpperLeg_R: [-24, 0, -22],
  JNT_LowerLeg_R: [40, 0, 0],
} as const;

const EXPAND_HOLD = mix(EXPAND, {
  JNT_UpperTorso: [-12, 0, 0],
  JNT_UpperArm_L: [-34, 0, 64],
  JNT_UpperArm_R: [-34, 0, -64],
});

export const VEX_AWAKENING_CRIMSON_DOMAIN_CLIP = poseClip({
  id: 'Vex_Awakening_CrimsonDomain',
  category: 'ultimate',
  totalFrames: 82,
  keys: [
    { f: 0, pose: VEX_STANCE, ease: EASE.antic },
    { f: 10, pose: GATHER, ease: EASE.coil, gaze: [24, 0] },
    { f: 26, pose: HAND_SIGN, ease: EASE.linear, gaze: [0, 0] },
    { f: 40, pose: SIGN_HOLD, ease: EASE.snap, gaze: [-2, 0] },
    { f: 46, pose: EXPAND, ease: EASE.recoil, gaze: [-22, 0] },
    { f: 60, pose: EXPAND_HOLD, ease: EASE.coil, gaze: [-16, 0] },
    { f: 70, pose: VEX_STANCE, ease: EASE.settle },
    { f: 81, pose: VEX_STANCE },
  ],
  events: [
    { frame: 10, type: 'vfx', id: 'awakening_gather', payload: { element: 'void' } },
    { frame: 26, type: 'vfx', id: 'domain_sign' },
    { frame: 46, type: 'vfx', id: 'awakening_burst', payload: { element: 'void', impactFrames: 3 } },
    { frame: 46, type: 'sfx', id: 'awakening_roar' },
  ],
});
