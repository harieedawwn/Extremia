import type * as THREE from 'three';
import type { BotDifficulty } from '../core/game-state.ts';
import type { CombatAction } from '../input/types.ts';
import type { CombatFighterState } from './types.ts';

export type TrainingDummyMode = 'stand' | 'block' | 'counter';

export interface BotObservation {
  botPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  botState: CombatFighterState;
  targetState: CombatFighterState;
  botHp: number;
  botGuard: number;
  botAwakening: number;
  botAwakened: boolean;
  botComboStep: number;
  botCanCancel: boolean;
  botEvasiveReady: boolean;
  botDashReady: boolean;
  specialCount: number;
  specialReady: readonly boolean[];
  targetAttacking: boolean;
  targetInRecovery: boolean;
  justBlockedOrHit: boolean;
}

export interface BotDecision {
  moveX: number;
  moveZ: number;
  holdingBlock: boolean;
  action: CombatAction | null;
}

const SPECIAL_ACTION_LIST: readonly CombatAction[] = [
  'special_1',
  'special_2',
  'special_3',
  'special_4',
  'special_5',
];

/**
 * 3-Tier Bot AI & Training Dummy Brain (Milestone 4):
 * - EASY: Passive spacing, slow reactions, occasional M1s and blocks.
 * - NORMAL: Active approaches, M1 combos, dashes, blocks, and occasional specials.
 * - HARD: Reads spacing, punishes whiffs, attempts 4-frame parries, uses Evasive Cancel
 *         out of combos, chains Teleport Specials, and triggers Awakening.
 */
export class BotAiController {
  private thinkTimer = 0.25;
  private blockHoldTimer = 0;
  private strafeDir = 1;
  private strafeTimer = 1.2;
  private counterPending = false;
  private counterDelay = 0;

  private readonly decision: BotDecision = {
    moveX: 0,
    moveZ: 0,
    holdingBlock: false,
    action: null,
  };

  public reset(): void {
    this.thinkTimer = 0.25;
    this.blockHoldTimer = 0;
    this.strafeDir = 1;
    this.strafeTimer = 1.0;
    this.counterPending = false;
    this.counterDelay = 0;
  }

  public stepTrainingDummy(
    dt: number,
    mode: TrainingDummyMode,
    obs: BotObservation,
  ): Readonly<BotDecision> {
    this.decision.moveX = 0;
    this.decision.moveZ = 0;
    this.decision.holdingBlock = false;
    this.decision.action = null;

    if (mode === 'stand') {
      return this.decision;
    }

    if (mode === 'block') {
      this.decision.holdingBlock = true;
      if (obs.botState === 'IDLE' || obs.botState === 'MOVE') {
        this.decision.action = 'block';
      }
      return this.decision;
    }

    // mode === 'counter'
    if (obs.justBlockedOrHit) {
      this.counterPending = true;
      this.counterDelay = 0.08;
    }

    if (this.counterPending) {
      this.counterDelay -= dt;
      if (
        this.counterDelay <= 0 &&
        (obs.botState === 'IDLE' || obs.botState === 'MOVE' || obs.botState === 'BLOCK')
      ) {
        this.counterPending = false;
        const dx = obs.targetPos.x - obs.botPos.x;
        const dz = obs.targetPos.z - obs.botPos.z;
        const dist = Math.hypot(dx, dz);
        this.decision.action = dist < 2.6 ? 'm1' : 'special_1';
        return this.decision;
      }
    }

    // Auto-block incoming close attacks while waiting to counter
    const dist = obs.botPos.distanceTo(obs.targetPos);
    if (obs.targetAttacking && dist < 3.1) {
      this.decision.holdingBlock = true;
      if (obs.botState === 'IDLE' || obs.botState === 'MOVE') {
        this.decision.action = 'block';
      }
    }
    return this.decision;
  }

  public stepVsBot(
    dt: number,
    difficulty: BotDifficulty,
    obs: BotObservation,
  ): Readonly<BotDecision> {
    this.decision.moveX = 0;
    this.decision.moveZ = 0;
    this.decision.holdingBlock = false;
    this.decision.action = null;

    const dx = obs.targetPos.x - obs.botPos.x;
    const dz = obs.targetPos.z - obs.botPos.z;
    const dist = Math.max(Math.hypot(dx, dz), 1e-4);
    const dirX = dx / dist;
    const dirZ = dz / dist;

    this.thinkTimer = Math.max(0, this.thinkTimer - dt);
    this.blockHoldTimer = Math.max(0, this.blockHoldTimer - dt);
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = 0.8 + Math.random() * 1.4;
      this.strafeDir = Math.random() > 0.5 ? 1 : -1;
    }

    // 1. Evasive Cancel when trapped in a combo (Hard always, Normal sometimes)
    const inStun =
      obs.botState === 'HITSTUN' || obs.botState === 'LAUNCHED' || obs.botState === 'GUARD_CRUSH';
    if (inStun && obs.botEvasiveReady && this.thinkTimer <= 0) {
      const evasiveChance = difficulty === 'hard' ? 0.82 : difficulty === 'normal' ? 0.25 : 0.0;
      if (Math.random() < evasiveChance) {
        this.decision.action = 'dash_evasive';
        this.thinkTimer = 0.45;
        return this.decision;
      }
      this.thinkTimer = 0.22;
      return this.decision;
    }

    // 2. Continue active block hold
    if (this.blockHoldTimer > 0 && obs.botGuard > 22) {
      this.decision.holdingBlock = true;
      if (obs.botState === 'IDLE' || obs.botState === 'MOVE') {
        this.decision.action = 'block';
      }
      return this.decision;
    }

    // 3. Reactive Defense (Block or Hard 4-frame Perfect Parry attempt)
    if (obs.targetAttacking && dist < 3.0 && (obs.botState === 'IDLE' || obs.botState === 'MOVE')) {
      const defendRoll = Math.random();
      if (difficulty === 'hard' && defendRoll < 0.42 && this.thinkTimer <= 0.08) {
        // Attempt crisp Parry_Flash right as attack approaches
        this.decision.action = 'block';
        this.decision.holdingBlock = true;
        this.blockHoldTimer = 0.22;
        this.thinkTimer = 0.14;
        return this.decision;
      }
      if (difficulty === 'normal' && defendRoll < 0.26 && this.thinkTimer <= 0.05) {
        this.decision.action = 'block';
        this.decision.holdingBlock = true;
        this.blockHoldTimer = 0.35;
        this.thinkTimer = 0.28;
        return this.decision;
      }
      if (difficulty === 'easy' && defendRoll < 0.12 && this.thinkTimer <= 0) {
        this.decision.action = 'block';
        this.decision.holdingBlock = true;
        this.blockHoldTimer = 0.42;
        this.thinkTimer = 0.55;
        return this.decision;
      }
    }

    // 4. Awakening Activation when meter is full (Normal & Hard)
    if (
      obs.botAwakening >= 100 &&
      !obs.botAwakened &&
      obs.botCanCancel &&
      this.thinkTimer <= 0 &&
      (difficulty === 'hard' || (difficulty === 'normal' && Math.random() < 0.45))
    ) {
      this.decision.action = 'awakening';
      this.thinkTimer = 0.6;
      return this.decision;
    }

    // 5. Offensive Combo Continuation during cancel window
    if (obs.botState === 'ATTACK' && obs.botCanCancel && dist < 2.65) {
      const maxChain = difficulty === 'hard' ? 4 : difficulty === 'normal' ? 3 : 2;
      if (obs.botComboStep > 0 && obs.botComboStep < maxChain) {
        const chainChance = difficulty === 'hard' ? 0.92 : difficulty === 'normal' ? 0.68 : 0.35;
        if (Math.random() < chainChance) {
          this.decision.action = 'm1';
          return this.decision;
        }
      }
      // Hard bot chains into Teleport Special (S4/S5) or Heavy after M1-2/3
      if (difficulty === 'hard' && obs.botComboStep >= 2) {
        const teleportSlot = this.pickReadyTeleportSpecial(obs);
        if (teleportSlot) {
          this.decision.action = teleportSlot;
          this.thinkTimer = 0.35;
          return this.decision;
        }
      }
    }

    // 6. Neutral Movement & Spacing
    const preferredRange = difficulty === 'easy' ? 3.2 : difficulty === 'normal' ? 2.0 : 1.75;
    if (dist > preferredRange + 0.35) {
      this.decision.moveX = dirX;
      this.decision.moveZ = dirZ;
    } else if (dist < preferredRange - 0.65 && difficulty === 'easy') {
      this.decision.moveX = -dirX * 0.6;
      this.decision.moveZ = -dirZ * 0.6;
    } else {
      // Strafe around target
      this.decision.moveX = -dirZ * this.strafeDir * 0.75 + dirX * 0.25;
      this.decision.moveZ = dirX * this.strafeDir * 0.75 + dirZ * 0.25;
    }

    if (this.thinkTimer > 0 || !obs.botCanCancel) {
      return this.decision;
    }

    // 7. Whiff Punish (Hard reads recovery frames and punishes immediately)
    if (difficulty === 'hard' && obs.targetInRecovery && dist < 3.8) {
      const special = this.pickReadySpecial(obs, true);
      if (special) {
        this.decision.action = special;
        this.thinkTimer = 0.28;
        return this.decision;
      }
      if (dist < 2.4) {
        this.decision.action = 'heavy';
        this.thinkTimer = 0.26;
        return this.decision;
      }
    }

    // 8. Dash Gap-Close (Normal & Hard)
    if (dist > 3.6 && dist < 8.5 && obs.botDashReady) {
      const dashChance = difficulty === 'hard' ? 0.55 : difficulty === 'normal' ? 0.3 : 0.06;
      if (Math.random() < dashChance) {
        this.decision.moveX = dirX;
        this.decision.moveZ = dirZ;
        this.decision.action = 'dash_evasive';
        this.thinkTimer = difficulty === 'hard' ? 0.22 : 0.45;
        return this.decision;
      }
    }

    // 9. Mid/Close Range Attacks & Specials
    if (dist < 2.25) {
      const roll = Math.random();
      if (obs.targetState === 'BLOCK' && roll < (difficulty === 'hard' ? 0.65 : 0.35)) {
        this.decision.action = 'heavy';
        this.thinkTimer = this.nextThinkDelay(difficulty);
        return this.decision;
      }
      if (roll < (difficulty === 'hard' ? 0.34 : difficulty === 'normal' ? 0.2 : 0.06)) {
        const sp = this.pickReadySpecial(obs, difficulty === 'hard');
        if (sp) {
          this.decision.action = sp;
          this.thinkTimer = this.nextThinkDelay(difficulty);
          return this.decision;
        }
      }
      if (roll < (difficulty === 'easy' ? 0.5 : 0.85)) {
        this.decision.action = 'm1';
        this.thinkTimer = this.nextThinkDelay(difficulty);
        return this.decision;
      }
    } else if (dist < 4.5 && difficulty !== 'easy') {
      const spChance = difficulty === 'hard' ? 0.42 : 0.2;
      if (Math.random() < spChance) {
        const sp = this.pickReadySpecial(obs, difficulty === 'hard');
        if (sp) {
          this.decision.action = sp;
          this.thinkTimer = this.nextThinkDelay(difficulty);
          return this.decision;
        }
      }
    }

    this.thinkTimer = this.nextThinkDelay(difficulty);
    return this.decision;
  }

  private nextThinkDelay(difficulty: BotDifficulty): number {
    if (difficulty === 'easy') return 0.55 + Math.random() * 0.4;
    if (difficulty === 'normal') return 0.24 + Math.random() * 0.22;
    return 0.1 + Math.random() * 0.12;
  }

  private pickReadyTeleportSpecial(obs: BotObservation): CombatAction | null {
    // S4 (index 3) for Kai/Sora, S5 (index 4) for Vex
    for (let i = obs.specialCount - 1; i >= 3; i--) {
      if (obs.specialReady[i]) {
        return SPECIAL_ACTION_LIST[i] ?? null;
      }
    }
    return null;
  }

  private pickReadySpecial(obs: BotObservation, preferHighImpact: boolean): CombatAction | null {
    const ready: CombatAction[] = [];
    for (let i = 0; i < obs.specialCount; i++) {
      if (obs.specialReady[i]) {
        const act = SPECIAL_ACTION_LIST[i];
        if (act) ready.push(act);
      }
    }
    if (ready.length === 0) return null;
    if (preferHighImpact && ready.length > 1 && Math.random() < 0.6) {
      // Bias toward signature specials (Black Flash S2 / Teleport chains S4-S5)
      return ready[ready.length - 1] ?? ready[0] ?? null;
    }
    return ready[Math.floor(Math.random() * ready.length)] ?? null;
  }
}
