import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { LEGS_CROUCH, LEGS_LUNGE, LEGS_TRAIL, SORA_STANCE } from './stances.ts';

/**
 * Sora_S4_MirrorBlink (80f): blink-behind strike sequence.
 * Rising frost slash launch (f7) -> shatters into ice shards (f13, held) -> blinks behind the
 * launch path (f16) and reappears coiled low (f18) -> upward launch slash (f24) -> shatters
 * again (f32) -> blinks overhead (f34) -> hangs with palms joined (f36) -> drives both palms
 * down to summon the ice pillar slam (f46, Impact Frame) -> lands and recovers.
 */
const DRAW = mix(SORA_STANCE, {
  JNT_LowerTorso: [4, 16, 0],
  JNT_UpperTorso: [4, 28, 0],
  JNT_UpperArm_R: [-70, 0, 50],
  JNT_LowerArm_R: [-110, 0, 0],
  JNT_UpperArm_L: [-50, -6, 20],
  JNT_LowerArm_L: [-60, 0, 0],
});

const RISING_SLASH = mix(LEGS_LUNGE, {
  JNT_LowerTorso: [0, -16, 0],
  JNT_UpperTorso: [-8, -30, 0],
  JNT_UpperArm_R: [-130, 0, -50],
  JNT_LowerArm_R: { r: [-2, 0, 0], s: 1.15 },
  JNT_Hand_R: { p: [0, -0.16, 0] },
  JNT_UpperArm_L: [20, -10, 30],
  JNT_LowerArm_L: [-60, 0, 0],
});

/** Shatter: compact kneel, arms wrapped (silhouette reads as frozen). */
const SHATTER = mix(LEGS_CROUCH, {
  JNT_LowerTorso: [14, 0, 0],
  JNT_UpperTorso: [20, 0, 0],
  JNT_UpperArm_L: [-66, 0, -24],
  JNT_LowerArm_L: [-120, 0, 0],
  JNT_UpperArm_R: [-66, 0, 24],
  JNT_LowerArm_R: [-120, 0, 0],
});

const LOW_COIL = mix(LEGS_CROUCH, {
  JNT_LowerTorso: [18, 10, 0],
  JNT_UpperTorso: [24, -20, 0],
  JNT_UpperArm_R: [30, 10, -40],
  JNT_LowerArm_R: [-20, 0, 0],
  JNT_UpperArm_L: [-60, -10, 20],
  JNT_LowerArm_L: [-90, 0, 0],
});

const UPWARD_SLASH = {
  JNT_LowerTorso: [-6, 10, 0],
  JNT_UpperTorso: [-12, 36, 0],
  JNT_UpperArm_R: [-170, 0, -10],
  JNT_LowerArm_R: { r: [-2, 0, 0], s: 1.15 },
  JNT_Hand_R: { p: [0, -0.16, 0] },
  JNT_UpperArm_L: [20, 0, 30],
  JNT_LowerArm_L: [-40, 0, 0],
  JNT_UpperLeg_L: [-14, 6, 4],
  JNT_LowerLeg_L: [18, 0, 0],
  JNT_Foot_L: [34, 0, 0],
  JNT_UpperLeg_R: [10, -6, -4],
  JNT_LowerLeg_R: [30, 0, 0],
  JNT_Foot_R: [36, 0, 0],
} as const;

const AIR_SHATTER = mix(SHATTER, {
  JNT_UpperLeg_L: [-70, 6, 8],
  JNT_LowerLeg_L: [110, 0, 0],
  JNT_Foot_L: [30, 0, 0],
  JNT_UpperLeg_R: [-50, -6, -8],
  JNT_LowerLeg_R: [110, 0, 0],
  JNT_Foot_R: [30, 0, 0],
});

const PILLAR_SUMMON = mix(LEGS_TRAIL, {
  JNT_Root: [16, 0, 0],
  JNT_LowerTorso: [-4, 0, 0],
  JNT_UpperTorso: [-8, 0, 0],
  JNT_UpperArm_L: [-176, 0, -6],
  JNT_LowerArm_L: [-8, 0, 0],
  JNT_UpperArm_R: [-176, 0, 6],
  JNT_LowerArm_R: [-8, 0, 0],
});

const PALMS_DOWN = mix(LEGS_TRAIL, {
  JNT_Root: [22, 0, 0],
  JNT_LowerTorso: [10, 8, 0],
  JNT_UpperTorso: [18, -18, 0],
  JNT_UpperArm_L: [-40, 0, -10],
  JNT_LowerArm_L: [-2, 0, 0],
  JNT_Hand_L: { r: [-30, 0, 0], p: [0, -0.15, 0] },
  JNT_UpperArm_R: [-40, 0, 10],
  JNT_LowerArm_R: { r: [-2, 0, 0], s: 1.16 },
  JNT_Hand_R: { r: [-30, 0, 0], p: [0, -0.16, 0] },
});

const LAND = mix(LEGS_CROUCH, {
  JNT_LowerTorso: [18, 0, 0],
  JNT_UpperTorso: [22, -10, 0],
  JNT_UpperArm_L: [-30, 0, -6],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_UpperArm_R: [-30, 0, 6],
  JNT_LowerArm_R: [-10, 0, 0],
});

const RISE = mix(SORA_STANCE, {
  JNT_LowerTorso: [6, -18, 0],
  JNT_UpperTorso: [8, -6, 0],
});

export const SORA_S4_MIRROR_BLINK_CLIP = poseClip({
  id: 'Sora_S4_MirrorBlink',
  category: 'special',
  totalFrames: 80,
  keys: [
    { f: 0, pose: SORA_STANCE, ease: EASE.antic },
    { f: 4, pose: DRAW, ease: EASE.snap },
    { f: 7, pose: RISING_SLASH, ease: EASE.recoil, gaze: [-10, 0] },
    { f: 13, pose: SHATTER, ease: EASE.hold },
    { f: 18, pose: LOW_COIL, ease: EASE.snap },
    { f: 24, pose: UPWARD_SLASH, ease: EASE.recoil, plant: false, lift: 0.15, gaze: [-24, 0] },
    { f: 32, pose: AIR_SHATTER, ease: EASE.hold, plant: false, lift: 0.35 },
    { f: 36, pose: PILLAR_SUMMON, ease: EASE.coil, plant: false, lift: 0.95, gaze: [22, 0] },
    { f: 43, pose: PILLAR_SUMMON, ease: EASE.whip, plant: false, lift: 0.9, gaze: [24, 0] },
    { f: 46, pose: PALMS_DOWN, ease: EASE.recoil, plant: false, lift: 0.5, gaze: [24, 0] },
    { f: 52, pose: LAND, ease: EASE.settle, gaze: [8, 0] },
    { f: 64, pose: RISE, ease: EASE.settle },
    { f: 79, pose: SORA_STANCE },
  ],
  events: [
    { frame: 5, type: 'root_impulse', id: 'mirror_step', payload: { forwardSpeed: 6 } },
    ...hit('sora_mirror_launch', 7, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.64,
      damage: 7,
      guardDamage: 12,
      hitstopMs: 80,
      knockback: 3,
      launch: true,
    }),
    { frame: 13, type: 'vfx', id: 'frost_shatter' },
    {
      frame: 16,
      type: 'teleport_followup',
      id: 'mirror_tp_behind',
      payload: { mode: 'behind', distance: 1.3 },
    },
    { frame: 18, type: 'vfx', id: 'frost_appear' },
    ...hit('sora_mirror_upward', 24, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.66,
      damage: 8,
      guardDamage: 12,
      hitstopMs: 85,
      knockback: 3,
      launch: true,
    }),
    { frame: 32, type: 'vfx', id: 'frost_shatter' },
    {
      frame: 34,
      type: 'teleport_followup',
      id: 'mirror_tp_above',
      payload: { mode: 'above', distance: 1.1 },
    },
    { frame: 36, type: 'vfx', id: 'ice_pillar_form' },
    { frame: 44, type: 'sfx', id: 'swing_heavy' },
    ...hit('sora_mirror_pillar', 46, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.95,
      damage: 14,
      guardDamage: 30,
      hitstopMs: 120,
      knockback: 6,
      impactFrames: 3,
    }),
    { frame: 47, type: 'vfx', id: 'ice_pillar_slam' },
    { frame: 64, type: 'cancel_window', id: 'special_end' },
  ],
});
