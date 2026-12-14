import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { KAI_STANCE } from './stances.ts';

/**
 * Kai_S2_FlareKick (34f): flaming crescent-to-axe kick.
 * High knee chamber with arms out for balance (f5) -> leg whips straight up overhead as the
 * body leans back (f9, flame arc) -> heel axes down through the guard (f12, DEF_LowerLeg_R
 * stretch) -> the kicking leg plants forward and Kai steps through back to stance.
 */
const CHAMBER = mix(KAI_STANCE, {
  JNT_LowerTorso: [0, 16, 0],
  JNT_UpperTorso: [-6, -30, 0],
  JNT_UpperArm_L: [-40, -10, 40],
  JNT_LowerArm_L: [-50, 0, 0],
  JNT_UpperArm_R: [-20, 10, -50],
  JNT_LowerArm_R: [-40, 0, 0],
  JNT_UpperLeg_L: [-12, 10, 6],
  JNT_LowerLeg_L: [28, 0, 0],
  JNT_UpperLeg_R: [-100, -10, -16],
  JNT_LowerLeg_R: [110, 0, 0],
  JNT_Foot_R: [30, 0, 0],
});

const APEX = mix(CHAMBER, {
  JNT_Root: [-8, 0, 0],
  JNT_LowerTorso: [-6, 20, 0],
  JNT_UpperTorso: [-10, -28, 0],
  JNT_UpperArm_R: [30, 0, -70],
  JNT_LowerArm_R: [-4, 0, 0],
  JNT_Hand_R: { p: [0, -0.15, 0] },
  JNT_UpperLeg_L: [-6, 8, 4],
  JNT_LowerLeg_L: [10, 0, 0],
  JNT_UpperLeg_R: [-158, 0, -10],
  JNT_LowerLeg_R: [4, 0, 0],
  JNT_Foot_R: [40, 0, 0],
});

const AXE = mix(KAI_STANCE, {
  JNT_Root: [10, 0, 0],
  JNT_LowerTorso: [10, 18, 0],
  JNT_UpperTorso: [14, -32, 0],
  JNT_UpperArm_L: [-30, -10, 30],
  JNT_LowerArm_L: [-70, 0, 0],
  JNT_UpperArm_R: [10, 0, -50],
  JNT_LowerArm_R: [-20, 0, 0],
  JNT_UpperLeg_L: [-16, 8, 6],
  JNT_LowerLeg_L: [36, 0, 0],
  JNT_UpperLeg_R: [-78, 0, -6],
  JNT_LowerLeg_R: { r: [6, 0, 0], s: 1.16 },
  JNT_Foot_R: [-20, 0, 0],
});

const PLANT_FWD = mix(KAI_STANCE, {
  JNT_LowerTorso: [8, 10, 0],
  JNT_UpperTorso: [10, -4, 0],
  JNT_UpperLeg_L: [6, 8, 6],
  JNT_LowerLeg_L: [30, 0, 0],
  JNT_UpperLeg_R: [-36, -6, -6],
  JNT_LowerLeg_R: [50, 0, 0],
});

const STEP_THROUGH = mix(KAI_STANCE, {
  JNT_LowerTorso: [8, -10, 0],
  JNT_UpperTorso: [10, -4, 0],
});

export const KAI_S2_FLARE_KICK_CLIP = poseClip({
  id: 'Kai_S2_FlareKick',
  category: 'special',
  totalFrames: 34,
  keys: [
    { f: 0, pose: KAI_STANCE, ease: EASE.antic },
    { f: 5, pose: CHAMBER, ease: EASE.snap, aim: { L: [0.75, 1.35, 0.3], R: [-0.75, 1.3, 0.1] } },
    { f: 9, pose: APEX, ease: EASE.whip, gaze: [-12, 0], aim: { L: [0.85, 1.5, -0.1], R: [-0.85, 1.45, -0.25] } },
    { f: 12, pose: AXE, ease: EASE.recoil, gaze: [6, 0], aim: { L: [0.75, 1.05, -0.35], R: [-0.75, 1.0, -0.4] } },
    { f: 17, pose: PLANT_FWD, ease: EASE.settle },
    { f: 24, pose: STEP_THROUGH, ease: EASE.settle },
    { f: 33, pose: KAI_STANCE },
  ],
  events: [
    { frame: 4, type: 'root_impulse', id: 'flare_step', payload: { forwardSpeed: 5 } },
    { frame: 7, type: 'sfx', id: 'swing_heavy' },
    { frame: 9, type: 'vfx', id: 'flare_arc' },
    ...hit('kai_flare_kick', 12, 3, {
      bone: 'JNT_Foot_R',
      radius: 0.66,
      damage: 11,
      guardDamage: 22,
      hitstopMs: 95,
      knockback: 6,
      impactFrames: 2,
    }),
    { frame: 24, type: 'cancel_window', id: 'special_end' },
  ],
});
