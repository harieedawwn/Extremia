import { MAX_HITSTOP_MS } from './types.ts';

export type VibrationAxis = 'horizontal' | 'vertical';

export interface HitstopStepResult {
  active: boolean;
  simDt: number;
  vfxDt: number;
  vibrationOffset: number;
  vibrationAxis: VibrationAxis;
}

/**
 * Dual-Clock Hitstop controller:
 * - Freezes combat simulation (simDt = 0) up to MAX_HITSTOP_MS (140 ms).
 * - Keeps VFX running at 0.25x speed (vfxDt = 0.25 * fixedDt).
 * - Visual-only fighter vibration: horizontal when grounded, vertical when airborne.
 */
export class HitstopController {
  private remainingMs = 0;
  private elapsedMs = 0;
  private vibrationAxis: VibrationAxis = 'horizontal';

  public trigger(durationMs: number, isDefenderAirborne: boolean): void {
    const clamped = Math.min(Math.max(durationMs, 0), MAX_HITSTOP_MS);
    if (clamped > this.remainingMs) {
      this.remainingMs = clamped;
      this.elapsedMs = 0;
      this.vibrationAxis = isDefenderAirborne ? 'vertical' : 'horizontal';
    }
  }

  public step(fixedDt: number): HitstopStepResult {
    if (this.remainingMs <= 0) {
      return {
        active: false,
        simDt: fixedDt,
        vfxDt: fixedDt,
        vibrationOffset: 0,
        vibrationAxis: this.vibrationAxis,
      };
    }

    const dtMs = fixedDt * 1000;
    this.remainingMs = Math.max(0, this.remainingMs - dtMs);
    this.elapsedMs += dtMs;

    const sign = Math.floor(this.elapsedMs / 16) % 2 === 0 ? 1 : -1;
    const vibrationOffset = sign * 0.045;

    return {
      active: true,
      simDt: 0,
      vfxDt: fixedDt * 0.25,
      vibrationOffset,
      vibrationAxis: this.vibrationAxis,
    };
  }

  public isActive(): boolean {
    return this.remainingMs > 0;
  }

  public reset(): void {
    this.remainingMs = 0;
    this.elapsedMs = 0;
  }
}
