export {
  EASING_PRESETS,
  evaluateCubicBezier,
  evaluateEasing,
  geodesicSlerpExtrapolate,
  slerpExtrapolate,
} from './bezier-slerp.ts';
export {
  CombatPoseEvaluator,
  Motor6DCombatEvaluator,
  compileCombatClip,
  computeVolumePreservingStretch,
  mirrorCombatClip,
  type AnimDebugHandle,
  type BonePoseSample,
  type InterruptBlendConfig,
  type RigPoseSnapshot,
} from './combat-pose-evaluator.ts';
export {
  BONE_EULER_ORDER,
  DEFORM_BONE_NAMES,
  JOINT_BONE_NAMES,
  RIG_BONE_COUNTS,
  mirrorEulerDeg,
  mirrorJointBoneName,
  type AuthoringEulerOrder,
  type BoneKeyframe,
  type BoneTrackMap,
  type ClipCategory,
  type CombatAnimationClip,
  type CombatClipEvent,
  type CombatEventType,
  type CompiledBoneKeyframe,
  type CompiledCombatClip,
  type CubicBezierTuple,
  type DeformBoneName,
  type EasingPreset,
  type EasingSpec,
  type JointBoneName,
  type RigBoneName,
  type Vec3Tuple,
} from './motor6d-combat-schema.ts';
export {
  DEFORM_TO_JOINT_PARENT,
  FOOT_SOLE_OFFSET_Y,
  HAND_FIST_OFFSET_Y,
  JOINT_REST_LAYOUT,
  JOINT_TO_DEFORM_LEAF,
  buildCanonicalBoneHierarchy,
  type BuiltSkeletonHierarchy,
  type JointRestSpec,
} from './rig-rest-layout.ts';
export {
  TURN_BANK_GAIN,
  TURN_BANK_MAX_RAD,
  TURN_BANK_WEIGHTS,
  TurnBankingController,
} from './turn-banking.ts';
export {
  ANIME_SPRINT_CLIP,
  COMBAT_ANIMATION_CLIPS,
  FIGHTER_MOVESETS,
  FLASH_STEP_DASH_CLIP,
  IDLE_CLIP,
  M1_1_JAB_CLIP,
  M1_2_CROSS_CLIP,
  type FighterMoveset,
} from './clips/index.ts';
export { EASE, hit, mix, poseClip, type BonePose, type Pose, type PoseKey } from './clips/clip-kit.ts';
