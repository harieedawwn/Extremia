import * as THREE from 'three';

export const TURN_BANK_GAIN = 0.65;
export const TURN_BANK_MAX_RAD = THREE.MathUtils.degToRad(35);

/**
 * Rule 02 centripetal turn-banking distribution across the axial spine chain.
 * Neck counter-rolls -50% so the fighter's head stays level and gaze-locked.
 */
export const TURN_BANK_WEIGHTS = {
  JNT_Root: 0.4,
  JNT_LowerTorso: 0.35,
  JNT_UpperTorso: 0.25,
  JNT_Neck: -0.5,
} as const;

/**
 * Second-Order Dynamics turn-banking solver for anime sprint locomotion:
 * y'' = (x + k3 * x' - y - k1 * y') / k2
 * Driven by angular yaw velocity omegaY (rad/s) with k_bank = 0.65 and clamp +/-35 deg.
 */
export class TurnBankingController {
  private readonly k1: number;
  private readonly k2: number;
  private readonly k3: number;

  private prevTarget = 0;
  private currentBankRad = 0;
  private currentBankVel = 0;

  constructor(frequencyHz = 2.6, damping = 0.72, response = 0.45) {
    const twoPiF = 2 * Math.PI * frequencyHz;
    this.k1 = damping / (Math.PI * frequencyHz);
    this.k2 = 1 / (twoPiF * twoPiF);
    this.k3 = (response * damping) / twoPiF;
  }

  public step(omegaYRadPerSec: number, dtSec: number): number {
    const safeDt = Math.max(dtSec, 1e-4);
    const targetBank = THREE.MathUtils.clamp(
      omegaYRadPerSec * TURN_BANK_GAIN,
      -TURN_BANK_MAX_RAD,
      TURN_BANK_MAX_RAD,
    );

    const targetVel = (targetBank - this.prevTarget) / safeDt;
    this.prevTarget = targetBank;

    // Stability clamp on k2 so fixed/variable dt never diverges
    const k2Stable = Math.max(
      this.k2,
      (safeDt * safeDt) * 0.5 + (safeDt * this.k1) * 0.5,
      safeDt * this.k1,
    );

    this.currentBankRad += safeDt * this.currentBankVel;
    this.currentBankVel +=
      (safeDt *
        (targetBank + this.k3 * targetVel - this.currentBankRad - this.k1 * this.currentBankVel)) /
      k2Stable;

    this.currentBankRad = THREE.MathUtils.clamp(
      this.currentBankRad,
      -TURN_BANK_MAX_RAD,
      TURN_BANK_MAX_RAD,
    );
    return this.currentBankRad;
  }

  public getBankRad(): number {
    return this.currentBankRad;
  }

  public reset(): void {
    this.prevTarget = 0;
    this.currentBankRad = 0;
    this.currentBankVel = 0;
  }
}
