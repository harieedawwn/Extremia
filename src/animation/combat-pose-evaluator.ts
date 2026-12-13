import * as THREE from 'three';
import { evaluateEasing, geodesicSlerpExtrapolate } from './bezier-slerp.ts';
import {
  BONE_EULER_ORDER,
  JOINT_BONE_NAMES,
  type CombatAnimationClip,
  type CompiledBoneKeyframe,
  type CompiledCombatClip,
  type JointBoneName,
} from './motor6d-combat-schema.ts';

const DEG2RAD = Math.PI / 180;

export interface BonePoseSample {
  quat: THREE.Quaternion;
  posOffset: THREE.Vector3;
  stretchY: number;
}

export type RigPoseSnapshot = Map<JointBoneName, BonePoseSample>;

export interface InterruptBlendConfig {
  /** Blend frames: 1-2f M1/dash cancel, 0-1f hitstun/guard crush, 6-8f locomotion. */
  blendFrames: number;
  onFlushHitboxes?: () => void;
}

export interface AnimDebugHandle {
  seekFrame: (clipId: string, frame: number) => boolean;
  listClipIds: () => string[];
}

declare global {
  interface Window {
    __animDebug?: AnimDebugHandle;
  }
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
export function computeVolumePreservingStretch(stretchY: number, out: THREE.Vector3): THREE.Vector3 {
  const safeSy = Math.max(0.25, Math.min(stretchY, 3.0));
  const invSqrt = 1 / Math.sqrt(safeSy);
  return out.set(invSqrt, safeSy, invSqrt);
}

/**
 * Motor6D Runtime Pose Evaluator with Snapshot-Pose Interrupt Blending
 * (never uses THREE.AnimationMixer.crossFadeTo()).
 */
export class CombatPoseEvaluator {
  private readonly clips = new Map<string, CompiledCombatClip>();
  private activeClip: CompiledCombatClip | null = null;
  private currentFrame = 0;

  private readonly snapshotPose: RigPoseSnapshot = new Map();
  private readonly currentPose: RigPoseSnapshot = new Map();
  private blendFramesTotal = 0;
  private blendFramesElapsed = 0;

  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchPos = new THREE.Vector3();

  constructor() {
    for (const bone of JOINT_BONE_NAMES) {
      this.currentPose.set(bone, {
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
    this.clips.set(clip.id, compileCombatClip(clip));
  }

  public listClipIds(): string[] {
    return Array.from(this.clips.keys());
  }

  /**
   * Snapshot-Pose Interrupt Blending: captures currPose, flushes open hitboxes,
   * resets to frame 0 of the target clip, and blends cleanly over blendFrames.
   */
  public playClip(clipId: string, config: InterruptBlendConfig): boolean {
    const nextClip = this.clips.get(clipId);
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
    this.currentFrame = 0;
    this.blendFramesTotal = Math.max(0, config.blendFrames);
    this.blendFramesElapsed = 0;
    return true;
  }

  public seekFrame(clipId: string, frame: number): boolean {
    const clip = this.clips.get(clipId);
    if (!clip) {
      return false;
    }
    this.activeClip = clip;
    this.blendFramesTotal = 0;
    this.blendFramesElapsed = 0;
    this.currentFrame = Math.min(Math.max(frame, 0), Math.max(clip.totalFrames - 1, 0));
    this.evaluateAtFrame(this.currentFrame);
    return true;
  }

  public stepFixedFrame(): void {
    if (!this.activeClip) {
      return;
    }

    this.evaluateAtFrame(this.currentFrame);

    if (this.blendFramesTotal > 0 && this.blendFramesElapsed < this.blendFramesTotal) {
      this.blendFramesElapsed++;
    }

    if (this.activeClip.totalFrames > 0) {
      this.currentFrame++;
      if (this.currentFrame >= this.activeClip.totalFrames) {
        this.currentFrame = this.activeClip.loop
          ? this.currentFrame % this.activeClip.totalFrames
          : this.activeClip.totalFrames - 1;
      }
    }
  }

  public getCurrentPose(): ReadonlyMap<JointBoneName, BonePoseSample> {
    return this.currentPose;
  }

  private evaluateAtFrame(frame: number): void {
    if (!this.activeClip) {
      return;
    }

    const blendAlpha =
      this.blendFramesTotal > 0
        ? Math.min(this.blendFramesElapsed / this.blendFramesTotal, 1)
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
