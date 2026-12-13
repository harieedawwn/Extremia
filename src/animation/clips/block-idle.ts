import { EASE, mix, poseClip } from './clip-kit.ts';
import type { Pose } from './clip-kit.ts';

/**
 * Block_Idle (40f loop): high forearm cross guard.
 * Both forearms stand vertical in front of the face, elbows tucked, knees loaded,
 * chin down and eyes peeking over the guard, with a slow breathing cycle.
 */
export const BLOCK_POSE: Pose = {
  JNT_LowerTorso: [10, -6, 0],
  JNT_UpperTorso: [16, -4, 0],
  JNT_Shoulder_L: { p: [0, 0.01, 0.02] },
  JNT_Shoulder_R: { p: [0, 0.01, 0.02] },
  JNT_UpperArm_L: [-58, 0, -16],
  JNT_LowerArm_L: [-104, 0, 0],
  JNT_UpperArm_R: [-56, 0, 16],
  JNT_LowerArm_R: [-108, 0, 0],
  JNT_UpperLeg_L: [-30, 8, 10],
  JNT_LowerLeg_L: [48, 0, 0],
  JNT_UpperLeg_R: [4, -10, -10],
  JNT_LowerLeg_R: [40, 0, 0],
};

const BREATH = mix(BLOCK_POSE, {
  JNT_UpperTorso: [13, -4, 0],
  JNT_UpperArm_L: [-61, 0, -16],
  JNT_UpperArm_R: [-59, 0, 16],
  JNT_LowerLeg_L: [44, 0, 0],
  JNT_LowerLeg_R: [36, 0, 0],
});

export const BLOCK_IDLE_CLIP = poseClip({
  id: 'Block_Idle',
  category: 'block',
  totalFrames: 40,
  loop: true,
  keys: [
    { f: 0, pose: BLOCK_POSE, ease: EASE.coil, gaze: [10, 0] },
    { f: 20, pose: BREATH, ease: EASE.coil, gaze: [8, 0] },
    { f: 39, pose: BLOCK_POSE, gaze: [10, 0] },
  ],
});
