import * as THREE from 'three';
import {
  JOINT_BONE_NAMES,
  type BoneKeyframe,
  type BoneTrackMap,
  type ClipCategory,
  type CombatAnimationClip,
  type CombatClipEvent,
  type EasingSpec,
  type JointBoneName,
  type Vec3Tuple,
} from '../motor6d-combat-schema.ts';
import { CombatPoseEvaluator } from '../combat-pose-evaluator.ts';
import { FOOT_SOLE_OFFSET_Y, buildCanonicalBoneHierarchy } from '../rig-rest-layout.ts';

/**
 * Clip Kit: declarative pose-table authoring for Motor6D combat clips.
 *
 * A clip is written as a short list of full-body key poses (anticipation, snap, impact,
 * follow-through, settle). The kit transposes them into sparse per-bone tracks and applies
 * two pure-FK craft passes at build time (zero runtime cost):
 *
 * 1. Gaze Lock: solves JNT_Neck + JNT_Head so the head world orientation matches the key's
 *    `gaze` [pitchDeg, yawDeg] (default: level, locked on +Z target) no matter how hard the
 *    hips and chest twist. The correction is split 45% neck / 55% head.
 * 2. Foot Plant: for grounded keys, auto-flattens any foot the pose leaves unspecified and
 *    shifts JNT_Root Y so the lowest shoe sole sits exactly on the floor (no clipping, no float).
 * 3. Floor Guard: evaluates every in-between frame through the real Motor6D evaluator and lifts
 *    any key segment whose eased arc would dip a sole below the floor.
 */

/** Bone pose: a bare rotation tuple, or rotation + Motor6D reach offset + DEF_* stretch. */
export type BonePose = Vec3Tuple | { r?: Vec3Tuple; p?: Vec3Tuple; s?: number };

export type Pose = Partial<Record<JointBoneName, BonePose>>;

export interface PoseKey {
  /** 0-indexed 60 FPS frame. */
  f: number;
  pose: Pose;
  /** Easing from this key to the next key. */
  ease?: EasingSpec;
  /** Head world look [pitchDeg, yawDeg]. `false` keeps the pose's own Neck/Head values. */
  gaze?: readonly [number, number] | false;
  /** Grounded key: plant the lowest sole on the floor. Defaults to the clip setting. */
  plant?: boolean;
  /** Extra Root Y lift (m) applied after planting, for hops and airborne keys. */
  lift?: number;
  /**
   * Arm aim: solves JNT_UpperArm_* so the hand points at a character-space target
   * [x (left), y (up), z (forward)] in meters from the floor origin, keeping the authored
   * elbow bend. Used for full arm-span strikes, wide wind-ups and counterbalance arms.
   */
  aim?: Partial<Record<'L' | 'R', Vec3Tuple>>;
}

export interface PoseClipDef {
  id: string;
  category: ClipCategory;
  totalFrames: number;
  loop?: boolean;
  /** Default plant mode for keys (true = grounded). */
  plant?: boolean;
  keys: readonly PoseKey[];
  events?: readonly CombatClipEvent[];
}

/** Crisp anime easing vocabulary (cubic-bezier, solved with Newton-Raphson + geodesic SLERP). */
export const EASE = {
  /** Slow coil into the wind-up with a tiny pull-back. */
  antic: [0.5, -0.12, 0.72, 0.6] as const,
  /** Gentle hold drift used while charging. */
  coil: [0.35, 0.0, 0.65, 1.0] as const,
  /** Explosive release into the active frame. */
  snap: 'animeSnap' as const,
  /** Near-instant cut (one frame smear). */
  whip: [0.02, 0.98, 0.1, 1.0] as const,
  /** Impact hold that bleeds energy fast. */
  recoil: 'heavyRecoil' as const,
  /** Follow-through into recovery with a subtle overshoot settle. */
  settle: [0.3, 1.16, 0.55, 1.0] as const,
  /** Strong overshoot pop. */
  pop: 'easeOutBack' as const,
  linear: 'linear' as const,
  hold: 'step' as const,
} satisfies Record<string, EasingSpec>;

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const PLANT_SOLE_Y = 0.006;
const NECK_SHARE = 0.45;

interface ResolvedBone {
  r: [number, number, number];
  p: [number, number, number];
  s: number;
}

type ResolvedPose = Map<JointBoneName, ResolvedBone>;

const fkRig = buildCanonicalBoneHierarchy();
const scratchEuler = new THREE.Euler();
const qA = new THREE.Quaternion();
const qB = new THREE.Quaternion();
const qC = new THREE.Quaternion();
const vA = new THREE.Vector3();
const IDENTITY = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

function eulerOrderOf(bone: JointBoneName): 'YZX' | 'XYZ' {
  return bone === 'JNT_Root' ||
    bone === 'JNT_LowerTorso' ||
    bone === 'JNT_UpperTorso' ||
    bone === 'JNT_Neck' ||
    bone === 'JNT_Head'
    ? 'YZX'
    : 'XYZ';
}

function quatFromDeg(bone: JointBoneName, r: Vec3Tuple, out: THREE.Quaternion): THREE.Quaternion {
  scratchEuler.set(r[0] * DEG, r[1] * DEG, r[2] * DEG, eulerOrderOf(bone));
  return out.setFromEuler(scratchEuler);
}

function degFromQuat(bone: JointBoneName, q: THREE.Quaternion): [number, number, number] {
  scratchEuler.setFromQuaternion(q, eulerOrderOf(bone));
  const round = (v: number): number => Math.round(v * RAD * 10) / 10;
  return [round(scratchEuler.x), round(scratchEuler.y), round(scratchEuler.z)];
}

function resolvePose(pose: Pose): ResolvedPose {
  const out: ResolvedPose = new Map();
  for (const bone of JOINT_BONE_NAMES) {
    const raw = pose[bone];
    if (raw === undefined) {
      out.set(bone, { r: [0, 0, 0], p: [0, 0, 0], s: 1 });
    } else if (Array.isArray(raw)) {
      const t = raw as Vec3Tuple;
      out.set(bone, { r: [t[0], t[1], t[2]], p: [0, 0, 0], s: 1 });
    } else {
      const o = raw as { r?: Vec3Tuple; p?: Vec3Tuple; s?: number };
      const r = o.r ?? [0, 0, 0];
      const p = o.p ?? [0, 0, 0];
      out.set(bone, { r: [r[0], r[1], r[2]], p: [p[0], p[1], p[2]], s: o.s ?? 1 });
    }
  }
  return out;
}

function applyToFkRig(pose: ResolvedPose): void {
  for (const bone of JOINT_BONE_NAMES) {
    const b = fkRig.boneMap.get(bone);
    const spec = pose.get(bone);
    if (!b || !spec) continue;
    quatFromDeg(bone, spec.r, b.quaternion);
    const rest = REST_POS.get(bone);
    if (rest) {
      b.position.set(rest.x + spec.p[0], rest.y + spec.p[1], rest.z + spec.p[2]);
    }
  }
  fkRig.rootBone.updateMatrixWorld(true);
}

const REST_POS = new Map<JointBoneName, THREE.Vector3>();
for (const bone of JOINT_BONE_NAMES) {
  const b = fkRig.boneMap.get(bone);
  if (b) REST_POS.set(bone, b.position.clone());
}

/** Exact neck/head counter-rotation so the head world look matches [pitch, yaw]. */
function solveGaze(pose: ResolvedPose, gaze: readonly [number, number]): void {
  const chain: JointBoneName[] = ['JNT_Root', 'JNT_LowerTorso', 'JNT_UpperTorso'];
  qA.identity();
  for (const bone of chain) {
    const spec = pose.get(bone);
    if (spec) qA.multiply(quatFromDeg(bone, spec.r, qB));
  }
  // Desired head world orientation (YZX: yaw applied last, pitch first)
  scratchEuler.set(gaze[0] * DEG, gaze[1] * DEG, 0, 'YZX');
  qB.setFromEuler(scratchEuler);
  // Required neck*head local rotation
  qC.copy(qA).invert().multiply(qB).normalize();
  const neckQ = new THREE.Quaternion().slerpQuaternions(IDENTITY, qC, NECK_SHARE);
  const headQ = neckQ.clone().invert().multiply(qC).normalize();
  const neck = pose.get('JNT_Neck');
  const head = pose.get('JNT_Head');
  if (neck) neck.r = degFromQuat('JNT_Neck', neckQ);
  if (head) head.r = degFromQuat('JNT_Head', headQ);
}

const vB = new THREE.Vector3();
const vC = new THREE.Vector3();
const qD = new THREE.Quaternion();

/** Rotates JNT_UpperArm_<side> (twist-free) so the hand points at the character-space target. */
function solveArmAim(pose: ResolvedPose, side: 'L' | 'R', target: Vec3Tuple): void {
  const upperName: JointBoneName = side === 'L' ? 'JNT_UpperArm_L' : 'JNT_UpperArm_R';
  const handName: JointBoneName = side === 'L' ? 'JNT_Hand_L' : 'JNT_Hand_R';
  const spec = pose.get(upperName);
  if (!spec) return;
  spec.r = [0, 0, 0];
  applyToFkRig(pose);
  const upper = fkRig.boneMap.get(upperName);
  const hand = fkRig.boneMap.get(handName);
  if (!upper || !hand) return;
  upper.getWorldPosition(vA);
  hand.getWorldPosition(vB);
  upper.getWorldQuaternion(qA);
  const invWorld = qD.copy(qA).invert();
  // Current (identity-local) hand direction and desired direction, both in upper-arm local space
  vB.sub(vA).applyQuaternion(invWorld).normalize();
  vC.set(target[0], target[1], target[2]).sub(vA).applyQuaternion(invWorld).normalize();
  qB.setFromUnitVectors(vB, vC);
  spec.r = degFromQuat(upperName, qB);
}

/** Sets an unspecified foot flat to the floor, aligned with the shin's heading. */
function flattenFoot(pose: ResolvedPose, side: 'L' | 'R'): void {
  applyToFkRig(pose);
  const shin = fkRig.boneMap.get(side === 'L' ? 'JNT_LowerLeg_L' : 'JNT_LowerLeg_R');
  const footName: JointBoneName = side === 'L' ? 'JNT_Foot_L' : 'JNT_Foot_R';
  if (!shin) return;
  shin.getWorldQuaternion(qA);
  // Heading of the shin projected on the ground (knee direction)
  vA.set(0, 0, 1).applyQuaternion(qA);
  vA.y = 0;
  if (vA.lengthSq() < 1e-6) vA.set(0, 0, 1);
  const yaw = Math.atan2(vA.x, vA.z);
  qB.setFromAxisAngle(UP, yaw);
  qC.copy(qA).invert().multiply(qB).normalize();
  const spec = pose.get(footName);
  if (spec) spec.r = degFromQuat(footName, qC);
}

function lowestSoleY(pose: ResolvedPose): number {
  applyToFkRig(pose);
  let minY = Number.POSITIVE_INFINITY;
  for (const name of ['JNT_Foot_L', 'JNT_Foot_R'] as const) {
    const foot = fkRig.boneMap.get(name);
    if (!foot) continue;
    // Sample heel, mid, and toe of the wedge sole
    for (const z of [-0.05, 0.02, 0.1]) {
      vA.set(0, FOOT_SOLE_OFFSET_Y, z).applyMatrix4(foot.matrixWorld);
      minY = Math.min(minY, vA.y);
    }
  }
  return minY;
}

const FLOOR_GUARD_MIN_Y = 0.0;
/** Lowest sole height of every frame, evaluated through the runtime evaluator. */
function sampleClipSoles(clip: CombatAnimationClip): number[] {
  // Fresh rest rig per pass: bindRig() captures the current bone transforms as rest.
  const evalRig = buildCanonicalBoneHierarchy();
  const evalFeet = [evalRig.boneMap.get('JNT_Foot_L'), evalRig.boneMap.get('JNT_Foot_R')];
  const evaluator = new CombatPoseEvaluator();
  evaluator.bindRig(evalRig.boneMap);
  evaluator.registerClip(clip);
  const out: number[] = [];
  for (let frame = 0; frame < clip.totalFrames; frame++) {
    evaluator.seekFrame(clip.id, frame);
    evalRig.rootBone.updateMatrixWorld(true);
    let minY = Number.POSITIVE_INFINITY;
    for (const foot of evalFeet) {
      if (!foot) continue;
      for (const z of [-0.05, 0.02, 0.1]) {
        vA.set(0, FOOT_SOLE_OFFSET_Y, z).applyMatrix4(foot.matrixWorld);
        minY = Math.min(minY, vA.y);
      }
    }
    out.push(minY);
  }
  return out;
}

/** Lifts the Root of both keys bounding any segment whose eased arc dips below the floor. */
function applyFloorGuard(clip: CombatAnimationClip): void {
  const rootTrack = clip.tracks.JNT_Root as BoneKeyframe[] | undefined;
  if (!rootTrack || rootTrack.length < 2) return;
  for (let pass = 0; pass < 3; pass++) {
    const soles = sampleClipSoles(clip);
    const lift = new Array<number>(rootTrack.length).fill(0);
    let changed = false;
    for (let i = 0; i < rootTrack.length - 1; i++) {
      const a = rootTrack[i];
      const b = rootTrack[i + 1];
      if (!a || !b) continue;
      let deficit = 0;
      for (let f = a.frame; f <= b.frame; f++) {
        deficit = Math.max(deficit, FLOOR_GUARD_MIN_Y - (soles[f] ?? 0));
      }
      if (deficit > 1e-4) {
        lift[i] = Math.max(lift[i] ?? 0, deficit);
        lift[i + 1] = Math.max(lift[i + 1] ?? 0, deficit);
        changed = true;
      }
    }
    if (!changed) return;
    rootTrack.forEach((kf, i) => {
      const d = lift[i] ?? 0;
      if (d <= 0) return;
      const p = kf.posOffset ?? [0, 0, 0];
      rootTrack[i] = { ...kf, posOffset: [p[0], round3(p[1] + d + 0.002), p[2]] };
    });
  }
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/**
 * Builds a declarative CombatAnimationClip from full-body key poses.
 * Every bone used by any key receives a keyframe on every key (synchronized arcs).
 */
export function poseClip(def: PoseClipDef): CombatAnimationClip {
  const resolvedKeys: { key: PoseKey; pose: ResolvedPose }[] = [];

  for (const key of def.keys) {
    const pose = resolvePose(key.pose);
    const grounded = key.plant ?? def.plant ?? true;

    if (key.gaze !== false) {
      solveGaze(pose, key.gaze ?? [0, 0]);
    }

    if (grounded) {
      if (key.pose.JNT_Foot_L === undefined) flattenFoot(pose, 'L');
      if (key.pose.JNT_Foot_R === undefined) flattenFoot(pose, 'R');
      const root = pose.get('JNT_Root');
      if (root) {
        const sole = lowestSoleY(pose);
        root.p[1] = round3(root.p[1] + (PLANT_SOLE_Y - sole));
      }
    }

    if (key.lift) {
      const root = pose.get('JNT_Root');
      if (root) root.p[1] = round3(root.p[1] + key.lift);
    }

    if (key.aim) {
      if (key.aim.L) solveArmAim(pose, 'L', key.aim.L);
      if (key.aim.R) solveArmAim(pose, 'R', key.aim.R);
    }

    resolvedKeys.push({ key, pose });
  }

  const usedBones = new Set<JointBoneName>(['JNT_Root', 'JNT_Neck', 'JNT_Head']);
  for (const { key } of resolvedKeys) {
    for (const bone of Object.keys(key.pose) as JointBoneName[]) usedBones.add(bone);
    if (key.aim?.L) usedBones.add('JNT_UpperArm_L');
    if (key.aim?.R) usedBones.add('JNT_UpperArm_R');
  }
  usedBones.add('JNT_Foot_L');
  usedBones.add('JNT_Foot_R');

  const tracks: BoneTrackMap = {};
  for (const bone of JOINT_BONE_NAMES) {
    if (!usedBones.has(bone)) continue;
    const frames: BoneKeyframe[] = resolvedKeys.map(({ key, pose }) => {
      const spec = pose.get(bone) ?? { r: [0, 0, 0], p: [0, 0, 0], s: 1 };
      const kf: BoneKeyframe = {
        frame: key.f,
        rotDeg: spec.r,
        easing: key.ease ?? 'linear',
      };
      const hasOffset = spec.p[0] !== 0 || spec.p[1] !== 0 || spec.p[2] !== 0;
      return {
        ...kf,
        ...(hasOffset ? { posOffset: spec.p } : {}),
        ...(spec.s !== 1 ? { stretchY: spec.s } : {}),
      };
    });
    tracks[bone] = frames;
  }

  const clip: CombatAnimationClip = {
    id: def.id,
    category: def.category,
    fps: 60,
    totalFrames: def.totalFrames,
    loop: def.loop ?? false,
    tracks,
    events: def.events ?? [],
  };
  applyFloorGuard(clip);
  return clip;
}

/** Shallow pose merge helper: later poses override earlier bones. */
export function mix(...poses: Pose[]): Pose {
  return Object.assign({}, ...poses) as Pose;
}

/** Standard hitbox open/close pair (active window must stay within 1-4f). */
export function hit(
  id: string,
  onFrame: number,
  activeFrames: number,
  payload: Readonly<Record<string, number | string | boolean>>,
): CombatClipEvent[] {
  return [
    { frame: onFrame, type: 'hitbox_on', id, payload },
    { frame: onFrame + activeFrames, type: 'hitbox_off', id },
  ];
}
