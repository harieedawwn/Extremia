import type * as THREE from 'three';

/** 21 Kinematic joint bones (strict unit scale (1, 1, 1) at all times). */
export const JOINT_BONE_NAMES = [
  'JNT_Root',
  'JNT_LowerTorso',
  'JNT_UpperTorso',
  'JNT_Neck',
  'JNT_Head',
  'JNT_Shoulder_L',
  'JNT_UpperArm_L',
  'JNT_LowerArm_L',
  'JNT_Hand_L',
  'JNT_WeaponSocket_L',
  'JNT_Shoulder_R',
  'JNT_UpperArm_R',
  'JNT_LowerArm_R',
  'JNT_Hand_R',
  'JNT_WeaponSocket_R',
  'JNT_UpperLeg_L',
  'JNT_LowerLeg_L',
  'JNT_Foot_L',
  'JNT_UpperLeg_R',
  'JNT_LowerLeg_R',
  'JNT_Foot_R',
] as const;

/** 15 Childless leaf deform bones (exclusive target for volume-preserving stretch). */
export const DEFORM_BONE_NAMES = [
  'DEF_LowerTorso',
  'DEF_UpperTorso',
  'DEF_Head',
  'DEF_UpperArm_L',
  'DEF_LowerArm_L',
  'DEF_Hand_L',
  'DEF_UpperArm_R',
  'DEF_LowerArm_R',
  'DEF_Hand_R',
  'DEF_UpperLeg_L',
  'DEF_LowerLeg_L',
  'DEF_Foot_L',
  'DEF_UpperLeg_R',
  'DEF_LowerLeg_R',
  'DEF_Foot_R',
] as const;

export type JointBoneName = (typeof JOINT_BONE_NAMES)[number];
export type DeformBoneName = (typeof DEFORM_BONE_NAMES)[number];
export type RigBoneName = JointBoneName | DeformBoneName;

export const RIG_BONE_COUNTS = {
  joints: 21,
  deforms: 15,
  total: 36,
} as const;

export type AuthoringEulerOrder = 'YZX' | 'XYZ';

/**
 * Locked Euler authoring order per joint to eliminate gimbal lock:
 * - YZX: axial spine/head chain
 * - XYZ: arms, hands, weapon sockets, and legs
 */
export const BONE_EULER_ORDER: Record<JointBoneName, AuthoringEulerOrder> = {
  JNT_Root: 'YZX',
  JNT_LowerTorso: 'YZX',
  JNT_UpperTorso: 'YZX',
  JNT_Neck: 'YZX',
  JNT_Head: 'YZX',
  JNT_Shoulder_L: 'XYZ',
  JNT_UpperArm_L: 'XYZ',
  JNT_LowerArm_L: 'XYZ',
  JNT_Hand_L: 'XYZ',
  JNT_WeaponSocket_L: 'XYZ',
  JNT_Shoulder_R: 'XYZ',
  JNT_UpperArm_R: 'XYZ',
  JNT_LowerArm_R: 'XYZ',
  JNT_Hand_R: 'XYZ',
  JNT_WeaponSocket_R: 'XYZ',
  JNT_UpperLeg_L: 'XYZ',
  JNT_LowerLeg_L: 'XYZ',
  JNT_Foot_L: 'XYZ',
  JNT_UpperLeg_R: 'XYZ',
  JNT_LowerLeg_R: 'XYZ',
  JNT_Foot_R: 'XYZ',
};

export type EasingPreset =
  | 'linear'
  | 'animeSnap'
  | 'easeInBack'
  | 'easeOutBack'
  | 'heavyRecoil'
  | 'step';

export type CubicBezierTuple = readonly [number, number, number, number];
export type EasingSpec = EasingPreset | CubicBezierTuple;

export type Vec3Tuple = readonly [number, number, number];

export interface BoneKeyframe {
  /** 0-indexed frame at canonical 60 FPS. */
  frame: number;
  /** Canonical Three.js rotation in degrees [pitchX, yawY, rollZ]. */
  rotDeg?: Vec3Tuple;
  /** Motor6D detached joint reach offset in meters on JNT_* bones. */
  posOffset?: Vec3Tuple;
  /** Volume-preserving Y stretch factor applied strictly to the paired DEF_* leaf. */
  stretchY?: number;
  /** Easing from this keyframe to the next keyframe. */
  easing?: EasingSpec;
}

export type BoneTrackMap = Partial<Record<JointBoneName, readonly BoneKeyframe[]>>;

export type CombatEventType =
  | 'hitbox_on'
  | 'hitbox_off'
  | 'root_impulse'
  | 'vfx'
  | 'sfx'
  | 'cancel_window'
  | 'teleport_followup';

export interface CombatClipEvent {
  frame: number;
  type: CombatEventType;
  id?: string;
  payload?: Readonly<Record<string, number | string | boolean>>;
}

export type ClipCategory =
  | 'locomotion'
  | 'm1'
  | 'heavy'
  | 'special'
  | 'ultimate'
  | 'hitstun'
  | 'block'
  | 'evasive';

export interface CombatAnimationClip {
  id: string;
  category: ClipCategory;
  fps: 60;
  totalFrames: number;
  loop: boolean;
  tracks: BoneTrackMap;
  events: readonly CombatClipEvent[];
}

export interface CompiledBoneKeyframe {
  frame: number;
  quat: THREE.Quaternion;
  posOffset: THREE.Vector3;
  stretchY: number;
  easing: EasingSpec;
}

export interface CompiledCombatClip {
  id: string;
  category: ClipCategory;
  totalFrames: number;
  loop: boolean;
  tracks: Map<JointBoneName, CompiledBoneKeyframe[]>;
  events: readonly CombatClipEvent[];
}

/** Sagittal YZ-plane mirror for bone names (_L <-> _R). */
export function mirrorJointBoneName(bone: JointBoneName): JointBoneName {
  if (bone.endsWith('_L')) {
    return `${bone.slice(0, -2)}_R` as JointBoneName;
  }
  if (bone.endsWith('_R')) {
    return `${bone.slice(0, -2)}_L` as JointBoneName;
  }
  return bone;
}

/** Sagittal YZ-plane mirror for canonical Euler degrees: (ex, ey, ez) -> (ex, -ey, -ez). */
export function mirrorEulerDeg(rotDeg: Vec3Tuple): [number, number, number] {
  return [rotDeg[0], -rotDeg[1], -rotDeg[2]];
}
