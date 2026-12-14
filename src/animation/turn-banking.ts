export const TURN_BANK_GAIN = 0;
export const TURN_BANK_MAX_RAD = 0;

/**
 * Axial spine turn-banking weights (kept for API compatibility; maxRoll = 0 locks upright posture).
 */
export const TURN_BANK_WEIGHTS = {
  JNT_Root: 0,
  JNT_LowerTorso: 0,
  JNT_UpperTorso: 0,
  JNT_Neck: 0,
} as const;

/**
 * Upright locomotion turn controller:
 * Lateral roll/banking is strictly disabled (maxRoll = 0) so the fighter's spine
 * remains rock-solid vertical on the Y-axis during walking, jogging, strafing, and turning.
 */
export class TurnBankingController {
  private currentBankRad = 0;

  constructor(_frequencyHz = 2.6, _damping = 0.72, _response = 0.45) {
    this.currentBankRad = 0;
  }

  public step(_omegaYRadPerSec: number, _dtSec: number): number {
    this.currentBankRad = 0;
    return 0;
  }

  public getBankRad(): number {
    return this.currentBankRad;
  }

  public reset(): void {
    this.currentBankRad = 0;
  }
}
