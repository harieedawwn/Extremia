import * as THREE from 'three';
import { COMBAT_ANIMATION_CLIPS } from '../src/animation/clips/index.ts';
import { CombatPoseEvaluator } from '../src/animation/combat-pose-evaluator.ts';
import {
  JOINT_BONE_NAMES,
  type CombatAnimationClip,
  type JointBoneName,
} from '../src/animation/motor6d-combat-schema.ts';
import {
  FOOT_SOLE_OFFSET_Y,
  buildCanonicalBoneHierarchy,
} from '../src/animation/rig-rest-layout.ts';

const VALID_JOINTS = new Set<string>(JOINT_BONE_NAMES);
const RAD2DEG = 180 / Math.PI;

const MIN_FLOOR_CLEARANCE_M = -0.02;
const MAX_GAZE_YAW_DEG = 20;
const MIN_X_FACTOR_DEG = 25;
const MIN_REACH_EXPANSION_PCT = 25;

interface LintIssue {
  clipId: string;
  severity: 'error' | 'warning';
  message: string;
}

interface ClipFkMetrics {
  minFootY: number;
  maxGazeYawDeg: number;
  peakXFactorDeg: number;
  peakReachExpansionPct: number;
  activeHitboxSummary: string;
}

function normalizeAngleDeg(deg: number): number {
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

function getWorldForwardYawDeg(bone: THREE.Bone, scratchQuat: THREE.Quaternion, scratchVec: THREE.Vector3): number {
  bone.getWorldQuaternion(scratchQuat);
  scratchVec.set(0, 0, 1).applyQuaternion(scratchQuat);
  return Math.atan2(scratchVec.x, scratchVec.z) * RAD2DEG;
}

/**
 * Deterministic Pure-FK Kinematic Linter (Rule 02 Zero-Token Gate):
 * 1. Validates 60 FPS schema, valid JNT_* bone names, strictly increasing frames, and 1-4f hitbox windows.
 * 2. Evaluates every frame on a headless 36-bone canonical FK skeleton and checks:
 *    - Unit scale integrity on all 21 JNT_* bones
 *    - Floor clearance (both foot soles y >= -0.02m)
 *    - Gaze lock (head world forward within +/-20 deg of +Z)
 *    - Hip-shoulder X-factor >= 25 deg on attack clips (m1/heavy/special)
 *    - Arm reach expansion >= 25% on attack clips (m1/heavy/special)
 */
function lintClip(clip: CombatAnimationClip): { issues: LintIssue[]; metrics: ClipFkMetrics } {
  const issues: LintIssue[] = [];

  if (clip.fps !== 60) {
    issues.push({
      clipId: clip.id,
      severity: 'error',
      message: `Clip fps must be 60, got ${String(clip.fps)}.`,
    });
  }

  if (clip.totalFrames <= 0) {
    issues.push({
      clipId: clip.id,
      severity: 'error',
      message: `totalFrames must be > 0, got ${clip.totalFrames}.`,
    });
  }

  for (const [boneName, keyframes] of Object.entries(clip.tracks)) {
    if (!VALID_JOINTS.has(boneName)) {
      issues.push({
        clipId: clip.id,
        severity: 'error',
        message: `Unknown joint bone '${boneName}' in track.`,
      });
      continue;
    }

    if (!keyframes) {
      continue;
    }

    let prevFrame = -1;
    for (const kf of keyframes) {
      if (kf.frame < 0 || kf.frame >= clip.totalFrames) {
        issues.push({
          clipId: clip.id,
          severity: 'error',
          message: `Track '${boneName as JointBoneName}' has out-of-range frame ${kf.frame}.`,
        });
      }
      if (kf.frame <= prevFrame) {
        issues.push({
          clipId: clip.id,
          severity: 'error',
          message: `Track '${boneName as JointBoneName}' keyframes must strictly increase in frame order.`,
        });
      }
      prevFrame = kf.frame;
    }
  }

  // Validate active hitbox windows (1-4f per Rule 02)
  const openHitboxes = new Map<string, number>();
  const hitboxDurations: string[] = [];
  const sortedEvents = [...clip.events].sort((a, b) => a.frame - b.frame);
  for (const ev of sortedEvents) {
    if (ev.frame < 0 || ev.frame >= clip.totalFrames) {
      issues.push({
        clipId: clip.id,
        severity: 'error',
        message: `Event '${ev.type}' at frame ${ev.frame} is outside [0, ${clip.totalFrames - 1}].`,
      });
    }

    const key = ev.id ?? 'default';
    if (ev.type === 'hitbox_on') {
      openHitboxes.set(key, ev.frame);
    } else if (ev.type === 'hitbox_off') {
      const startFrame = openHitboxes.get(key);
      if (startFrame === undefined) {
        issues.push({
          clipId: clip.id,
          severity: 'error',
          message: `hitbox_off('${key}') at frame ${ev.frame} has no matching hitbox_on.`,
        });
      } else {
        const duration = ev.frame - startFrame;
        hitboxDurations.push(`${duration}f`);
        if (duration < 1 || duration > 4) {
          issues.push({
            clipId: clip.id,
            severity: 'error',
            message: `Hitbox '${key}' active duration is ${duration}f (contract requires 1-4f).`,
          });
        }
        openHitboxes.delete(key);
      }
    }
  }

  for (const [key, startFrame] of openHitboxes) {
    issues.push({
      clipId: clip.id,
      severity: 'error',
      message: `Unclosed hitbox_on('${key}') opened at frame ${startFrame}.`,
    });
  }

  // Pure-FK headless skeleton evaluation across every frame
  const rig = buildCanonicalBoneHierarchy();
  const evaluator = new CombatPoseEvaluator();
  evaluator.bindRig(rig.boneMap);
  evaluator.registerClip(clip);

  const footL = rig.boneMap.get('JNT_Foot_L')!;
  const footR = rig.boneMap.get('JNT_Foot_R')!;
  const head = rig.boneMap.get('JNT_Head')!;
  const lowerTorso = rig.boneMap.get('JNT_LowerTorso')!;
  const upperTorso = rig.boneMap.get('JNT_UpperTorso')!;
  const upperArmL = rig.boneMap.get('JNT_UpperArm_L')!;
  const handL = rig.boneMap.get('JNT_Hand_L')!;
  const upperArmR = rig.boneMap.get('JNT_UpperArm_R')!;
  const handR = rig.boneMap.get('JNT_Hand_R')!;

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const qScratch = new THREE.Quaternion();
  const vScratch = new THREE.Vector3();

  // Measure canonical rest arm length (shoulder-to-wrist)
  rig.rootBone.updateMatrixWorld(true);
  upperArmL.getWorldPosition(pA);
  handL.getWorldPosition(pB);
  const restArmLength = pA.distanceTo(pB);

  let minFootY = Number.POSITIVE_INFINITY;
  let minFootFrame = 0;
  let maxGazeYawDeg = 0;
  let maxGazeFrame = 0;
  let peakXFactorDeg = 0;
  let peakReachExpansionPct = 0;

  for (let frame = 0; frame < clip.totalFrames; frame++) {
    evaluator.seekFrame(clip.id, frame);
    rig.rootBone.updateMatrixWorld(true);

    // Check JNT_* strict unit scale (1, 1, 1)
    for (const jName of JOINT_BONE_NAMES) {
      const b = rig.boneMap.get(jName);
      if (
        b &&
        (Math.abs(b.scale.x - 1) > 1e-4 ||
          Math.abs(b.scale.y - 1) > 1e-4 ||
          Math.abs(b.scale.z - 1) > 1e-4)
      ) {
        issues.push({
          clipId: clip.id,
          severity: 'error',
          message: `Frame ${frame}: '${jName}' mutated from strict unit scale (1,1,1).`,
        });
      }
    }

    // Check grounded foot sole clearance (both feet >= -0.02m)
    const soleL = pA.set(0, FOOT_SOLE_OFFSET_Y, 0.02).applyMatrix4(footL.matrixWorld).y;
    const soleR = pB.set(0, FOOT_SOLE_OFFSET_Y, 0.02).applyMatrix4(footR.matrixWorld).y;
    const frameMinFootY = Math.min(soleL, soleR);
    if (frameMinFootY < minFootY) {
      minFootY = frameMinFootY;
      minFootFrame = frame;
    }

    // Check gaze lock (head world forward within +/-20 deg of +Z)
    const headYaw = Math.abs(getWorldForwardYawDeg(head, qScratch, vScratch));
    if (headYaw > maxGazeYawDeg) {
      maxGazeYawDeg = headYaw;
      maxGazeFrame = frame;
    }

    // Check hip-shoulder X-factor (relative yaw separation between lower & upper torso)
    const hipYaw = getWorldForwardYawDeg(lowerTorso, qScratch, vScratch);
    const chestYaw = getWorldForwardYawDeg(upperTorso, qScratch, vScratch);
    const xFactor = Math.abs(normalizeAngleDeg(chestYaw - hipYaw));
    if (xFactor > peakXFactorDeg) {
      peakXFactorDeg = xFactor;
    }

    // Check arm reach expansion (hand distance from shoulder vs rest arm length)
    upperArmL.getWorldPosition(pA);
    handL.getWorldPosition(pB);
    const distL = pA.distanceTo(pB);

    upperArmR.getWorldPosition(pA);
    handR.getWorldPosition(pB);
    const distR = pA.distanceTo(pB);

    const maxArmDist = Math.max(distL, distR);
    const expansionPct = ((maxArmDist - restArmLength) / Math.max(restArmLength, 1e-4)) * 100;
    if (expansionPct > peakReachExpansionPct) {
      peakReachExpansionPct = expansionPct;
    }
  }

  if (minFootY < MIN_FLOOR_CLEARANCE_M) {
    issues.push({
      clipId: clip.id,
      severity: 'error',
      message: `Floor penetration at frame ${minFootFrame}: foot sole y = ${minFootY.toFixed(3)}m (< ${MIN_FLOOR_CLEARANCE_M}m).`,
    });
  }

  if (maxGazeYawDeg > MAX_GAZE_YAW_DEG) {
    issues.push({
      clipId: clip.id,
      severity: 'error',
      message: `Gaze lock broken at frame ${maxGazeFrame}: head yaw ${maxGazeYawDeg.toFixed(1)} deg (> +/-${MAX_GAZE_YAW_DEG} deg).`,
    });
  }

  const isStrikeClip =
    clip.category === 'm1' || clip.category === 'heavy' || clip.category === 'special';
  if (isStrikeClip) {
    if (peakXFactorDeg < MIN_X_FACTOR_DEG) {
      issues.push({
        clipId: clip.id,
        severity: 'error',
        message: `Insufficient hip-shoulder X-factor: peak ${peakXFactorDeg.toFixed(1)} deg (< ${MIN_X_FACTOR_DEG} deg).`,
      });
    }
    if (peakReachExpansionPct < MIN_REACH_EXPANSION_PCT) {
      issues.push({
        clipId: clip.id,
        severity: 'error',
        message: `Insufficient strike reach expansion: peak +${peakReachExpansionPct.toFixed(1)}% (< +${MIN_REACH_EXPANSION_PCT}%).`,
      });
    }
  }

  return {
    issues,
    metrics: {
      minFootY,
      maxGazeYawDeg,
      peakXFactorDeg,
      peakReachExpansionPct,
      activeHitboxSummary: hitboxDurations.length > 0 ? hitboxDurations.join(', ') : 'none',
    },
  };
}

function main(): void {
  if (COMBAT_ANIMATION_CLIPS.length === 0) {
    console.error('lint:anim failed: 0 combat clips registered.');
    process.exitCode = 1;
    return;
  }

  const allIssues: LintIssue[] = [];
  console.log('Pure-FK Kinematic Linter Report (60 FPS canonical rig):');

  for (const clip of COMBAT_ANIMATION_CLIPS) {
    const { issues, metrics } = lintClip(clip);
    allIssues.push(...issues);
    console.log(
      `  - ${clip.id.padEnd(16)} | ${String(clip.totalFrames).padStart(2)}f | ` +
        `X-Factor: ${metrics.peakXFactorDeg.toFixed(1).padStart(4)} deg | ` +
        `Reach: +${metrics.peakReachExpansionPct.toFixed(1).padStart(4)}% | ` +
        `MinFootY: ${metrics.minFootY.toFixed(3)}m | ` +
        `MaxGaze: ${metrics.maxGazeYawDeg.toFixed(1).padStart(4)} deg | ` +
        `Hitbox: ${metrics.activeHitboxSummary}`,
    );
  }

  const errors = allIssues.filter((i) => i.severity === 'error');
  for (const issue of allIssues) {
    const stream = issue.severity === 'error' ? console.error : console.warn;
    stream(`[${issue.severity.toUpperCase()}] ${issue.clipId}: ${issue.message}`);
  }

  if (errors.length > 0) {
    console.error(`lint:anim failed with ${errors.length} error(s).`);
    process.exitCode = 1;
    return;
  }

  console.log(`lint:anim passed (${COMBAT_ANIMATION_CLIPS.length} clip(s) FK-verified).`);
}

main();
