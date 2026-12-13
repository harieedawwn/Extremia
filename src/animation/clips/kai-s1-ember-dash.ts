import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { KAI_STANCE, LEGS_CROUCH } from './stances.ts';

/**
 * Kai_S1_EmberDash (30f): fiery dashing flying side kick.
 * Sprinter crouch (f3) -> launch with the lead knee chambered (f7) -> hips turn side-on
 * (-84 deg) and the heel spears the target (f10, 34 deg X-Factor) while the rear arm flings
 * back as a counterweight -> glide -> crouched skid landing.
 */
const CROUCH = mix(KAI_STANCE, LEGS_CROUCH, {
  JNT_LowerTorso: [16, -24, 0],
  JNT_UpperTorso: [18, -10, 0],
  JNT_UpperArm_L: [20, -10, 30],
  JNT_LowerArm_L: [-60, 0, 0],
  JNT_UpperArm_R: [30, 10, -30],
  JNT_LowerArm_R: [-60, 0, 0],
});

const CHAMBER = {
  JNT_Root: [10, -40, 0],
  JNT_LowerTorso: [6, -30, 0],
  JNT_UpperTorso: [4, 10, 0],
  JNT_UpperArm_L: [-60, 0, -10],
  JNT_LowerArm_L: [-110, 0, 0],
  JNT_UpperArm_R: [-30, 10, -30],
  JNT_LowerArm_R: [-100, 0, 0],
  JNT_UpperLeg_L: [-70, 0, 40],
  JNT_LowerLeg_L: [120, 0, 0],
  JNT_Foot_L: [-10, 0, 0],
  JNT_UpperLeg_R: [20, -6, -8],
  JNT_LowerLeg_R: [60, 0, 0],
  JNT_Foot_R: [30, 0, 0],
} as const;

const SIDE_KICK = {
  JNT_Root: [0, -60, 22],
  JNT_LowerTorso: [0, -24, 0],
  JNT_UpperTorso: [-4, 34, 0],
  JNT_UpperArm_L: [-60, 0, -10],
  JNT_LowerArm_L: [-110, 0, 0],
  JNT_UpperArm_R: [20, 0, -70],
  JNT_LowerArm_R: [-4, 0, 0],
  JNT_Hand_R: { p: [0, -0.16, 0] },
  JNT_UpperLeg_L: [-8, 0, 88],
  JNT_LowerLeg_L: { r: [4, 0, 0], s: 1.15 },
  JNT_Foot_L: [-30, 0, 0],
  JNT_UpperLeg_R: [-60, -6, -10],
  JNT_LowerLeg_R: [110, 0, 0],
  JNT_Foot_R: [30, 0, 0],
} as const;

const GLIDE = mix(SIDE_KICK, {
  JNT_Root: [0, -52, 16],
  JNT_UpperTorso: [-2, 26, 0],
  JNT_LowerLeg_L: [14, 0, 0],
  JNT_Hand_R: [0, 0, 0],
  JNT_UpperArm_R: [10, 0, -60],
  JNT_LowerArm_R: [-20, 0, 0],
});

const SKID = mix(KAI_STANCE, LEGS_CROUCH, {
  JNT_Root: [0, -20, 0],
  JNT_LowerTorso: [14, -10, 0],
  JNT_UpperTorso: [16, 4, 0],
  JNT_UpperArm_L: [-50, -10, 30],
  JNT_LowerArm_L: [-80, 0, -10],
  JNT_UpperArm_R: [-10, 10, -50],
  JNT_LowerArm_R: [-40, 0, 0],
});

export const KAI_S1_EMBER_DASH_CLIP = poseClip({
  id: 'Kai_S1_EmberDash',
  category: 'special',
  totalFrames: 30,
  keys: [
    { f: 0, pose: KAI_STANCE, ease: EASE.antic },
    { f: 3, pose: CROUCH, ease: EASE.snap },
    { f: 7, pose: CHAMBER, ease: EASE.snap, plant: false, lift: 0.18 },
    { f: 10, pose: SIDE_KICK, ease: EASE.recoil, plant: false, lift: 0.3 },
    { f: 14, pose: GLIDE, ease: EASE.settle, plant: false, lift: 0.24 },
    { f: 20, pose: SKID, ease: EASE.settle },
    { f: 29, pose: KAI_STANCE },
  ],
  events: [
    { frame: 5, type: 'root_impulse', id: 'ember_dash', payload: { forwardSpeed: 15 } },
    { frame: 5, type: 'vfx', id: 'ember_trail' },
    { frame: 5, type: 'sfx', id: 'dash_whoosh' },
    ...hit('kai_ember_dash', 10, 3, {
      bone: 'JNT_Foot_L',
      radius: 0.62,
      damage: 9,
      guardDamage: 16,
      hitstopMs: 80,
      knockback: 8,
    }),
    { frame: 22, type: 'cancel_window', id: 'special_end' },
  ],
});
