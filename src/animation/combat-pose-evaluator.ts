import * as THREE from 'three';
import type { VibrationAxis } from '../combat/hitstop.ts';
import { evaluateEasing, geodesicSlerpExtrapolate } from './bezier-slerp.ts';
import {
  BONE_EULER_ORDER,
  JOINT_BONE_NAMES,
  mirrorEulerDeg,
  mirrorJointBoneName,
  type BoneKeyframe,
  type BoneTrackMap,
  type CombatAnimationClip,
  type CombatClipEvent,
  type CompiledBoneKeyframe,
  type CompiledCombatClip,
  type JointBoneName,
  type RigBoneName,
} from './motor6d-combat-schema.ts';
import { JOINT_TO_DEFORM_LEAF } from './rig-rest-layout.ts';
import { TURN_BANK_WEIGHTS } from './turn-banking.ts';

const DEG2RAD = Math.PI / 180;
const AXIS_Z = new THREE.Vector3(0, 0, 1);

export interface BonePoseSample {
  quat: THREE.Quaternion;
  posOffset: THREE.Vector3;
  stretchY: number;
}

export type RigPoseSnapshot = Map<JointBoneName, BonePoseSample>;

export interface InterruptBlendConfig {
  /** Blend frames: 1-2f M1/dash cancel, 0-1f hitstun/guard crush, 6-8f locomotion. */
  blendFrames: number;
  mirrored?: boolean;
  onFlushHitboxes?: () => void;
}

export interface AnimDebugHandle {
  seekFrame: (clipId: string, frame: number) => boolean;
  resumeLive: () => void;
  listClipIds: () => string[];
  playClip?: (clipId: string) => boolean;
  setCameraOrbit?: (forwardYawRad: number, pitchRad: number, distance?: number) => void;
  setP1Position?: (x: number, z: number) => void;
  getP1Position?: () => { x: number; z: number };
  getCombatDebug?: () => {
    mode: string;
    dummyMode: string;
    p1State: string;
    p2State: string;
    p2ClipId: string;
    p2Pos: { x: number; z: number };
    p2Hp: number;
  };
  setSfxPack?: (pack: 'a' | 'b') => void;
}

declare global {
  interface Window {
    __animDebug?: AnimDebugHandle;
  }
}

interface BoundJointRestState {
  jointBone: THREE.Bone;
  deformLeaf: THREE.Bone | null;
  localRestPos: THREE.Vector3;
  localRestQuat: THREE.Quaternion;
  parentWorldRestQuat: THREE.Quaternion;
  parentWorldRestInv: THREE.Quaternion;
}

/**
 * Exact sagittal YZ-plane mirror for a declarative CombatAnimationClip:
 * - Swaps _L <-> _R joint bone tracks
 * - Mirrors rotDeg: (ex, ey, ez) -> (ex, -ey, -ez)
 * - Mirrors posOffset: (px, py, pz) -> (-px, py, pz)
 * - Mirrors bone references inside event payloads
 */
export function mirrorCombatClip(clip: CombatAnimationClip, newId?: string): CombatAnimationClip {
  const mirroredTracks: BoneTrackMap = {};

  for (const boneName of JOINT_BONE_NAMES) {
    const rawTrack = clip.tracks[boneName];
    if (!rawTrack || rawTrack.length === 0) {
      continue;
    }

    const targetBone = mirrorJointBoneName(boneName);
    const nextTrack: BoneKeyframe[] = rawTrack.map((kf) => ({
      frame: kf.frame,
      rotDeg: kf.rotDeg ? mirrorEulerDeg(kf.rotDeg) : undefined,
      posOffset: kf.posOffset ? [-kf.posOffset[0], kf.posOffset[1], kf.posOffset[2]] : undefined,
      stretchY: kf.stretchY,
      easing: kf.easing,
    }));
    mirroredTracks[targetBone] = nextTrack;
  }

  const mirroredEvents: CombatClipEvent[] = clip.events.map((ev) => {
    if (!ev.payload) {
      return { ...ev };
    }
    const nextPayload: Record<string, number | string | boolean> = { ...ev.payload };
    const boneVal = nextPayload['bone'];
    if (typeof boneVal === 'string') {
      if (boneVal.endsWith('_L')) {
        nextPayload['bone'] = `${boneVal.slice(0, -2)}_R`;
      } else if (boneVal.endsWith('_R')) {
        nextPayload['bone'] = `${boneVal.slice(0, -2)}_L`;
      }
    }
    return {
      ...ev,
      payload: nextPayload,
    };
  });

  return {
    id: newId ?? `${clip.id}_Mirrored`,
    category: clip.category,
    fps: 60,
    totalFrames: clip.totalFrames,
    loop: clip.loop,
    tracks: mirroredTracks,
    events: mirroredEvents,
  };
}

/**
 * Compiles a sparse 60 FPS declarative CombatAnimationClip into hemisphere-aligned
 * unit quaternions using the locked Euler order per bone group.
 */
export function compileCombatClip(clip: CombatAnimationClip): CompiledCombatClip {
  const compiledTracks = new Map<JointBoneName, CompiledBoneKeyframe[]>();
  const scratchEuler = new THREE.Euler();

  for (const boneName of JOINT_BONE_NAMES) {
    const rawTrack = clip.tracks[boneName];
    if (!rawTrack || rawTrack.length === 0) {
      continue;
    }

    const sorted = [...rawTrack].sort((a, b) => a.frame - b.frame);
    const eulerOrder = BONE_EULER_ORDER[boneName];
    const compiled: CompiledBoneKeyframe[] = [];

    for (let i = 0; i < sorted.length; i++) {
      const kf = sorted[i];
      if (!kf) {
        continue;
      }
      const rot = kf.rotDeg ?? [0, 0, 0];
      scratchEuler.set(rot[0] * DEG2RAD, rot[1] * DEG2RAD, rot[2] * DEG2RAD, eulerOrder);
      const quat = new THREE.Quaternion().setFromEuler(scratchEuler).normalize();

      const prev = compiled[i - 1];
      if (prev && prev.quat.dot(quat) < 0) {
        quat.set(-quat.x, -quat.y, -quat.z, -quat.w);
      }

      const pos = kf.posOffset ?? [0, 0, 0];
      compiled.push({
        frame: kf.frame,
        quat,
        posOffset: new THREE.Vector3(pos[0], pos[1], pos[2]),
        stretchY: kf.stretchY ?? 1,
        easing: kf.easing ?? 'linear',
      });
    }

    compiledTracks.set(boneName, compiled);
  }

  return {
    id: clip.id,
    category: clip.category,
    totalFrames: clip.totalFrames,
    loop: clip.loop,
    tracks: compiledTracks,
    events: clip.events,
  };
}

/**
 * Computes volume-preserving stretch scale S = diag(1/sqrt(sy), sy, 1/sqrt(sy))
 * strictly for childless DEF_* leaf bones (0.00 deg shear).
 */
export function computeVolumePreservingStretch(
  stretchY: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const safeSy = Math.max(0.25, Math.min(stretchY, 3.0));
  const invSqrt = 1 / Math.sqrt(safeSy);
  return out.set(invSqrt, safeSy, invSqrt);
}

/**
 * Full Motor6D Runtime Pose Evaluator (Rule 02):
 * - Rest-Space Canonical Adapter (conjugates by parentWorldRestInv so Blender EditBone roll is invisible)
 * - Locked Euler orders (YZX spine/head, XYZ limbs)
 * - Volume-preserving stretch strictly on childless DEF_* leaves (JNT_* forced to unit scale)
 * - Motor6D posOffset detached reach
 * - Exact sagittal YZ-plane mirroring
 * - Snapshot-Pose Interrupt Blending (zero AnimationMixer.crossFadeTo)
 * - Alpha render interpolation for 120/144 Hz screens
 * - Second-Order Dynamics turn banking & Sakurai visual-only hitstop vibration
 */
export class CombatPoseEvaluator {
  private readonly rawClips = new Map<string, CombatAnimationClip>();
  private readonly clips = new Map<string, CompiledCombatClip>();
  private readonly mirroredClips = new Map<string, CompiledCombatClip>();

  private activeClip: CompiledCombatClip | null = null;
  private activeClipId: string | null = null;
  private currentFrame = 0;
  private lastEvaluatedFrame = -1;
  private lastEventFrame = -1;
  private finished = false;
  private inCancelWindow = false;

  private readonly snapshotPose: RigPoseSnapshot = new Map();
  private readonly prevPose: RigPoseSnapshot = new Map();
  private readonly currentPose: RigPoseSnapshot = new Map();
  private blendFramesTotal = 0;
  private blendFramesElapsed = 0;

  private readonly boundJoints = new Map<JointBoneName, BoundJointRestState>();

  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchInterpQuat = new THREE.Quaternion();
  private readonly scratchBankQuat = new THREE.Quaternion();
  private readonly scratchAdaptedQuat = new THREE.Quaternion();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchInterpPos = new THREE.Vector3();
  private readonly scratchScale = new THREE.Vector3();

  constructor() {
    for (const bone of JOINT_BONE_NAMES) {
      this.currentPose.set(bone, {
        quat: new THREE.Quaternion(),
        posOffset: new THREE.Vector3(),
        stretchY: 1,
      });
      this.prevPose.set(bone, {
        quat: new THREE.Quaternion(),
        posOffset: new THREE.Vector3(),
        stretchY: 1,
      });
      this.snapshotPose.set(bone, {
        quat: new THREE.Quaternion(),
        posOffset: new THREE.Vector3(),
        stretchY: 1,
      });
    }
  }

  public registerClip(clip: CombatAnimationClip): void {
    this.rawClips.set(clip.id, clip);
    this.clips.set(clip.id, compileCombatClip(clip));
    this.mirroredClips.set(clip.id, compileCombatClip(mirrorCombatClip(clip)));
  }

  public listClipIds(): string[] {
    return Array.from(this.clips.keys());
  }

  public getActiveClipId(): string | null {
    return this.activeClipId;
  }

  public getCurrentFrame(): number {
    return this.lastEvaluatedFrame >= 0 ? Math.floor(this.lastEvaluatedFrame) : Math.floor(this.currentFrame);
  }

  public isFinished(): boolean {
    return this.finished;
  }

  public isInCancelWindow(): boolean {
    return this.inCancelWindow;
  }

  /**
   * Binds a 36-bone fighter rig and captures its rest transforms & parentWorldRestInv
   * for the Rest-Space Canonical Adapter.
   */
  public bindRig(bones: ReadonlyMap<RigBoneName, THREE.Bone>): void {
    this.boundJoints.clear();

    const rootBone = bones.get('JNT_Root');
    rootBone?.updateMatrixWorld(true);

    for (const jointName of JOINT_BONE_NAMES) {
      const jointBone = bones.get(jointName);
      if (!jointBone) {
        continue;
      }

      const parentWorldRestQuat = new THREE.Quaternion();
      if (jointBone.parent) {
        jointBone.parent.getWorldQuaternion(parentWorldRestQuat);
      }

      const deformName = JOINT_TO_DEFORM_LEAF[jointName];
      const deformLeaf = deformName ? (bones.get(deformName) ?? null) : null;

      this.boundJoints.set(jointName, {
        jointBone,
        deformLeaf,
        localRestPos: jointBone.position.clone(),
        localRestQuat: jointBone.quaternion.clone(),
        parentWorldRestQuat,
        parentWorldRestInv: parentWorldRestQuat.clone().invert(),
      });
    }
  }

  /**
   * Snapshot-Pose Interrupt Blending: captures currPose, flushes open hitboxes,
   * resets to frame 0 of the target clip, and blends cleanly over blendFrames.
   */
  public playClip(clipId: string, config: InterruptBlendConfig): boolean {
    const nextClip = config.mirrored
      ? this.mirroredClips.get(clipId)
      : this.clips.get(clipId);
    if (!nextClip) {
      return false;
    }

    config.onFlushHitboxes?.();

    for (const bone of JOINT_BONE_NAMES) {
      const curr = this.currentPose.get(bone);
      const snap = this.snapshotPose.get(bone);
      if (curr && snap) {
        snap.quat.copy(curr.quat);
        snap.posOffset.copy(curr.posOffset);
        snap.stretchY = curr.stretchY;
      }
    }

    this.activeClip = nextClip;
    this.activeClipId = clipId;
    this.currentFrame = 0;
    this.lastEvaluatedFrame = -1;
    this.lastEventFrame = -1;
    this.finished = false;
    this.inCancelWindow = false;
    this.blendFramesTotal = Math.max(0, config.blendFrames);
    this.blendFramesElapsed = 0;
    return true;
  }

  /**
   * Deterministically seeks to an exact 60 FPS frame (zero blend, instant rig apply)
   * for Playwright contact sheets and animation debugging.
   */
  public seekFrame(clipId: string, frame: number, mirrored = false): boolean {
    const clip = mirrored ? this.mirroredClips.get(clipId) : this.clips.get(clipId);
    if (!clip) {
      return false;
    }
    this.activeClip = clip;
    this.activeClipId = clipId;
    this.blendFramesTotal = 0;
    this.blendFramesElapsed = 0;
    this.finished = false;
    const clampedFrame = Math.min(Math.max(frame, 0), Math.max(clip.totalFrames - 1, 0));
    this.currentFrame = clampedFrame;
    this.lastEvaluatedFrame = clampedFrame;
    this.lastEventFrame = clampedFrame;
    this.evaluateAtFrame(clampedFrame);
    this.copyCurrentToPrev();
    this.applyToRig(1, 0, 0, 'horizontal');
    return true;
  }

  /**
   * Steps one canonical 60 Hz simulation tick with optional playback speed scaling
   * (e.g. 0.74x for readable M1s, 0.68x for weighty Specials/Heavies) while firing
   * every CombatClipEvent deterministically once when crossed.
   */
  public stepFixedFrame(speedScale = 1): CombatClipEvent[] {
    if (!this.activeClip) {
      return [];
    }

    this.copyCurrentToPrev();
    const evaluatedFrame = this.currentFrame;
    this.lastEvaluatedFrame = evaluatedFrame;
    this.evaluateAtFrame(evaluatedFrame);

    const emittedEvents: CombatClipEvent[] = [];
    for (const ev of this.activeClip.events) {
      if (ev.frame > this.lastEventFrame && ev.frame <= evaluatedFrame + 1e-5) {
        if (ev.type === 'cancel_window') {
          this.inCancelWindow = true;
        }
        emittedEvents.push(ev);
      }
    }
    this.lastEventFrame = evaluatedFrame;

    if (this.blendFramesTotal > 0 && this.blendFramesElapsed < this.blendFramesTotal) {
      this.blendFramesElapsed++;
    }

    const step = Math.max(0.05, speedScale);
    if (this.activeClip.totalFrames > 0) {
      const lastFrameIdx = this.activeClip.totalFrames - 1;
      if (this.activeClip.loop) {
        const nextFrame = evaluatedFrame + step;
        if (nextFrame >= this.activeClip.totalFrames) {
          this.currentFrame = nextFrame % this.activeClip.totalFrames;
          this.lastEventFrame = -1;
          this.inCancelWindow = false;
        } else {
          this.currentFrame = nextFrame;
        }
      } else if (evaluatedFrame >= lastFrameIdx - 1e-4) {
        this.currentFrame = lastFrameIdx;
        this.finished = true;
      } else {
        const nextFrame = evaluatedFrame + step;
        if (nextFrame >= this.activeClip.totalFrames) {
          this.currentFrame = lastFrameIdx;
          this.finished = true;
        } else {
          this.currentFrame = Math.min(nextFrame, lastFrameIdx);
        }
      }
    }

    return emittedEvents;
  }

  /**
   * Applies interpolated pose (alpha in [0, 1]) to the bound 36-bone rig via the
   * Rest-Space Canonical Adapter, additive turn banking, volume-preserving DEF_* stretch,
   * and Sakurai visual-only hitstop vibration.
   */
  public applyToRig(
    alpha = 1,
    bankRollRad = 0,
    vibrationOffset = 0,
    vibrationAxis: VibrationAxis = 'horizontal',
  ): void {
    if (this.boundJoints.size === 0) {
      return;
    }

    const clampedAlpha = Math.min(Math.max(alpha, 0), 1);

    for (const boneName of JOINT_BONE_NAMES) {
      const bound = this.boundJoints.get(boneName);
      const prev = this.prevPose.get(boneName);
      const curr = this.currentPose.get(boneName);
      if (!bound || !prev || !curr) {
        continue;
      }

      geodesicSlerpExtrapolate(prev.quat, curr.quat, clampedAlpha, this.scratchInterpQuat);
      this.scratchInterpPos.lerpVectors(prev.posOffset, curr.posOffset, clampedAlpha);
      const interpStretchY = THREE.MathUtils.lerp(prev.stretchY, curr.stretchY, clampedAlpha);

      // Additive Second-Order Dynamics turn banking on spine & counter-roll on neck
      if (Math.abs(bankRollRad) > 1e-4) {
        const bankWeight =
          boneName === 'JNT_Root'
            ? TURN_BANK_WEIGHTS.JNT_Root
            : boneName === 'JNT_LowerTorso'
              ? TURN_BANK_WEIGHTS.JNT_LowerTorso
              : boneName === 'JNT_UpperTorso'
                ? TURN_BANK_WEIGHTS.JNT_UpperTorso
                : boneName === 'JNT_Neck'
                  ? TURN_BANK_WEIGHTS.JNT_Neck
                  : 0;
        if (bankWeight !== 0) {
          this.scratchBankQuat.setFromAxisAngle(AXIS_Z, bankRollRad * bankWeight);
          this.scratchInterpQuat.premultiply(this.scratchBankQuat).normalize();
        }
      }

      // Rest-Space Canonical Adapter:
      // q_local = parentWorldRestInv * q_canon * parentWorldRest * localRestQuat
      this.scratchAdaptedQuat
        .copy(bound.parentWorldRestInv)
        .multiply(this.scratchInterpQuat)
        .multiply(bound.parentWorldRestQuat)
        .multiply(bound.localRestQuat)
        .normalize();

      bound.jointBone.quaternion.copy(this.scratchAdaptedQuat);

      // Rotate canonical posOffset by parentWorldRestInv so EditBone roll never skews reach
      this.scratchInterpPos.applyQuaternion(bound.parentWorldRestInv);
      bound.jointBone.position.copy(bound.localRestPos).add(this.scratchInterpPos);

      // Sakurai visual-only hitstop vibration applied strictly to JNT_Root visual offset
      if (boneName === 'JNT_Root' && vibrationOffset !== 0) {
        if (vibrationAxis === 'vertical') {
          bound.jointBone.position.y += vibrationOffset;
        } else {
          bound.jointBone.position.x += vibrationOffset;
        }
      }

      // Rule 03: JNT_* bones MUST remain strict unit scale (1, 1, 1) at all times
      bound.jointBone.scale.set(1, 1, 1);

      // Rule 02: Volume-preserving stretch strictly on childless DEF_* leaf bone (0 deg shear)
      if (bound.deformLeaf) {
        computeVolumePreservingStretch(interpStretchY, this.scratchScale);
        bound.deformLeaf.scale.copy(this.scratchScale);
      }
    }
  }

  public getCurrentPose(): ReadonlyMap<JointBoneName, BonePoseSample> {
    return this.currentPose;
  }

  private copyCurrentToPrev(): void {
    for (const bone of JOINT_BONE_NAMES) {
      const curr = this.currentPose.get(bone);
      const prev = this.prevPose.get(bone);
      if (curr && prev) {
        prev.quat.copy(curr.quat);
        prev.posOffset.copy(curr.posOffset);
        prev.stretchY = curr.stretchY;
      }
    }
  }

  private evaluateAtFrame(frame: number): void {
    if (!this.activeClip) {
      return;
    }

    const blendAlpha =
      this.blendFramesTotal > 0
        ? Math.min((this.blendFramesElapsed + 1) / (this.blendFramesTotal + 1), 1)
        : 1;

    for (const bone of JOINT_BONE_NAMES) {
      const out = this.currentPose.get(bone);
      if (!out) {
        continue;
      }

      const track = this.activeClip.tracks.get(bone);
      if (!track || track.length === 0) {
        this.scratchQuat.identity();
        this.scratchPos.set(0, 0, 0);
        out.stretchY = 1;
      } else {
        this.sampleTrack(track, frame, this.scratchQuat, this.scratchPos, out);
      }

      if (blendAlpha < 1) {
        const snap = this.snapshotPose.get(bone);
        if (snap) {
          geodesicSlerpExtrapolate(snap.quat, this.scratchQuat, blendAlpha, out.quat);
          out.posOffset.lerpVectors(snap.posOffset, this.scratchPos, blendAlpha);
          out.stretchY = THREE.MathUtils.lerp(snap.stretchY, out.stretchY, blendAlpha);
          continue;
        }
      }

      out.quat.copy(this.scratchQuat);
      out.posOffset.copy(this.scratchPos);
    }
  }

  private sampleTrack(
    track: CompiledBoneKeyframe[],
    frame: number,
    outQuat: THREE.Quaternion,
    outPos: THREE.Vector3,
    outSample: BonePoseSample,
  ): void {
    const first = track[0];
    const last = track[track.length - 1];
    if (!first || !last) {
      outQuat.identity();
      outPos.set(0, 0, 0);
      outSample.stretchY = 1;
      return;
    }

    if (frame <= first.frame) {
      outQuat.copy(first.quat);
      outPos.copy(first.posOffset);
      outSample.stretchY = first.stretchY;
      return;
    }

    if (frame >= last.frame) {
      outQuat.copy(last.quat);
      outPos.copy(last.posOffset);
      outSample.stretchY = last.stretchY;
      return;
    }

    for (let i = 0; i < track.length - 1; i++) {
      const a = track[i];
      const b = track[i + 1];
      if (!a || !b || frame > b.frame) {
        continue;
      }
      const span = Math.max(b.frame - a.frame, 1e-4);
      const linearT = (frame - a.frame) / span;
      const easedT = evaluateEasing(linearT, a.easing);
      geodesicSlerpExtrapolate(a.quat, b.quat, easedT, outQuat);
      outPos.lerpVectors(a.posOffset, b.posOffset, easedT);
      outSample.stretchY = THREE.MathUtils.lerp(a.stretchY, b.stretchY, easedT);
      return;
    }
  }
}

export { CombatPoseEvaluator as Motor6DCombatEvaluator };
