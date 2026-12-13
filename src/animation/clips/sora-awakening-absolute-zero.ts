import { EASE, mix, poseClip } from './clip-kit.ts';
import { SORA_STANCE } from './stances.ts';

/**
 * Sora_Awakening_AbsoluteZero (72f): calm frost bloom.
 * Feet draw together and the forearms cross over the heart, head bowed (f10) -> slow rise
 * gathering cold (f26) -> arms bloom outward and up in one clean sweep, chin lifted (f32)
 * -> still, breathing hold -> descends into the fencer stance.
 */
const FEET_TOGETHER = {
  JNT_UpperLeg_L: [-6, 4, 2],
  JNT_LowerLeg_L: [12, 0, 0],
  JNT_UpperLeg_R: [4, -4, -2],
  JNT_LowerLeg_R: [12, 0, 0],
} as const;

const CROSS = mix(FEET_TOGETHER, {
  JNT_LowerTorso: [6, 0, 0],
  JNT_UpperTorso: [14, 0, 0],
  JNT_UpperArm_L: [-70, 0, -30],
  JNT_LowerArm_L: [-110, 0, 0],
  JNT_UpperArm_R: [-72, 0, 30],
  JNT_LowerArm_R: [-112, 0, 0],
});

const RISE = mix(CROSS, {
  JNT_UpperTorso: [4, 0, 0],
  JNT_UpperArm_L: [-76, 0, -30],
  JNT_UpperArm_R: [-78, 0, 30],
});

const BLOOM = mix(FEET_TOGETHER, {
  JNT_LowerTorso: [-2, 0, 0],
  JNT_UpperTorso: { r: [-10, 0, 0], s: 1.04 },
  JNT_UpperArm_L: [-110, 0, 80],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_Hand_L: [0, 0, 14],
  JNT_UpperArm_R: [-110, 0, -80],
  JNT_LowerArm_R: [-10, 0, 0],
  JNT_Hand_R: [0, 0, -14],
});

const BREATH = mix(BLOOM, {
  JNT_UpperTorso: [-8, 0, 0],
  JNT_UpperArm_L: [-104, 0, 78],
  JNT_UpperArm_R: [-104, 0, -78],
});

const DESCEND = mix(SORA_STANCE, {
  JNT_UpperArm_L: [-70, -6, 24],
  JNT_LowerArm_L: [-20, 0, 0],
  JNT_UpperArm_R: [0, 18, -40],
  JNT_LowerArm_R: [-50, 0, 0],
});

export const SORA_AWAKENING_ABSOLUTE_ZERO_CLIP = poseClip({
  id: 'Sora_Awakening_AbsoluteZero',
  category: 'ultimate',
  totalFrames: 72,
  keys: [
    { f: 0, pose: SORA_STANCE, ease: EASE.antic },
    { f: 10, pose: CROSS, ease: EASE.coil, gaze: [26, 0] },
    { f: 26, pose: RISE, ease: EASE.snap, gaze: [10, 0] },
    { f: 32, pose: BLOOM, ease: EASE.recoil, gaze: [-16, 0] },
    { f: 46, pose: BREATH, ease: EASE.coil, gaze: [-12, 0] },
    { f: 58, pose: DESCEND, ease: EASE.settle },
    { f: 71, pose: SORA_STANCE },
  ],
  events: [
    { frame: 10, type: 'vfx', id: 'awakening_gather', payload: { element: 'frost' } },
    { frame: 32, type: 'vfx', id: 'awakening_burst', payload: { element: 'frost', impactFrames: 2 } },
    { frame: 32, type: 'sfx', id: 'awakening_roar' },
  ],
});
