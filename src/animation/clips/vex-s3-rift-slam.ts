import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { LEGS_TUCK, VEX_STANCE } from './stances.ts';

/**
 * Vex_S3_RiftSlam (50f): leaping two-hand smash (Guard Break shockwave).
 * Deep crouch with arms swung back (f8) -> heavy leap, fists clasped overhead, back arched
 * (f16) -> whip down (f20) -> both fists smash the floor in a wide sumo crouch (f22,
 * DEF_LowerArm stretch, radial hitbox) -> grinding rise.
 */
const CROUCH = mix(VEX_STANCE, {
  JNT_LowerTorso: [20, 10, 0],
  JNT_UpperTorso: [26, -30, 0],
  JNT_UpperArm_L: [30, 0, 30],
  JNT_LowerArm_L: [-40, 0, 0],
  JNT_UpperArm_R: [30, 0, -30],
  JNT_LowerArm_R: [-40, 0, 0],
  JNT_UpperLeg_L: [-60, 10, 18],
  JNT_LowerLeg_L: [96, 0, 0],
  JNT_UpperLeg_R: [-20, -10, -18],
  JNT_LowerLeg_R: [90, 0, 0],
});

const APEX = mix(LEGS_TUCK, {
  JNT_Root: [-10, 0, 0],
  JNT_LowerTorso: [-6, -14, 0],
  JNT_UpperTorso: [-14, 28, 0],
  JNT_UpperArm_L: [-172, 0, -10],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_UpperArm_R: [-172, 0, 10],
  JNT_LowerArm_R: [-10, 0, 0],
});

const DESCEND = {
  JNT_Root: [14, 0, 0],
  JNT_LowerTorso: [14, 10, 0],
  JNT_UpperTorso: [20, -18, 0],
  JNT_UpperArm_L: [-60, 0, -8],
  JNT_LowerArm_L: [-4, 0, 0],
  JNT_Hand_L: { p: [0, -0.15, 0] },
  JNT_UpperArm_R: [-60, 0, 8],
  JNT_LowerArm_R: [-4, 0, 0],
  JNT_Hand_R: { p: [0, -0.15, 0] },
  JNT_UpperLeg_L: [-40, 10, 18],
  JNT_LowerLeg_L: [50, 0, 0],
  JNT_Foot_L: [16, 0, 0],
  JNT_UpperLeg_R: [-10, -10, -18],
  JNT_LowerLeg_R: [50, 0, 0],
  JNT_Foot_R: [16, 0, 0],
} as const;

const SMASH = {
  JNT_LowerTorso: [26, 0, 0],
  JNT_UpperTorso: [34, -6, 0],
  JNT_Shoulder_L: { p: [0, -0.02, 0.03] },
  JNT_Shoulder_R: { p: [0, -0.02, 0.03] },
  JNT_UpperArm_L: [-30, 0, -12],
  JNT_LowerArm_L: { r: [-4, 0, 0], s: 1.2 },
  JNT_Hand_L: { p: [0, -0.12, 0] },
  JNT_UpperArm_R: [-30, 0, 12],
  JNT_LowerArm_R: { r: [-4, 0, 0], s: 1.2 },
  JNT_Hand_R: { p: [0, -0.12, 0] },
  JNT_UpperLeg_L: [-74, 10, 18],
  JNT_LowerLeg_L: [104, 0, 0],
  JNT_UpperLeg_R: [-30, -10, -18],
  JNT_LowerLeg_R: [100, 0, 0],
} as const;

const GRIND = mix(SMASH, {
  JNT_UpperTorso: [30, -6, 0],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_LowerArm_R: [-10, 0, 0],
  JNT_Hand_L: [0, 0, 0],
  JNT_Hand_R: [0, 0, 0],
});

const RISE = mix(VEX_STANCE, {
  JNT_LowerTorso: [16, -8, 0],
  JNT_UpperTorso: [20, -8, 0],
  JNT_UpperArm_L: [-30, -10, 24],
  JNT_LowerArm_L: [-80, 0, -10],
  JNT_UpperArm_R: [-26, 10, -24],
  JNT_LowerArm_R: [-86, 0, 10],
});

export const VEX_S3_RIFT_SLAM_CLIP = poseClip({
  id: 'Vex_S3_RiftSlam',
  category: 'special',
  totalFrames: 50,
  keys: [
    { f: 0, pose: VEX_STANCE, ease: EASE.antic },
    { f: 8, pose: CROUCH, ease: EASE.snap },
    { f: 16, pose: APEX, ease: EASE.coil, plant: false, lift: 0.6, gaze: [6, 0] },
    { f: 20, pose: DESCEND, ease: EASE.whip, plant: false, lift: 0.15, gaze: [14, 0] },
    { f: 22, pose: SMASH, ease: EASE.recoil, gaze: [10, 0] },
    { f: 30, pose: GRIND, ease: EASE.settle, gaze: [8, 0] },
    { f: 40, pose: RISE, ease: EASE.settle },
    { f: 49, pose: VEX_STANCE },
  ],
  events: [
    { frame: 10, type: 'root_impulse', id: 'rift_leap', payload: { forwardSpeed: 7 } },
    { frame: 18, type: 'sfx', id: 'swing_heavy' },
    ...hit('vex_rift_slam', 22, 4, {
      bone: 'JNT_Hand_R',
      radius: 1.2,
      damage: 14,
      guardDamage: 60,
      guardBreak: true,
      hitstopMs: 120,
      knockback: 8,
      impactFrames: 3,
    }),
    { frame: 22, type: 'vfx', id: 'ground_crack' },
    { frame: 22, type: 'vfx', id: 'void_shockwave' },
    { frame: 38, type: 'cancel_window', id: 'special_end' },
  ],
});
