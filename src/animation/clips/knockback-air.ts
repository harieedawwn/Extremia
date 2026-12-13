import { EASE, mix, poseClip } from './clip-kit.ts';
import { LEGS_CROUCH, LEGS_TUCK } from './stances.ts';

/**
 * Knockback_Air (40f): launched tumble.
 * Snap back on frame 0 -> arched flight with limbs dragged forward by momentum (f8)
 * -> tucked apex (f20) -> limbs reach down for the floor (f32) -> crouch landing (f35).
 */
const SNAP = {
  JNT_Root: [-18, 0, 0],
  JNT_LowerTorso: [-6, 6, 0],
  JNT_UpperTorso: [-16, 10, 0],
  JNT_UpperArm_L: [-70, 0, 30],
  JNT_LowerArm_L: [-20, 0, 0],
  JNT_UpperArm_R: [-64, 0, -30],
  JNT_LowerArm_R: [-24, 0, 0],
  JNT_UpperLeg_L: [-36, 6, 8],
  JNT_LowerLeg_L: [20, 0, 0],
  JNT_Foot_L: [30, 0, 0],
  JNT_UpperLeg_R: [-20, -6, -8],
  JNT_LowerLeg_R: [30, 0, 0],
  JNT_Foot_R: [30, 0, 0],
} as const;

const ARCH = mix(SNAP, {
  JNT_Root: [-40, 0, 6],
  JNT_LowerTorso: [-10, 6, 0],
  JNT_UpperTorso: [-18, 8, 0],
  JNT_UpperArm_L: [-120, 0, 40],
  JNT_LowerArm_L: [-30, 0, 0],
  JNT_UpperArm_R: [-100, 0, -50],
  JNT_LowerArm_R: [-40, 0, 0],
  JNT_UpperLeg_L: [-50, 6, 10],
  JNT_LowerLeg_L: [40, 0, 0],
  JNT_UpperLeg_R: [-30, -6, -10],
  JNT_LowerLeg_R: [60, 0, 0],
});

const CURL = mix(LEGS_TUCK, {
  JNT_Root: [-28, 0, -6],
  JNT_LowerTorso: [10, 0, 0],
  JNT_UpperTorso: [14, 0, 0],
  JNT_UpperArm_L: [-60, 0, 10],
  JNT_LowerArm_L: [-110, 0, 0],
  JNT_UpperArm_R: [-60, 0, -10],
  JNT_LowerArm_R: [-110, 0, 0],
});

const REACH = {
  JNT_Root: [-10, 0, 0],
  JNT_UpperTorso: [6, 0, 0],
  JNT_UpperArm_L: [-40, 0, 50],
  JNT_LowerArm_L: [-30, 0, 0],
  JNT_UpperArm_R: [-40, 0, -50],
  JNT_LowerArm_R: [-30, 0, 0],
  JNT_UpperLeg_L: [-30, 8, 10],
  JNT_LowerLeg_L: [50, 0, 0],
  JNT_Foot_L: [20, 0, 0],
  JNT_UpperLeg_R: [-6, -8, -10],
  JNT_LowerLeg_R: [56, 0, 0],
  JNT_Foot_R: [20, 0, 0],
} as const;

const LAND = mix(LEGS_CROUCH, {
  JNT_LowerTorso: [16, 0, 0],
  JNT_UpperTorso: [20, 0, 0],
  JNT_UpperArm_L: [-50, 0, 20],
  JNT_LowerArm_L: [-10, 0, 0],
  JNT_UpperArm_R: [-30, 10, -30],
  JNT_LowerArm_R: [-60, 0, 0],
});

const LAND_HOLD = mix(LAND, {
  JNT_UpperTorso: [16, 0, 0],
  JNT_UpperArm_L: [-46, 0, 20],
});

export const KNOCKBACK_AIR_CLIP = poseClip({
  id: 'Knockback_Air',
  category: 'hitstun',
  totalFrames: 40,
  plant: false,
  keys: [
    { f: 0, pose: SNAP, ease: EASE.snap, lift: 0.05, gaze: [-20, 0] },
    { f: 8, pose: ARCH, ease: EASE.coil, lift: 0.55, gaze: [-30, 0] },
    { f: 20, pose: CURL, ease: EASE.coil, lift: 0.75, gaze: [-10, 0] },
    { f: 32, pose: REACH, ease: EASE.snap, lift: 0.22, gaze: [-4, 0] },
    { f: 35, pose: LAND, ease: EASE.settle, plant: true, gaze: [6, 0] },
    { f: 39, pose: LAND_HOLD, plant: true, gaze: [4, 0] },
  ],
  events: [
    { frame: 0, type: 'root_impulse', id: 'launch_drift', payload: { forwardSpeed: -4 } },
    { frame: 35, type: 'vfx', id: 'land_dust' },
  ],
});
