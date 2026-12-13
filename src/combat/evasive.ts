import { EVASIVE_COOLDOWN_SEC, type CombatFighterState } from './types.ts';

/**
 * Evasive / Ragdoll Cancel controller:
 * Allows blinking free during LAUNCHED or RAGDOLL states on a 20 s cooldown.
 */
export class EvasiveController {
  private cooldownRemainingSec = 0;

  public tick(dtSec: number, infiniteCooldown = false): void {
    if (infiniteCooldown) {
      this.cooldownRemainingSec = 0;
      return;
    }
    if (this.cooldownRemainingSec > 0) {
      this.cooldownRemainingSec = Math.max(0, this.cooldownRemainingSec - dtSec);
    }
  }

  public canTrigger(state: CombatFighterState): boolean {
    return (state === 'LAUNCHED' || state === 'RAGDOLL') && this.cooldownRemainingSec <= 0;
  }

  public tryTrigger(state: CombatFighterState, infiniteCooldown = false): boolean {
    if (!this.canTrigger(state)) {
      return false;
    }
    this.cooldownRemainingSec = infiniteCooldown ? 0 : EVASIVE_COOLDOWN_SEC;
    return true;
  }

  public getCooldownRemainingSec(): number {
    return this.cooldownRemainingSec;
  }

  public getCooldownProgress(): number {
    return 1 - this.cooldownRemainingSec / EVASIVE_COOLDOWN_SEC;
  }

  public reset(): void {
    this.cooldownRemainingSec = 0;
  }
}
