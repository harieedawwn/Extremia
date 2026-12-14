import { EASE, hit, mix, poseClip } from './clip-kit.ts';
import { GUARD, LEGS_LUNGE } from './stances.ts';

/**
 * Heavy_GuardBreak (46f): telegraphed charged straight.
 * Long readable wind-up: lead palm aims, right fist cocks behind the ear, chest coils 58 deg
 * against the hips and trembles (f7 -> f20) -> explosive lunge impact (f23, 34 deg X-Factor)
 * with DEF_LowerArm_R / DEF_Hand_R stretch and detached Motor6D reach -> long follow-through.
 */
const COIL = mix(GUARD, {
  JNT_Root: { p: [0, 0, -0.03] },
  JNT_LowerTorso: [2, -18, 0],
  JNT_UpperTorso: [-4, -44, 0],
  JNT_Shoulder_R: { p: [0, 0, -0.06] },
  JNT_LowerArm_R: [-74, 0, 10],
  JNT_LowerArm_L: [-14, 0, 0],
  JNT_Hand_L: [0, 0, -10],
  JNT_UpperLeg_L: [-26, 8, 8],
  JNT_LowerLeg_L: [30, 0, 0],
  JNT_UpperLeg_R: [4, -10, -10],
  JNT_LowerLeg_R: [52, 0, 0],
});

const MAX_COIL = mix(COIL, {
  JNT_Root: { p: [0, 0, -0.06] },
  JNT_LowerTorso: [2, -22, 0],
  JNT_UpperTorso: [-6, -56, 0],
  JNT_LowerLeg_R: [60, 0, 0],
});

const TREMBLE = mix(MAX_COIL, {
  JNT_UpperTorso: [-5, -53, 2],
});

const IMPACT = mix(GUARD, LEGS_LUNGE, {
  JNT_Root: { p: [0, 0, 0.12] },
  JNT_LowerTorso: [12, 20, 0],
  JNT_UpperTorso: [14, 56, 0],
  JNT_Shoulder_R: { p: [0, 0.01, 0.09] },
  JNT_LowerArm_R: { r: [-2, 0, 0], s: 1.38 },
  JNT_Hand_R: { p: [0, -0.24, 0], s: 1.12 },
  JNT_LowerArm_L: [-70, 0, -12],
});

const FOLLOW = mix(IMPACT, {
  JNT_UpperTorso: [12, 64, 0],
  JNT_LowerArm_R: { r: [-8, 0, 0], s: 1.18 },
  JNT_Hand_R: { p: [0, -0.14, 0] },
});

const RECOVER = mix(GUARD, {
  JNT_LowerTorso: [8, 4, 0],
  JNT_UpperTorso: [10, 18, 0],
  JNT_LowerArm_R: [-60, 0, 10],
  JNT_UpperLeg_L: [-34, 6, 6],
  JNT_LowerLeg_L: [48, 0, 0],
});

export const HEAVY_GUARD_BREAK_CLIP = poseClip({
  id: 'Heavy_GuardBreak',
  category: 'heavy',
  totalFrames: 46,
  keys: [
    { f: 0, pose: GUARD, ease: EASE.antic },
    { f: 7, pose: COIL, ease: EASE.coil, aim: { R: [-0.75, 1.32, -0.5], L: [0.12, 1.38, 1.2] } },
    { f: 18, pose: MAX_COIL, ease: EASE.linear, aim: { R: [-0.8, 1.38, -0.62], L: [0.1, 1.4, 1.25] } },
    { f: 20, pose: TREMBLE, ease: EASE.snap, aim: { R: [-0.8, 1.4, -0.6], L: [0.1, 1.4, 1.25] } },
    { f: 23, pose: IMPACT, ease: EASE.recoil, aim: { R: [0.02, 1.32, 1.75], L: [0.48, 1.0, -0.38] } },
    { f: 28, pose: FOLLOW, ease: EASE.recoil, aim: { R: [0.5, 1.22, 1.4], L: [0.48, 1.0, -0.35] } },
    { f: 37, pose: RECOVER, ease: EASE.settle, aim: { R: [-0.25, 1.25, 0.45] } },
    { f: 45, pose: GUARD },
  ],
  events: [
    { frame: 8, type: 'vfx', id: 'heavy_charge' },
    { frame: 21, type: 'root_impulse', id: 'heavy_lunge', payload: { forwardSpeed: 9 } },
    { frame: 21, type: 'sfx', id: 'swing_heavy' },
    ...hit('heavy_guard_break', 23, 4, {
      bone: 'JNT_Hand_R',
      radius: 0.7,
      damage: 15,
      guardDamage: 60,
      guardBreak: true,
      hitstopMs: 120,
      knockback: 9,
      impactFrames: 3,
    }),
    { frame: 36, type: 'cancel_window', id: 'heavy_end' },
  ],
});
