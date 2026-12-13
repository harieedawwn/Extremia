import * as THREE from 'three';
import type { CubicBezierTuple, EasingPreset, EasingSpec } from './motor6d-combat-schema.ts';

export const EASING_PRESETS: Record<Exclude<EasingPreset, 'step'>, CubicBezierTuple> = {
  linear: [0, 0, 1, 1],
  animeSnap: [0.05, 0.95, 0.15, 1.0],
  easeInBack: [0.36, 0.0, 0.66, -0.56],
  easeOutBack: [0.34, 1.56, 0.64, 1.0],
  heavyRecoil: [0.12, 0.88, 0.25, 1.0],
};

function sampleCubic(a: number, b: number, t: number): number {
  const inv = 1 - t;
  return 3 * inv * inv * t * a + 3 * inv * t * t * b + t * t * t;
}

function sampleCubicDerivative(a: number, b: number, t: number): number {
  const inv = 1 - t;
  return 3 * inv * inv * a + 6 * inv * t * (b - a) + 3 * t * t * (1 - b);
}

/**
 * Solves cubic-bezier(x1, y1, x2, y2) for y(t) using Newton-Raphson with bisection fallback.
 * Preserves overshoot values (y < 0 or y > 1) required by easeInBack / easeOutBack.
 */
export function evaluateCubicBezier(x: number, control: CubicBezierTuple): number {
  const clampedX = Math.min(Math.max(x, 0), 1);
  if (clampedX <= 0) {
    return 0;
  }
  if (clampedX >= 1) {
    return 1;
  }

  const [x1, y1, x2, y2] = control;
  if (x1 === y1 && x2 === y2) {
    return clampedX;
  }

  let u = clampedX;
  for (let i = 0; i < 6; i++) {
    const err = sampleCubic(x1, x2, u) - clampedX;
    if (Math.abs(err) < 1e-6) {
      return sampleCubic(y1, y2, u);
    }
    const deriv = sampleCubicDerivative(x1, x2, u);
    if (Math.abs(deriv) < 1e-6) {
      break;
    }
    u = Math.min(Math.max(u - err / deriv, 0), 1);
  }

  let lo = 0;
  let hi = 1;
  u = clampedX;
  for (let i = 0; i < 12; i++) {
    const val = sampleCubic(x1, x2, u);
    if (Math.abs(val - clampedX) < 1e-6) {
      break;
    }
    if (val < clampedX) {
      lo = u;
    } else {
      hi = u;
    }
    u = 0.5 * (lo + hi);
  }

  return sampleCubic(y1, y2, u);
}

export function evaluateEasing(t: number, spec: EasingSpec = 'linear'): number {
  if (spec === 'step') {
    return t >= 1 ? 1 : 0;
  }
  const control = typeof spec === 'string' ? EASING_PRESETS[spec] : spec;
  return evaluateCubicBezier(t, control);
}

/**
 * Shortest-path hemisphere-aligned Geodesic Quaternion SLERP with extrapolation support
 * (t < 0 or t > 1) for anime overshoot curves such as easeInBack / easeOutBack.
 */
export function geodesicSlerpExtrapolate(
  q0: THREE.Quaternion,
  q1: THREE.Quaternion,
  t: number,
  out: THREE.Quaternion,
): THREE.Quaternion {
  let q1x = q1.x;
  let q1y = q1.y;
  let q1z = q1.z;
  let q1w = q1.w;

  let dot = q0.x * q1x + q0.y * q1y + q0.z * q1z + q0.w * q1w;
  if (dot < 0) {
    dot = -dot;
    q1x = -q1x;
    q1y = -q1y;
    q1z = -q1z;
    q1w = -q1w;
  }

  const clampedDot = Math.min(dot, 1);
  if (clampedDot > 0.99995) {
    out.set(
      q0.x + (q1x - q0.x) * t,
      q0.y + (q1y - q0.y) * t,
      q0.z + (q1z - q0.z) * t,
      q0.w + (q1w - q0.w) * t,
    );
    return out.normalize();
  }

  const theta = Math.acos(clampedDot);
  const sinTheta = Math.sin(theta);
  const w0 = Math.sin((1 - t) * theta) / sinTheta;
  const w1 = Math.sin(t * theta) / sinTheta;

  out.set(
    q0.x * w0 + q1x * w1,
    q0.y * w0 + q1y * w1,
    q0.z * w0 + q1z * w1,
    q0.w * w0 + q1w * w1,
  );
  return out.normalize();
}

export { geodesicSlerpExtrapolate as slerpExtrapolate };

