import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { KAI_STANCE, LEGS_CROUCH, LEGS_TUCK } from './stances.ts';

/**
 * Kai_S4_EmberBarrage (74f): teleport-chain combo.
 * Launch uppercut (f8) -> dissolve into embers (f14, hold) -> teleport behind the launch path
 * (f16) -> mid-air spinning roundhouse (f22) -> dissolve again (f30) -> teleport above (f32)
 * -> hang with the heel raised overhead (f34) -> meteor heel drop (f44, Impact Frame)
 * -> crater landing (f47) -> recover.
 */
const DIP = mix(KAI_STANCE, LEGS_CROUCH, {
  JNT_LowerTorso: [16, -20, 0],
  JNT_UpperTorso: [20, -30, 0],
  JNT_UpperArm_R: [30, 10, -24],
  JNT_LowerArm_R: [-84, 0, 10],
  JNT_UpperArm_L: [-56, -14, 20],
  JNT_LowerArm_L: [-100, 0, -12],
});

const LAUNCH = {
  JNT_Root: [-6, 0, 0],
  JNT_LowerTorso: [-4, 10, 0],
  JNT_UpperTorso: [-12, 38, 0],
  JNT_Shoulder_R: { p: [0, 0.03, 0.02] },
  JNT_UpperArm_R: [-160, 0, 8],
  JNT_LowerArm_R: { r: [-8, 0, 0], s: 1.18 },
  JNT_Hand_R: { p: [0, -0.17, 0] },
  JNT_UpperArm_L: [28, 0, 22],
  JNT_LowerArm_L: [-96, 0, -10],
  JNT_UpperLeg_L: [-8, 4, 4],
  JNT_LowerLeg_L: [12, 0, 0],
  JNT_Foot_L: [30, 0, 0],
  JNT_UpperLeg_R: [12, -4, -6],
  JNT_LowerLeg_R: [26, 0, 0],
  JNT_Foot_R: [36, 0, 0],
} as const;

/** Ember dissolve: compact tuck, arms wrapped, chin down. */
const VANISH = mix(LEGS_TUCK, {
  JNT_LowerTorso: [16, 0, 0],
  JNT_UpperTorso: [22, 0, 0],
  JNT_UpperArm_L: [-70, 0, -24],
  JNT_LowerArm_L: [-124, 0, 0],
  JNT_UpperArm_R: [-70, 0, 24],
  JNT_LowerArm_R: [-124, 0, 0],
});

const SPIN_LOAD = mix(LEGS_TUCK, {
  JNT_Root: [0, -30, 0],
  JNT_LowerTorso: [0, -20, 0],
  JNT_UpperTorso: [0, 20, 0],
  JNT_UpperArm_L: [-60, 0, 30],
  JNT_LowerArm_L: [-100, 0, 0],
  JNT_UpperArm_R: [-30, 0, -40],
  JNT_LowerArm_R: [-90, 0, 0],
});

const SPIN_KICK = {
  JNT_Root: [0, 50, -16],
  JNT_LowerTorso: [0, 38, 0],
  JNT_UpperTorso: [0, -36, 0],
  JNT_UpperArm_L: [-70, -10, -8],
  JNT_LowerArm_L: [-110, 0, -10],
  JNT_UpperArm_R: [28, 0, -62],
  JNT_LowerArm_R: [-4, 0, 0],
  JNT_Hand_R: { p: [0, -0.16, 0] },
  JNT_UpperLeg_L: [-60, 6, 10],
  JNT_LowerLeg_L: [110, 0, 0],
  JNT_Foot_L: [30, 0, 0],
  JNT_UpperLeg_R: [-20, 0, -104],
  JNT_LowerLeg_R: { r: [6, 0, 0], s: 1.14 },
  JNT_Foot_R: [44, 0, 0],
} as const;

const HEEL_RAISE = {
  JNT_Root: [-14, 0, 0],
  JNT_LowerTorso: [-4, 16, 0],
  JNT_UpperTorso: [-8, -14, 0],
  JNT_UpperArm_L: [-150, 0, 40],
  JNT_LowerArm_L: [-20, 0, 0],
  JNT_UpperArm_R: [-150, 0, -40],
  JNT_LowerArm_R: [-20, 0, 0],
  JNT_UpperLeg_R: [-160, 0, -8],
  JNT_LowerLeg_R: [4, 0, 0],
  JNT_Foot_R: [30, 0, 0],
  JNT_UpperLeg_L: [-40, 6, 10],
  JNT_LowerLeg_L: [100, 0, 0],
  JNT_Foot_L: [30, 0, 0],
} as const;

const HEEL_DROP = {
  JNT_Root: [16, 0, 0],
  JNT_LowerTorso: [12, 20, 0],
  JNT_UpperTorso: [16, -16, 0],
  JNT_UpperArm_L: [30, 0, 50],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_UpperArm_R: [30, 0, -50],
  JNT_LowerArm_R: [-6, 0, 0],
  JNT_Hand_R: { p: [0, -0.14, 0] },
  JNT_UpperLeg_R: [-70, 0, -6],
  JNT_LowerLeg_R: { r: [4, 0, 0], s: 1.18 },
  JNT_Foot_R: [-20, 0, 0],
  JNT_UpperLeg_L: [-20, 6, 8],
  JNT_LowerLeg_L: [70, 0, 0],
  JNT_Foot_L: [20, 0, 0],
} as const;

const CRATER = mix(LEGS_CROUCH, {
  JNT_LowerTorso: [20, 10, 0],
  JNT_UpperTorso: [24, -14, 0],
  JNT_UpperArm_L: [10, 0, 50],
  JNT_LowerArm_L: [-20, 0, 0],
  JNT_UpperArm_R: [10, 0, -50],
  JNT_LowerArm_R: [-20, 0, 0],
  JNT_UpperLeg_R: [-56, -6, -8],
  JNT_LowerLeg_R: [60, 0, 0],
  JNT_UpperLeg_L: [-20, 8, 10],
  JNT_LowerLeg_L: [100, 0, 0],
});

const RISE = mix(KAI_STANCE, {
  JNT_LowerTorso: [12, -10, 0],
  JNT_UpperTorso: [14, -4, 0],
});

export const KAI_S4_EMBER_BARRAGE_CLIP = poseClip({
  id: 'Kai_S4_EmberBarrage',
  category: 'special',
  totalFrames: 74,
  keys: [
    { f: 0, pose: KAI_STANCE, ease: EASE.antic },
    { f: 4, pose: DIP, ease: EASE.snap },
    { f: 8, pose: LAUNCH, ease: EASE.recoil, plant: false, lift: 0.12, gaze: [-22, 0] },
    { f: 14, pose: VANISH, ease: EASE.hold, plant: false, lift: 0.25 },
    { f: 18, pose: SPIN_LOAD, ease: EASE.snap, plant: false, lift: 0.55 },
    { f: 22, pose: SPIN_KICK, ease: EASE.recoil, plant: false, lift: 0.6 },
    { f: 30, pose: VANISH, ease: EASE.hold, plant: false, lift: 0.7 },
    { f: 34, pose: HEEL_RAISE, ease: EASE.coil, plant: false, lift: 0.95, gaze: [16, 0] },
    { f: 41, pose: HEEL_RAISE, ease: EASE.whip, plant: false, lift: 0.9, gaze: [18, 0] },
    { f: 44, pose: HEEL_DROP, ease: EASE.snap, plant: false, lift: 0.04, gaze: [10, 0] },
    { f: 47, pose: CRATER, ease: EASE.recoil, gaze: [6, 0] },
    { f: 58, pose: RISE, ease: EASE.settle },
    { f: 73, pose: KAI_STANCE },
  ],
  events: [
    { frame: 5, type: 'root_impulse', id: 'barrage_step', payload: { forwardSpeed: 5 } },
    ...hit('kai_barrage_launch', 8, 3, {
      bone: 'JNT_Hand_R',
      radius: 0.62,
      damage: 7,
      guardDamage: 12,
      hitstopMs: 80,
      knockback: 3,
      launch: true,
    }),
    { frame: 14, type: 'vfx', id: 'ember_vanish' },
    {
      frame: 16,
      type: 'teleport_followup',
      id: 'barrage_tp_behind',
      payload: { mode: 'behind', distance: 1.35 },
    },
    { frame: 18, type: 'vfx', id: 'ember_appear' },
    ...hit('kai_barrage_spin', 22, 3, {
      bone: 'JNT_Foot_R',
      radius: 0.66,
      damage: 8,
      guardDamage: 12,
      hitstopMs: 85,
      knockback: 4,
      launch: true,
    }),
    { frame: 30, type: 'vfx', id: 'ember_vanish' },
    {
      frame: 32,
      type: 'teleport_followup',
      id: 'barrage_tp_above',
      payload: { mode: 'above', distance: 1.1 },
    },
    { frame: 34, type: 'vfx', id: 'ember_appear' },
    { frame: 42, type: 'sfx', id: 'swing_heavy' },
    ...hit('kai_barrage_heel', 44, 3, {
      bone: 'JNT_Foot_R',
      radius: 0.8,
      damage: 14,
      guardDamage: 30,
      hitstopMs: 120,
      knockback: 6,
      impactFrames: 3,
    }),
    { frame: 47, type: 'vfx', id: 'ground_crack' },
    { frame: 60, type: 'cancel_window', id: 'special_end' },
  ],
});
