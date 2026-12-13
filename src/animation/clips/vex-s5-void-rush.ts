import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { LEGS_CROUCH, LEGS_LUNGE, LEGS_TRAIL, LEGS_TUCK, VEX_STANCE } from './stances.ts';

/**
 * Vex_S5_VoidRush (82f): teleport-chain slam.
 * Shoulder ram launch (f9) -> crimson lightning vanish (f15, held) -> teleports to cut off
 * the launch path (f17) -> reappears with a cocked hook (f19) -> ground-bounce hook (f27)
 * -> vanish (f37) -> teleports above (f40) -> airborne grab (f42) -> hoists overhead (f50)
 * -> devastating floor slam (f53, Impact Frame) -> crater crouch -> rise.
 */
const COIL = mix(VEX_STANCE, LEGS_CROUCH, {
  JNT_LowerTorso: [18, 20, 0],
  JNT_UpperTorso: [22, 24, 0],
  JNT_UpperArm_L: [-50, -16, -10],
  JNT_LowerArm_L: [-120, 0, 0],
});

const RAM = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [20, -16, 0],
  JNT_UpperTorso: [22, -30, 0],
  JNT_Shoulder_L: { p: [0, 0.01, 0.08] },
  JNT_UpperArm_L: [-30, -16, -10],
  JNT_LowerArm_L: [-124, 0, 0],
  JNT_UpperArm_R: [30, 16, -30],
  JNT_LowerArm_R: [-100, 0, 0],
});

/** Crimson lightning vanish: hunched compact silhouette. */
const VANISH = mix(LEGS_CROUCH, {
  JNT_LowerTorso: [20, 0, 0],
  JNT_UpperTorso: [26, 0, 0],
  JNT_UpperArm_L: [-60, 0, -20],
  JNT_LowerArm_L: [-124, 0, 0],
  JNT_UpperArm_R: [-60, 0, 20],
  JNT_LowerArm_R: [-124, 0, 0],
});

const HOOK_COCK = mix(VEX_STANCE, {
  JNT_LowerTorso: [10, -16, 0],
  JNT_UpperTorso: [10, -30, 0],
  JNT_UpperArm_R: [-80, 0, -60],
  JNT_LowerArm_R: [-90, 0, 0],
});

const HOOK = mix(VEX_STANCE, {
  JNT_LowerTorso: [12, 20, 0],
  JNT_UpperTorso: [14, 14, 0],
  JNT_Shoulder_R: { p: [0, 0, 0.05] },
  JNT_UpperArm_R: [-88, 0, -16],
  JNT_LowerArm_R: { r: [-30, 0, 0], s: 1.15 },
  JNT_Hand_R: { p: [0, -0.14, 0] },
  JNT_UpperArm_L: [20, -10, 30],
  JNT_LowerArm_L: [-110, 0, -12],
  JNT_UpperLeg_L: [-40, 10, 16],
  JNT_LowerLeg_L: [60, 0, 0],
});

const AIR_VANISH = mix(VANISH, LEGS_TUCK);

const GRAB = mix(LEGS_TRAIL, {
  JNT_Root: [20, 0, 0],
  JNT_LowerTorso: [6, 0, 0],
  JNT_UpperTorso: [10, 0, 0],
  JNT_UpperArm_L: [-60, 0, -14],
  JNT_LowerArm_L: [-20, 0, 0],
  JNT_Hand_L: { p: [0, -0.1, 0] },
  JNT_UpperArm_R: [-60, 0, 14],
  JNT_LowerArm_R: [-20, 0, 0],
  JNT_Hand_R: { p: [0, -0.1, 0] },
});

const HOIST = mix(LEGS_TUCK, {
  JNT_Root: [-12, 0, 0],
  JNT_LowerTorso: [-6, -14, 0],
  JNT_UpperTorso: [-14, 16, 0],
  JNT_UpperArm_L: [-168, 0, -14],
  JNT_LowerArm_L: [-20, 0, 0],
  JNT_UpperArm_R: [-168, 0, 14],
  JNT_LowerArm_R: [-20, 0, 0],
});

const SLAM_DOWN = {
  JNT_Root: [16, 0, 0],
  JNT_LowerTorso: [14, 12, 0],
  JNT_UpperTorso: [22, -16, 0],
  JNT_UpperArm_L: [-46, 0, -10],
  JNT_LowerArm_L: [-4, 0, 0],
  JNT_Hand_L: { p: [0, -0.16, 0] },
  JNT_UpperArm_R: [-46, 0, 10],
  JNT_LowerArm_R: { r: [-4, 0, 0], s: 1.22 },
  JNT_Hand_R: { p: [0, -0.18, 0] },
  JNT_UpperLeg_L: [-40, 10, 18],
  JNT_LowerLeg_L: [56, 0, 0],
  JNT_Foot_L: [16, 0, 0],
  JNT_UpperLeg_R: [-10, -10, -18],
  JNT_LowerLeg_R: [56, 0, 0],
  JNT_Foot_R: [16, 0, 0],
} as const;

const CRATER = {
  JNT_LowerTorso: [26, 4, 0],
  JNT_UpperTorso: [34, -10, 0],
  JNT_UpperArm_L: [-28, 0, -12],
  JNT_LowerArm_L: [-6, 0, 0],
  JNT_UpperArm_R: [-28, 0, 12],
  JNT_LowerArm_R: [-6, 0, 0],
  JNT_UpperLeg_L: [-74, 10, 18],
  JNT_LowerLeg_L: [104, 0, 0],
  JNT_UpperLeg_R: [-30, -10, -18],
  JNT_LowerLeg_R: [100, 0, 0],
} as const;

const RISE = mix(VEX_STANCE, {
  JNT_LowerTorso: [16, -8, 0],
  JNT_UpperTorso: [20, -10, 0],
});

export const VEX_S5_VOID_RUSH_CLIP = poseClip({
  id: 'Vex_S5_VoidRush',
  category: 'special',
  totalFrames: 82,
  keys: [
    { f: 0, pose: VEX_STANCE, ease: EASE.antic },
    { f: 5, pose: COIL, ease: EASE.snap },
    { f: 9, pose: RAM, ease: EASE.recoil },
    { f: 15, pose: VANISH, ease: EASE.hold },
    { f: 19, pose: HOOK_COCK, ease: EASE.snap },
    { f: 27, pose: HOOK, ease: EASE.recoil },
    { f: 33, pose: HOOK, ease: EASE.settle },
    { f: 37, pose: AIR_VANISH, ease: EASE.hold, plant: false, lift: 0.2 },
    { f: 42, pose: GRAB, ease: EASE.coil, plant: false, lift: 0.9, gaze: [24, 0] },
    { f: 50, pose: HOIST, ease: EASE.whip, plant: false, lift: 0.6, gaze: [6, 0] },
    { f: 53, pose: SLAM_DOWN, ease: EASE.snap, plant: false, lift: 0.08, gaze: [14, 0] },
    { f: 55, pose: CRATER, ease: EASE.recoil, gaze: [10, 0] },
    { f: 66, pose: RISE, ease: EASE.settle },
    { f: 81, pose: VEX_STANCE },
  ],
  events: [
    { frame: 6, type: 'root_impulse', id: 'void_ram', payload: { forwardSpeed: 13 } },
    ...hit('vex_rush_ram', 9, 3, {
      bone: 'JNT_Shoulder_L',
      radius: 0.75,
      damage: 7,
      guardDamage: 14,
      hitstopMs: 80,
      knockback: 4,
      launch: true,
    }),
    { frame: 15, type: 'vfx', id: 'crimson_lightning' },
    {
      frame: 17,
      type: 'teleport_followup',
      id: 'void_tp_cutoff',
      payload: { mode: 'behind', distance: 1.3 },
    },
    { frame: 19, type: 'vfx', id: 'crimson_lightning' },
    { frame: 24, type: 'sfx', id: 'swing_heavy' },
    ...hit('vex_rush_hook', 27, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.7,
      damage: 9,
      guardDamage: 16,
      hitstopMs: 90,
      knockback: 5,
      groundBounce: true,
    }),
    { frame: 37, type: 'vfx', id: 'crimson_lightning' },
    {
      frame: 40,
      type: 'teleport_followup',
      id: 'void_tp_above',
      payload: { mode: 'above', distance: 1.0 },
    },
    { frame: 51, type: 'sfx', id: 'swing_heavy' },
    ...hit('vex_rush_slam', 53, 3, {
      bone: 'JNT_Hand_R',
      radius: 1.1,
      damage: 16,
      guardDamage: 40,
      hitstopMs: 130,
      knockback: 7,
      impactFrames: 3,
    }),
    { frame: 55, type: 'vfx', id: 'ground_crack' },
    { frame: 68, type: 'cancel_window', id: 'special_end' },
  ],
});
