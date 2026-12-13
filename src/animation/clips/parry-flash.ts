import { EASE, mix, poseClip } from './clip-kit.ts';
import { BLOCK_POSE } from './block-idle.ts';
import { GUARD } from './stances.ts';

/**
 * Parry_Flash (18f): crisp deflect.
 * One-frame whip from the cross guard into an outward forearm sweep (f2) held for exactly
 * 4 frames (f2 -> f6, the perfect-parry window) while the hips snap -24 deg, then a light
 * overshoot settle back to guard.
 */
const DEFLECT = mix(BLOCK_POSE, {
  JNT_LowerTorso: [4, -24, 0],
  JNT_UpperTorso: [2, 8, 0],
  JNT_UpperArm_L: [-84, 0, 40],
  JNT_LowerArm_L: [-70, 0, 0],
  JNT_Hand_L: [0, 0, 20],
  JNT_UpperArm_R: [-50, 16, -10],
  JNT_LowerArm_R: [-118, 0, 8],
});

const DEFLECT_HOLD = mix(DEFLECT, {
  JNT_UpperTorso: [3, 10, 0],
  JNT_UpperArm_L: [-82, 0, 44],
});

export const PARRY_FLASH_CLIP = poseClip({
  id: 'Parry_Flash',
  category: 'block',
  totalFrames: 18,
  keys: [
    { f: 0, pose: BLOCK_POSE, ease: EASE.whip, gaze: [8, 0] },
    { f: 2, pose: DEFLECT, ease: EASE.linear },
    { f: 6, pose: DEFLECT_HOLD, ease: EASE.settle },
    { f: 17, pose: GUARD },
  ],
  events: [
    { frame: 2, type: 'vfx', id: 'parry_flash', payload: { windowFrames: 4 } },
    { frame: 2, type: 'sfx', id: 'parry_ting' },
    { frame: 8, type: 'cancel_window', id: 'parry_counter' },
  ],
});
