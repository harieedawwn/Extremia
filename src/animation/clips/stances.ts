import type { Pose } from './clip-kit.ts';

/**
 * Shared full-body key poses. Feet and Neck/Head are intentionally omitted:
 * the Clip Kit flattens planted feet and solves the gaze lock per key.
 */

/** Universal orthodox guard (matches the Idle clip, frame 0). */
export const GUARD: Pose = {
  JNT_Root: { p: [0, -0.025, 0] },
  JNT_LowerTorso: [4, -14, 0],
  JNT_UpperTorso: [6, -10, 0],
  JNT_UpperArm_L: [-44, -12, 16],
  JNT_LowerArm_L: [-78, 0, -10],
  JNT_UpperArm_R: [-34, 14, -18],
  JNT_LowerArm_R: [-98, 0, 12],
  JNT_UpperLeg_L: [-20, 8, 6],
  JNT_LowerLeg_L: [34, 0, 0],
  JNT_UpperLeg_R: [10, -10, -8],
  JNT_LowerLeg_R: [22, 0, 0],
};

/** Shared low crouch legs (both knees loaded, weight centered). */
export const LEGS_CROUCH: Pose = {
  JNT_UpperLeg_L: [-46, 8, 8],
  JNT_LowerLeg_L: [78, 0, 0],
  JNT_UpperLeg_R: [-6, -10, -10],
  JNT_LowerLeg_R: [64, 0, 0],
};

/** Deep lunge legs (lead knee driven forward, rear leg long). */
export const LEGS_LUNGE: Pose = {
  JNT_UpperLeg_L: [-52, 6, 6],
  JNT_LowerLeg_L: [64, 0, 0],
  JNT_UpperLeg_R: [34, -6, -6],
  JNT_LowerLeg_R: [14, 0, 0],
};

/** Airborne tuck legs (knees up, shins folded). */
export const LEGS_TUCK: Pose = {
  JNT_UpperLeg_L: [-78, 6, 8],
  JNT_LowerLeg_L: [112, 0, 0],
  JNT_Foot_L: [30, 0, 0],
  JNT_UpperLeg_R: [-56, -6, -8],
  JNT_LowerLeg_R: [118, 0, 0],
  JNT_Foot_R: [30, 0, 0],
};

/** Airborne trailing legs (extended, toes pointed). */
export const LEGS_TRAIL: Pose = {
  JNT_UpperLeg_L: [-18, 4, 6],
  JNT_LowerLeg_L: [26, 0, 0],
  JNT_Foot_L: [38, 0, 0],
  JNT_UpperLeg_R: [14, -4, -6],
  JNT_LowerLeg_R: [40, 0, 0],
  JNT_Foot_R: [40, 0, 0],
};

/** KAI: low bouncing kickboxer stance, hands lower and loose for fast kicks. */
export const KAI_STANCE: Pose = {
  JNT_Root: { p: [0, -0.04, 0] },
  JNT_LowerTorso: [8, -20, 0],
  JNT_UpperTorso: [10, -6, 0],
  JNT_UpperArm_L: [-36, -10, 20],
  JNT_LowerArm_L: [-92, 0, -14],
  JNT_UpperArm_R: [-20, 12, -22],
  JNT_LowerArm_R: [-104, 0, 16],
  JNT_UpperLeg_L: [-26, 12, 8],
  JNT_LowerLeg_L: [44, 0, 0],
  JNT_UpperLeg_R: [14, -14, -10],
  JNT_LowerLeg_R: [34, 0, 0],
};

/** SORA: tall narrow fencer stance, lead knife-hand extended, rear hand drawn back. */
export const SORA_STANCE: Pose = {
  JNT_Root: { p: [0, -0.02, 0] },
  JNT_LowerTorso: [2, -24, 0],
  JNT_UpperTorso: [2, -8, 0],
  JNT_UpperArm_L: [-62, -6, 10],
  JNT_LowerArm_L: [-34, 0, -6],
  JNT_Hand_L: [0, 0, -12],
  JNT_UpperArm_R: [6, 18, -26],
  JNT_LowerArm_R: [-72, 0, 10],
  JNT_UpperLeg_L: [-16, 10, 4],
  JNT_LowerLeg_L: [22, 0, 0],
  JNT_UpperLeg_R: [12, -18, -4],
  JNT_LowerLeg_R: [16, 0, 0],
};

/** VEX: wide heavy brawler stance, hunched shoulders, fists high and tight. */
export const VEX_STANCE: Pose = {
  JNT_Root: { p: [0, -0.06, 0] },
  JNT_LowerTorso: [10, -12, 0],
  JNT_UpperTorso: [14, -8, 0],
  JNT_Shoulder_L: { r: [0, 0, 6], p: [0, 0.015, 0.01] },
  JNT_Shoulder_R: { r: [0, 0, -6], p: [0, 0.015, 0.01] },
  JNT_UpperArm_L: [-52, -16, 24],
  JNT_LowerArm_L: [-96, 0, -16],
  JNT_UpperArm_R: [-46, 16, -24],
  JNT_LowerArm_R: [-104, 0, 16],
  JNT_UpperLeg_L: [-30, 10, 16],
  JNT_LowerLeg_L: [52, 0, 0],
  JNT_UpperLeg_R: [8, -14, -16],
  JNT_LowerLeg_R: [44, 0, 0],
};
