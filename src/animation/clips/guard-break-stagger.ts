import { EASE, mix, poseClip } from './clip-kit.ts';
import { GUARD } from './stances.ts';

/**
 * Guard_Break_Stagger (36f, Guard Crush): stunned sway.
 * Guard blown open on frame 0 (arms flung wide, chest thrown back, head snapped up) ->
 * stumble back -> dazed figure-eight sway with a drooping head -> slump -> weak guard.
 */
const BLOWN_OPEN = {
  JNT_Root: { p: [0, 0, -0.05] },
  JNT_LowerTorso: [-8, 10, 0],
  JNT_UpperTorso: [-18, 14, 0],
  JNT_UpperArm_L: [-30, 0, 70],
  JNT_LowerArm_L: [-20, 0, 0],
  JNT_UpperArm_R: [-24, 0, -66],
  JNT_LowerArm_R: [-24, 0, 0],
  JNT_UpperLeg_L: [-28, 8, 10],
  JNT_LowerLeg_L: [40, 0, 0],
  JNT_UpperLeg_R: [16, -10, -10],
  JNT_LowerLeg_R: [30, 0, 0],
} as const;

const STUMBLE = mix(BLOWN_OPEN, {
  JNT_Root: { p: [0, 0, -0.08] },
  JNT_LowerTorso: [-4, 6, 0],
  JNT_UpperTorso: [-10, 8, 6],
  JNT_UpperArm_L: [-10, 0, 40],
  JNT_LowerArm_L: [-30, 0, 0],
  JNT_UpperArm_R: [-8, 0, -38],
  JNT_LowerArm_R: [-30, 0, 0],
  JNT_UpperLeg_L: [-10, 8, 8],
  JNT_UpperLeg_R: [24, -10, -10],
  JNT_LowerLeg_R: [44, 0, 0],
});

const SWAY_L = {
  JNT_LowerTorso: [6, 4, 4],
  JNT_UpperTorso: [10, -6, 10],
  JNT_UpperArm_L: [6, 0, 14],
  JNT_LowerArm_L: [-16, 0, 0],
  JNT_UpperArm_R: [10, 0, -10],
  JNT_LowerArm_R: [-14, 0, 0],
  JNT_UpperLeg_L: [-24, 6, 8],
  JNT_LowerLeg_L: [46, 0, 0],
  JNT_UpperLeg_R: [-4, -8, -8],
  JNT_LowerLeg_R: [42, 0, 0],
} as const;

const SWAY_R = mix(SWAY_L, {
  JNT_LowerTorso: [6, -6, -4],
  JNT_UpperTorso: [12, 4, -10],
  JNT_UpperArm_L: [12, 0, 10],
  JNT_UpperArm_R: [4, 0, -16],
});

const SLUMP = mix(SWAY_L, {
  JNT_UpperTorso: [14, -2, 4],
  JNT_UpperArm_L: [2, 0, 12],
  JNT_UpperArm_R: [2, 0, -12],
});

const WEAK_GUARD = mix(GUARD, {
  JNT_UpperArm_L: [-30, -10, 18],
  JNT_LowerArm_L: [-64, 0, -10],
  JNT_UpperArm_R: [-22, 12, -20],
  JNT_LowerArm_R: [-80, 0, 10],
});

export const GUARD_BREAK_STAGGER_CLIP = poseClip({
  id: 'Guard_Break_Stagger',
  category: 'hitstun',
  totalFrames: 36,
  keys: [
    { f: 0, pose: BLOWN_OPEN, ease: EASE.recoil, gaze: [-24, 8] },
    { f: 6, pose: STUMBLE, ease: EASE.settle, gaze: [-6, 10] },
    { f: 14, pose: SWAY_L, ease: EASE.coil, gaze: [18, -12] },
    { f: 22, pose: SWAY_R, ease: EASE.coil, gaze: [20, 12] },
    { f: 30, pose: SLUMP, ease: EASE.settle, gaze: [16, -4] },
    { f: 35, pose: WEAK_GUARD, gaze: [4, 0] },
  ],
  events: [
    { frame: 0, type: 'vfx', id: 'guard_shatter' },
    { frame: 0, type: 'root_impulse', id: 'guard_crush_push', payload: { forwardSpeed: -3 } },
  ],
});
