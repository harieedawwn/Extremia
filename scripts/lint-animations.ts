import { COMBAT_ANIMATION_CLIPS } from '../src/animation/clips/index.ts';
import {
  JOINT_BONE_NAMES,
  type CombatAnimationClip,
  type JointBoneName,
} from '../src/animation/motor6d-combat-schema.ts';

const VALID_JOINTS = new Set<string>(JOINT_BONE_NAMES);

interface LintIssue {
  clipId: string;
  severity: 'error' | 'warning';
  message: string;
}

/**
 * Deterministic FK Kinematic Linter (Rule 02 Zero-Token Gate):
 * - Validates canonical 60 FPS schema, valid JNT_* bone names, and frame bounds.
 * - Verifies active hitbox durations (1-4 frames per hitbox window).
 * - Milestone 3 extends FK kinematics checks: hip-shoulder X-factor >= 25 deg on
 *   medium/heavy, reach expansion >= 25%, grounded foot y >= -0.02 m, gaze lock +/-20 deg.
 */
function lintClip(clip: CombatAnimationClip): LintIssue[] {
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
  const sortedEvents = [...clip.events].sort((a, b) => a.frame - b.frame);
  for (const ev of sortedEvents) {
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

  return issues;
}

function main(): void {
  if (COMBAT_ANIMATION_CLIPS.length === 0) {
    console.log(
      'lint:anim passed (0 combat clips registered yet; awaiting Milestone 3 clips in src/animation/clips/).',
    );
    return;
  }

  const allIssues: LintIssue[] = [];
  for (const clip of COMBAT_ANIMATION_CLIPS) {
    allIssues.push(...lintClip(clip));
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

  console.log(`lint:anim passed (${COMBAT_ANIMATION_CLIPS.length} clip(s) verified).`);
}

main();
