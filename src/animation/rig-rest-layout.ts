import * as THREE from 'three';
import {
  DEFORM_BONE_NAMES,
  JOINT_BONE_NAMES,
  type DeformBoneName,
  type JointBoneName,
  type RigBoneName,
  type Vec3Tuple,
} from './motor6d-combat-schema.ts';

export interface JointRestSpec {
  name: JointBoneName;
  parent: JointBoneName | null;
  position: Vec3Tuple;
}

/** Vertical offset from JNT_Foot to the bottom of the wedge shoe sole (rests at world y = 0.00m). */
export const FOOT_SOLE_OFFSET_Y = -0.07;

/** Vertical offset from JNT_Hand to the center of the mitten fist. */
export const HAND_FIST_OFFSET_Y = -0.065;

/**
 * Canonical 21-joint rest hierarchy (+Y up, +Z forward, +X character left).
 * Shared 1:1 between the procedural fighter rig and the headless pure-FK animation linter.
 */
export const JOINT_REST_LAYOUT: readonly JointRestSpec[] = [
  { name: 'JNT_Root', parent: null, position: [0, 0.94, 0] },
  { name: 'JNT_LowerTorso', parent: 'JNT_Root', position: [0, 0, 0] },
  { name: 'JNT_UpperTorso', parent: 'JNT_LowerTorso', position: [0, 0.21, 0] },
  { name: 'JNT_Neck', parent: 'JNT_UpperTorso', position: [0, 0.35, 0] },
  { name: 'JNT_Head', parent: 'JNT_Neck', position: [0, 0.08, 0] },

  { name: 'JNT_Shoulder_L', parent: 'JNT_UpperTorso', position: [0.18, 0.29, 0] },
  { name: 'JNT_UpperArm_L', parent: 'JNT_Shoulder_L', position: [0.08, -0.02, 0] },
  { name: 'JNT_LowerArm_L', parent: 'JNT_UpperArm_L', position: [0, -0.28, 0] },
  { name: 'JNT_Hand_L', parent: 'JNT_LowerArm_L', position: [0, -0.27, 0] },
  { name: 'JNT_WeaponSocket_L', parent: 'JNT_Hand_L', position: [0, -0.06, 0.05] },

  { name: 'JNT_Shoulder_R', parent: 'JNT_UpperTorso', position: [-0.18, 0.29, 0] },
  { name: 'JNT_UpperArm_R', parent: 'JNT_Shoulder_R', position: [-0.08, -0.02, 0] },
  { name: 'JNT_LowerArm_R', parent: 'JNT_UpperArm_R', position: [0, -0.28, 0] },
  { name: 'JNT_Hand_R', parent: 'JNT_LowerArm_R', position: [0, -0.27, 0] },
  { name: 'JNT_WeaponSocket_R', parent: 'JNT_Hand_R', position: [0, -0.06, 0.05] },

  { name: 'JNT_UpperLeg_L', parent: 'JNT_LowerTorso', position: [0.125, -0.06, 0] },
  { name: 'JNT_LowerLeg_L', parent: 'JNT_UpperLeg_L', position: [0, -0.42, 0] },
  { name: 'JNT_Foot_L', parent: 'JNT_LowerLeg_L', position: [0, -0.39, 0] },

  { name: 'JNT_UpperLeg_R', parent: 'JNT_LowerTorso', position: [-0.125, -0.06, 0] },
  { name: 'JNT_LowerLeg_R', parent: 'JNT_UpperLeg_R', position: [0, -0.42, 0] },
  { name: 'JNT_Foot_R', parent: 'JNT_LowerLeg_R', position: [0, -0.39, 0] },
] as const;

/** Exact mapping from each of the 15 childless DEF_* leaf bones to its parent JNT_* bone. */
export const DEFORM_TO_JOINT_PARENT: Readonly<Record<DeformBoneName, JointBoneName>> = {
  DEF_LowerTorso: 'JNT_LowerTorso',
  DEF_UpperTorso: 'JNT_UpperTorso',
  DEF_Head: 'JNT_Head',
  DEF_UpperArm_L: 'JNT_UpperArm_L',
  DEF_LowerArm_L: 'JNT_LowerArm_L',
  DEF_Hand_L: 'JNT_Hand_L',
  DEF_UpperArm_R: 'JNT_UpperArm_R',
  DEF_LowerArm_R: 'JNT_LowerArm_R',
  DEF_Hand_R: 'JNT_Hand_R',
  DEF_UpperLeg_L: 'JNT_UpperLeg_L',
  DEF_LowerLeg_L: 'JNT_LowerLeg_L',
  DEF_Foot_L: 'JNT_Foot_L',
  DEF_UpperLeg_R: 'JNT_UpperLeg_R',
  DEF_LowerLeg_R: 'JNT_LowerLeg_R',
  DEF_Foot_R: 'JNT_Foot_R',
};

/** Reverse lookup from a JNT_* bone to its paired childless DEF_* leaf bone (if any). */
export const JOINT_TO_DEFORM_LEAF: Partial<Readonly<Record<JointBoneName, DeformBoneName>>> = {
  JNT_LowerTorso: 'DEF_LowerTorso',
  JNT_UpperTorso: 'DEF_UpperTorso',
  JNT_Head: 'DEF_Head',
  JNT_UpperArm_L: 'DEF_UpperArm_L',
  JNT_LowerArm_L: 'DEF_LowerArm_L',
  JNT_Hand_L: 'DEF_Hand_L',
  JNT_UpperArm_R: 'DEF_UpperArm_R',
  JNT_LowerArm_R: 'DEF_LowerArm_R',
  JNT_Hand_R: 'DEF_Hand_R',
  JNT_UpperLeg_L: 'DEF_UpperLeg_L',
  JNT_LowerLeg_L: 'DEF_LowerLeg_L',
  JNT_Foot_L: 'DEF_Foot_L',
  JNT_UpperLeg_R: 'DEF_UpperLeg_R',
  JNT_LowerLeg_R: 'DEF_LowerLeg_R',
  JNT_Foot_R: 'DEF_Foot_R',
};

export interface BuiltSkeletonHierarchy {
  rootBone: THREE.Bone;
  bones: THREE.Bone[];
  boneMap: Map<RigBoneName, THREE.Bone>;
  boneIndexMap: Map<RigBoneName, number>;
}

/**
 * Builds the exact 36-bone (21 JNT_* unit-scale joints + 15 childless DEF_* leaves)
 * THREE.Bone hierarchy matching Rule 03.
 */
export function buildCanonicalBoneHierarchy(): BuiltSkeletonHierarchy {
  const boneMap = new Map<RigBoneName, THREE.Bone>();
  const boneIndexMap = new Map<RigBoneName, number>();
  const bones: THREE.Bone[] = [];

  for (const spec of JOINT_REST_LAYOUT) {
    const bone = new THREE.Bone();
    bone.name = spec.name;
    bone.position.set(spec.position[0], spec.position[1], spec.position[2]);
    bone.scale.set(1, 1, 1);
    boneMap.set(spec.name, bone);
  }

  for (const spec of JOINT_REST_LAYOUT) {
    const bone = boneMap.get(spec.name);
    if (!bone) continue;
    if (spec.parent) {
      const parent = boneMap.get(spec.parent);
      if (parent) {
        parent.add(bone);
      }
    }
  }

  for (const defName of DEFORM_BONE_NAMES) {
    const leaf = new THREE.Bone();
    leaf.name = defName;
    if (defName === 'DEF_Head') {
      // Head center origin so normalized GLB hairs (R=0.145m, origin at head center) mount cleanly at (0, 0, 0)
      leaf.position.set(0, 0.155, 0);
    } else {
      leaf.position.set(0, 0, 0);
    }
    leaf.scale.set(1, 1, 1);
    const parentName = DEFORM_TO_JOINT_PARENT[defName];
    const parent = boneMap.get(parentName);
    if (parent) {
      parent.add(leaf);
    }
    boneMap.set(defName, leaf);
  }

  // Deterministic bone ordering: 21 JNT_* followed by 15 DEF_*
  for (const name of JOINT_BONE_NAMES) {
    const b = boneMap.get(name);
    if (b) {
      boneIndexMap.set(name, bones.length);
      bones.push(b);
    }
  }
  for (const name of DEFORM_BONE_NAMES) {
    const b = boneMap.get(name);
    if (b) {
      boneIndexMap.set(name, bones.length);
      bones.push(b);
    }
  }

  const rootBone = boneMap.get('JNT_Root');
  if (!rootBone) {
    throw new Error('Failed to build JNT_Root in canonical bone hierarchy.');
  }

  rootBone.updateMatrixWorld(true);

  return { rootBone, bones, boneMap, boneIndexMap };
}
