import { EASE, mix, poseClip } from './clip-kit.ts';
import { KAI_STANCE, LEGS_CROUCH } from './stances.ts';

/**
 * Kai_Awakening_SolarOverdrive (70f): power-up roar.
 * Hunched gather with forearms crossed and knees deep (f8) -> trembling compression
 * (f22 -> f26) -> explosive release on f30: arms thrown down and wide, chest and chin up,
 * wide planted stance (DEF_UpperTorso swell) -> vibrating hold -> drops into a hotter,
 * lower version of the Kai stance.
 */
const GATHER = mix(KAI_STANCE, LEGS_CROUCH, {
  JNT_LowerTorso: [16, -6, 0],
  JNT_UpperTorso: [26, -4, 0],
  JNT_Shoulder_L: { p: [0, -0.01, 0.03] },
  JNT_Shoulder_R: { p: [0, -0.01, 0.03] },
  JNT_UpperArm_L: [-64, 0, -26],
  JNT_LowerArm_L: [-118, 0, 0],
  JNT_UpperArm_R: [-66, 0, 26],
  JNT_LowerArm_R: [-120, 0, 0],
});

const TREMBLE_A = mix(GATHER, {
  JNT_UpperTorso: [28, -2, 2],
  JNT_UpperArm_L: [-62, 0, -28],
});

const TREMBLE_B = mix(GATHER, {
  JNT_UpperTorso: [25, -6, -2],
  JNT_UpperArm_R: [-64, 0, 28],
});

const RELEASE = {
  JNT_LowerTorso: [-6, -4, 0],
  JNT_UpperTorso: { r: [-16, 4, 0], s: 1.06 },
  JNT_Shoulder_L: { p: [0, 0.02, -0.02] },
  JNT_Shoulder_R: { p: [0, 0.02, -0.02] },
  JNT_UpperArm_L: [-20, 0, 60],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_Hand_L: [0, 0, 10],
  JNT_UpperArm_R: [-20, 0, -60],
  JNT_LowerArm_R: [-10, 0, 0],
  JNT_Hand_R: [0, 0, -10],
  JNT_UpperLeg_L: [-14, 0, 22],
  JNT_LowerLeg_L: [28, 0, 0],
  JNT_UpperLeg_R: [-14, 0, -22],
  JNT_LowerLeg_R: [28, 0, 0],
} as const;

const RELEASE_HOLD = mix(RELEASE, {
  JNT_UpperTorso: [-12, 2, 0],
  JNT_UpperArm_L: [-24, 0, 56],
  JNT_UpperArm_R: [-24, 0, -56],
});

const HOT_STANCE = mix(KAI_STANCE, {
  JNT_LowerTorso: [12, -22, 0],
  JNT_UpperTorso: [14, -4, 0],
  JNT_UpperArm_L: [-50, -10, 20],
  JNT_LowerArm_L: [-96, 0, -14],
  JNT_UpperArm_R: [-36, 12, -22],
  JNT_LowerArm_R: [-108, 0, 16],
  JNT_UpperLeg_L: [-34, 12, 10],
  JNT_LowerLeg_L: [58, 0, 0],
  JNT_UpperLeg_R: [8, -14, -12],
  JNT_LowerLeg_R: [46, 0, 0],
});

export const KAI_AWAKENING_SOLAR_OVERDRIVE_CLIP = poseClip({
  id: 'Kai_Awakening_SolarOverdrive',
  category: 'ultimate',
  totalFrames: 70,
  keys: [
    { f: 0, pose: KAI_STANCE, ease: EASE.antic },
    { f: 8, pose: GATHER, ease: EASE.coil, gaze: [16, 0] },
    { f: 22, pose: TREMBLE_A, ease: EASE.linear, gaze: [18, 0] },
    { f: 24, pose: TREMBLE_B, ease: EASE.linear, gaze: [18, 0] },
    { f: 26, pose: TREMBLE_A, ease: EASE.snap, gaze: [18, 0] },
    { f: 30, pose: RELEASE, ease: EASE.recoil, gaze: [-22, 0] },
    { f: 44, pose: RELEASE_HOLD, ease: EASE.coil, gaze: [-16, 0] },
    { f: 56, pose: HOT_STANCE, ease: EASE.settle },
    { f: 69, pose: KAI_STANCE },
  ],
  events: [
    { frame: 8, type: 'vfx', id: 'awakening_gather', payload: { element: 'fire' } },
    { frame: 30, type: 'vfx', id: 'awakening_burst', payload: { element: 'fire', impactFrames: 2 } },
    { frame: 30, type: 'sfx', id: 'awakening_roar' },
  ],
});
