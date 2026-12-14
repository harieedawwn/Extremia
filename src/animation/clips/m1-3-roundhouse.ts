import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { GUARD } from './stances.ts';

/**
 * M1_3_Roundhouse (26f): pivoting rear-leg high roundhouse.
 * Counter-turn load (f4) -> hips whip +88 deg while the chest lags (40 deg X-Factor)
 * -> instep impact at head height (f8) with DEF_LowerLeg_R stretch -> sweep-through -> re-chamber.
 * The free right arm flings back as a counterweight; the gaze stays locked on target.
 */
const CHAMBER = mix(GUARD, {
  JNT_Root: [0, -14, 0],
  JNT_LowerTorso: [6, -12, 0],
  JNT_UpperTorso: [8, -16, 0],
  JNT_UpperArm_L: [-50, -14, 18],
  JNT_LowerArm_L: [-96, 0, -12],
  JNT_UpperArm_R: [-40, 16, -20],
  JNT_LowerArm_R: [-104, 0, 14],
  JNT_UpperLeg_L: [-14, 10, 6],
  JNT_LowerLeg_L: [30, 0, 0],
  JNT_UpperLeg_R: [-62, 0, -40],
  JNT_LowerLeg_R: [118, 0, 0],
  JNT_Foot_R: [36, 0, 0],
});

const IMPACT = mix(GUARD, {
  JNT_Root: [0, 46, -14],
  JNT_LowerTorso: [4, 42, 0],
  JNT_UpperTorso: [4, -40, 0],
  JNT_LowerArm_L: [-40, 0, -10],
  JNT_LowerArm_R: [-12, 0, 0],
  JNT_Hand_R: { p: [0, -0.17, 0] },
  JNT_UpperLeg_L: [-6, 0, 16],
  JNT_LowerLeg_L: [18, 0, 0],
  JNT_UpperLeg_R: [-22, 0, -118],
  JNT_LowerLeg_R: { r: [6, 0, 0], s: 1.14 },
  JNT_Foot_R: [44, 0, 0],
});

const SWEEP = mix(IMPACT, {
  JNT_Root: [0, 58, -12],
  JNT_LowerTorso: [4, 48, 0],
  JNT_UpperTorso: [4, -34, 0],
  JNT_UpperArm_R: [20, 0, -54],
  JNT_LowerArm_R: [-14, 0, 0],
  JNT_Hand_R: [0, 0, 0],
  JNT_UpperLeg_R: [-30, 0, -100],
  JNT_LowerLeg_R: [34, 0, 0],
  JNT_Foot_R: [40, 0, 0],
});

const RETRACT = mix(GUARD, {
  JNT_Root: [0, 24, -4],
  JNT_LowerTorso: [4, 10, 0],
  JNT_UpperTorso: [6, -14, 0],
  JNT_UpperLeg_L: [-14, 8, 8],
  JNT_LowerLeg_L: [32, 0, 0],
  JNT_UpperLeg_R: [-50, 0, -34],
  JNT_LowerLeg_R: [96, 0, 0],
  JNT_Foot_R: [30, 0, 0],
});

export const M1_3_ROUNDHOUSE_CLIP = poseClip({
  id: 'M1_3_Roundhouse',
  category: 'm1',
  totalFrames: 26,
  keys: [
    { f: 0, pose: GUARD, ease: EASE.antic },
    { f: 4, pose: CHAMBER, ease: EASE.snap, aim: { L: [0.55, 1.3, 0.55], R: [-0.6, 1.15, 0.2] } },
    { f: 8, pose: IMPACT, ease: EASE.recoil, aim: { L: [0.7, 1.35, 0.35], R: [-0.85, 1.2, -0.45] } },
    { f: 11, pose: SWEEP, ease: EASE.recoil, aim: { L: [0.75, 1.3, 0.1], R: [-0.8, 1.15, -0.55] } },
    { f: 17, pose: RETRACT, ease: EASE.settle },
    { f: 25, pose: GUARD },
  ],
  events: [
    { frame: 3, type: 'root_impulse', id: 'roundhouse_step', payload: { forwardSpeed: 4 } },
    { frame: 6, type: 'sfx', id: 'swing_heavy' },
    ...hit('m1_3_roundhouse', 8, 3, {
      bone: 'JNT_Foot_R',
      radius: 0.62,
      damage: 10,
      guardDamage: 14,
      hitstopMs: 75,
      knockback: 6.5,
    }),
    { frame: 14, type: 'cancel_window', id: 'm1_chain' },
  ],
});
