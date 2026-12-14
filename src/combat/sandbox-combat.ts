import * as THREE from 'three';
import {
  COMBAT_ANIMATION_CLIPS,
  CombatPoseEvaluator,
  FIGHTER_MOVESETS,
  TurnBankingController,
  type CombatAnimationClip,
  type CombatClipEvent,
  type FighterMoveset,
  type JointBoneName,
} from '../animation/index.ts';
import type { ArenaObstacleCollider, PlayableArenaInstance } from '../arenas/index.ts';
import type { CombatAudioEngine } from '../audio/index.ts';
import type { BotDifficulty, MatchFormat } from '../core/game-state.ts';
import type { FighterInstance } from '../fighters/index.ts';
import type { CombatAction, PcKeyboardController } from '../input/index.ts';
import {
  ElementalVfxSystem,
  type AuraTarget,
  type CombatJuiceController,
  type ElementType,
} from '../vfx/index.ts';
import { BotAiController, type BotObservation, type TrainingDummyMode } from './bot-ai.ts';
import { HitboxSystem } from './hitbox-system.ts';
import { HitstopController, type HitstopStepResult } from './hitstop.ts';
import type { OrbitCameraController } from './orbit-camera.ts';
import { TeleportSafetyResolver } from './teleport-safety.ts';
import {
  EVASIVE_COOLDOWN_SEC,
  GUARD_CRUSH_FRAMES,
  MAX_GUARD,
  MAX_HP,
  PERFECT_PARRY_WINDOW_FRAMES,
  type CombatFighterState,
  type HurtboxVolume,
} from './types.ts';

export type CombatMode = 'training' | 'vs_bot';
export type RoundPhase = 'INTRO' | 'FIGHTING' | 'KO_SLOWMO' | 'MATCH_OVER';

export interface TrainingSettings {
  dummyMode: TrainingDummyMode;
  autoRegen: boolean;
  noCooldown: boolean;
}

export interface DamageEvent {
  amount: number;
  worldPos: THREE.Vector3;
  isHeavy: boolean;
  comboCount: number;
  label?: string;
}

export interface SandboxHudState {
  mode: CombatMode;
  botDifficulty: BotDifficulty;
  matchFormat: MatchFormat;
  roundNumber: number;
  roundPhase: RoundPhase;
  roundBannerText: string;
  p1RoundsWon: number;
  p2RoundsWon: number;
  roundsToWin: number;
  winner: 'p1' | 'p2' | null;
  p1Name: string;
  p2Name: string;
  arenaName: string;
  p1Hp: number;
  p2Hp: number;
  maxHp: number;
  p1Guard: number;
  p2Guard: number;
  maxGuard: number;
  p1Awakening: number;
  p2Awakening: number;
  p1Awakened: boolean;
  p2Awakened: boolean;
  p1EvasiveCd: number;
  p1SpecialCds: readonly number[];
  p1State: CombatFighterState;
  p1ClipId: string;
  p1Frame: number;
  lockedOn: boolean;
  comboCount: number;
  debugFrozen: boolean;
  p1Moveset: FighterMoveset | null;
  training: TrainingSettings;
}

interface AttackFlags {
  launch: boolean;
  guardBreak: boolean;
  blackFlash: boolean;
}

interface ActiveAttackMeta {
  hitboxId: string | null;
  bone: JointBoneName;
  knockback: number;
  impactFrames: number;
  flags: AttackFlags;
}

interface FighterRuntime {
  slotId: 'p1' | 'p2';
  fighter: FighterInstance;
  evaluator: CombatPoseEvaluator;
  turnBanking: TurnBankingController;
  state: CombatFighterState;
  hp: number;
  guard: number;
  guardRegenDelay: number;
  awakening: number;
  awakeningActiveSec: number;
  evasiveCooldown: number;
  dashCooldown: number;
  specialCooldowns: [number, number, number, number, number];
  parryWindowFrames: number;
  comboStep: number;
  m1ChainGraceSec: number;
  m1GraceStep: number;
  m1GraceClipId: string | null;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  prevYaw: number;
  hitFlash: number;
  hitstunSec: number;
  timeSinceHit: number;
  dashDustAccum: number;
  slideDustAccum: number;
  justBlockedOrHit: boolean;
  attackMeta: ActiveAttackMeta;
}

export interface SandboxCombatConfig {
  p1: FighterInstance;
  p2: FighterInstance;
  arena: PlayableArenaInstance;
  keyboard: PcKeyboardController;
  cameraController: OrbitCameraController;
  juice: CombatJuiceController;
  vfx: ElementalVfxSystem;
  audio: CombatAudioEngine;
  onDamage?: (ev: DamageEvent) => void;
}

const FIGHTER_RADIUS = 0.52;
const SPRINT_SPEED = 5.1;
const DASH_COOLDOWN_SEC = 0.55;
const AIR_GRAVITY = 22.0;
const REGEN_DELAY_SEC = 3.2;
const HP_REGEN_RATE = 32;
const GUARD_REGEN_DELAY_SEC = 1.5;
const GUARD_REGEN_RATE = 18;
const AWAKENING_DURATION_SEC = 12.0;
const COMBO_RESET_SEC = 2.0;
const SPECIAL_FACE_RANGE = 6.5;
const M1_CHAIN_GRACE_SEC = 0.48;
export const SPECIAL_COOLDOWN_DURATIONS: readonly number[] = [4.0, 5.5, 6.0, 8.0, 9.0];

const SPECIAL_ACTIONS: readonly CombatAction[] = [
  'special_1',
  'special_2',
  'special_3',
  'special_4',
  'special_5',
];

const ONE_SHOT_STATES: ReadonlySet<CombatFighterState> = new Set<CombatFighterState>([
  'ATTACK',
  'DASH',
  'EVASIVE',
  'AWAKENING',
  'CINEMATIC_FOLLOWUP',
  'HITSTUN',
  'LAUNCHED',
  'GUARD_CRUSH',
]);

const EVASIVE_CANCEL_STATES: ReadonlySet<CombatFighterState> = new Set<CombatFighterState>([
  'HITSTUN',
  'LAUNCHED',
  'GUARD_CRUSH',
]);

function wrapAngleRad(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function clampToArenaAndObstacles(
  pos: THREE.Vector3,
  radius: number,
  boundsRadius: number,
  obstacles: readonly ArenaObstacleCollider[],
): void {
  for (const obs of obstacles) {
    const minX = obs.x - obs.halfWidth;
    const maxX = obs.x + obs.halfWidth;
    const minZ = obs.z - obs.halfDepth;
    const maxZ = obs.z + obs.halfDepth;

    const closestX = THREE.MathUtils.clamp(pos.x, minX, maxX);
    const closestZ = THREE.MathUtils.clamp(pos.z, minZ, maxZ);
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        const penX = obs.halfWidth + radius - Math.abs(pos.x - obs.x);
        const penZ = obs.halfDepth + radius - Math.abs(pos.z - obs.z);
        if (penX < penZ) {
          pos.x += pos.x >= obs.x ? penX : -penX;
        } else {
          pos.z += pos.z >= obs.z ? penZ : -penZ;
        }
      }
    }
  }

  const maxR = Math.max(1, boundsRadius - radius);
  const rSq = pos.x * pos.x + pos.z * pos.z;
  if (rSq > maxR * maxR) {
    const r = Math.sqrt(rSq);
    pos.x = (pos.x / r) * maxR;
    pos.z = (pos.z / r) * maxR;
  }
}

function createFighterRuntime(
  slotId: 'p1' | 'p2',
  fighter: FighterInstance,
): FighterRuntime {
  const evaluator = new CombatPoseEvaluator();
  for (const clip of COMBAT_ANIMATION_CLIPS) {
    evaluator.registerClip(clip);
  }
  evaluator.bindRig(fighter.bones);
  evaluator.playClip('Idle', { blendFrames: 0 });

  return {
    slotId,
    fighter,
    evaluator,
    turnBanking: new TurnBankingController(),
    state: 'IDLE',
    hp: MAX_HP,
    guard: MAX_GUARD,
    guardRegenDelay: 0,
    awakening: 0,
    awakeningActiveSec: 0,
    evasiveCooldown: 0,
    dashCooldown: 0,
    specialCooldowns: [0, 0, 0, 0, 0],
    parryWindowFrames: 0,
    comboStep: 0,
    m1ChainGraceSec: 0,
    m1GraceStep: 0,
    m1GraceClipId: null,
    pos: new THREE.Vector3(),
    prevPos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: 0,
    prevYaw: 0,
    hitFlash: 0,
    hitstunSec: 0,
    timeSinceHit: 0,
    dashDustAccum: 0,
    slideDustAccum: 0,
    justBlockedOrHit: false,
    attackMeta: {
      hitboxId: null,
      bone: 'JNT_Hand_L',
      knockback: 4.5,
      impactFrames: 0,
      flags: { launch: false, guardBreak: false, blackFlash: false },
    },
  };
}

/**
 * Full 1v1 Combat Engine & Sandbox Controller (Milestone 4):
 * - Symmetric P1/P2 combat state: 100 HP, Guard meter + 36f Guard Crush, 4f Perfect Parry,
 *   20s Evasive Cancel, Special cooldowns, Awakening meter + elemental aura.
 * - 3-Tier Bot AI (Easy / Normal / Hard) + BO3 / BO1 round loop with KO slow-mo.
 * - Training Mode toggles (Dummy Stand/Block/Counter, Auto-Regen, No Cooldown / Instant Ult).
 */
export class SandboxCombatController {
  private arena: PlayableArenaInstance;
  private readonly keyboard: PcKeyboardController;
  private readonly cameraController: OrbitCameraController;
  private readonly juice: CombatJuiceController;
  private readonly vfx: ElementalVfxSystem;
  private readonly audio: CombatAudioEngine;
  private readonly onDamage?: (ev: DamageEvent) => void;

  private readonly p1: FighterRuntime;
  private readonly p2: FighterRuntime;
  public readonly p1Evaluator: CombatPoseEvaluator;

  private readonly hitboxSystem = new HitboxSystem();
  private readonly hitstop = new HitstopController();
  private readonly teleportResolver = new TeleportSafetyResolver();
  private readonly botAi = new BotAiController();
  private readonly clipMeta = new Map<string, CombatAnimationClip>();

  private mode: CombatMode = 'training';
  private botDifficulty: BotDifficulty = 'normal';
  private matchFormat: MatchFormat = 'bo3';
  private training: TrainingSettings = {
    dummyMode: 'stand',
    autoRegen: true,
    noCooldown: true,
  };

  private roundNumber = 1;
  private roundPhase: RoundPhase = 'FIGHTING';
  private roundTimerSec = 0;
  private roundBannerText = '';
  private p1RoundsWon = 0;
  private p2RoundsWon = 0;
  private winner: 'p1' | 'p2' | null = null;
  private lastHitDefender: 'p1' | 'p2' = 'p2';

  private lockedOn = false;
  private debugFrozen = false;
  private comboCount = 0;
  private comboTimer = 0;

  private lastHitstopResult: HitstopStepResult = {
    active: false,
    simDt: 1 / 60,
    vfxDt: 1 / 60,
    vibrationOffset: 0,
    vibrationAxis: 'horizontal',
  };

  private readonly camFwd = new THREE.Vector3();
  private readonly camRight = new THREE.Vector3();
  private readonly moveDir = new THREE.Vector3();
  private readonly botMoveDir = new THREE.Vector3();
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchHitPos = new THREE.Vector3();
  private readonly scratchRecoilDir = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchTarget = new THREE.Vector3();
  private readonly hurtboxes: HurtboxVolume[];
  private readonly auraTargets: [AuraTarget, AuraTarget];

  constructor(config: SandboxCombatConfig) {
    this.arena = config.arena;
    this.keyboard = config.keyboard;
    this.cameraController = config.cameraController;
    this.juice = config.juice;
    this.vfx = config.vfx;
    this.audio = config.audio;
    this.onDamage = config.onDamage;

    for (const clip of COMBAT_ANIMATION_CLIPS) {
      this.clipMeta.set(clip.id, clip);
    }

    this.p1 = createFighterRuntime('p1', config.p1);
    this.p2 = createFighterRuntime('p2', config.p2);
    this.p1Evaluator = this.p1.evaluator;

    this.hurtboxes = [
      { ownerId: 'p1', volume: { center: new THREE.Vector3(), radius: 0.62 }, invulnerable: false },
      { ownerId: 'p2', volume: { center: new THREE.Vector3(), radius: 0.62 }, invulnerable: false },
    ];

    this.auraTargets = [
      { id: 'p1', position: this.p1.pos, element: 'fire', active: false },
      { id: 'p2', position: this.p2.pos, element: 'void', active: false },
    ];

    this.resetPositionsAndStats();
    this.applyVisualTransforms(1);
  }

  public getMode(): CombatMode {
    return this.mode;
  }

  public setMode(nextMode: CombatMode): void {
    if (nextMode === 'training' && this.mode !== 'training') {
      // Entering Training always starts with a passive STAND dummy.
      this.training = { ...this.training, dummyMode: 'stand' };
    }
    this.mode = nextMode;
    this.p1RoundsWon = 0;
    this.p2RoundsWon = 0;
    this.roundNumber = 1;
    this.winner = null;
    this.startRound(nextMode === 'vs_bot');
  }

  public setBotDifficulty(diff: BotDifficulty): void {
    this.botDifficulty = diff;
  }

  public setMatchFormat(format: MatchFormat): void {
    this.matchFormat = format;
    if (this.mode === 'vs_bot') {
      this.rematch();
    }
  }

  public setTrainingSettings(partial: Partial<TrainingSettings>): void {
    const prevDummy = this.training.dummyMode;
    this.training = { ...this.training, ...partial };
    if (prevDummy !== this.training.dummyMode) {
      this.botAi.reset();
      if (this.mode === 'training' && this.training.dummyMode !== 'counter') {
        const s = this.p2.state;
        if (s === 'ATTACK' || s === 'DASH' || s === 'CINEMATIC_FOLLOWUP' || s === 'AWAKENING' || s === 'BLOCK' || s === 'PARRY') {
          this.returnToNeutral(this.p2, false);
        }
      }
    }
    if (this.mode === 'training' && this.training.noCooldown) {
      this.p1.awakening = 100;
      this.p1.evasiveCooldown = 0;
      this.p1.specialCooldowns.fill(0);
    }
  }

  public rematch(): void {
    this.p1RoundsWon = 0;
    this.p2RoundsWon = 0;
    this.roundNumber = 1;
    this.winner = null;
    this.startRound(this.mode === 'vs_bot');
  }

  public swapP1(nextP1: FighterInstance): void {
    this.flushHitboxes(this.p1);
    this.p1.fighter = nextP1;
    this.p1.evaluator.bindRig(nextP1.bones);
    this.p1.state = 'IDLE';
    this.p1.comboStep = 0;
    this.p1.vel.set(0, 0, 0);
    this.p1.awakeningActiveSec = 0;
    if (!this.debugFrozen) {
      this.p1.evaluator.playClip('Idle', { blendFrames: 0 });
    }
    this.applyVisualTransforms(1);
  }

  public swapP2(nextP2: FighterInstance): void {
    this.flushHitboxes(this.p2);
    this.p2.fighter = nextP2;
    this.p2.evaluator.bindRig(nextP2.bones);
    this.p2.hp = MAX_HP;
    this.p2.guard = MAX_GUARD;
    this.p2.hitFlash = 0;
    this.p2.hitstunSec = 0;
    this.p2.state = 'IDLE';
    this.p2.comboStep = 0;
    this.p2.vel.set(0, 0, 0);
    this.p2.awakeningActiveSec = 0;
    this.p2.evaluator.playClip('Idle', { blendFrames: 0 });
    this.applyVisualTransforms(1);
  }

  public swapArena(nextArena: PlayableArenaInstance): void {
    this.arena = nextArena;
    this.resetPositionsAndStats();
    this.applyVisualTransforms(1);
  }

  public getP1Position(): THREE.Vector3 {
    return this.p1.pos;
  }

  public getP2Position(): THREE.Vector3 {
    return this.p2.pos;
  }

  public isLockedOn(): boolean {
    return this.lockedOn;
  }

  public getAuraTargets(): readonly AuraTarget[] {
    this.auraTargets[0].position = this.p1.pos;
    this.auraTargets[0].element = ElementalVfxSystem.fighterIdToElement(this.p1.fighter.spec.id);
    this.auraTargets[0].active = this.p1.awakeningActiveSec > 0;

    this.auraTargets[1].position = this.p2.pos;
    this.auraTargets[1].element = ElementalVfxSystem.fighterIdToElement(this.p2.fighter.spec.id);
    this.auraTargets[1].active = this.p2.awakeningActiveSec > 0;
    return this.auraTargets;
  }

  public debugSeekFrame(clipId: string, frame: number): boolean {
    const ok = this.p1.evaluator.seekFrame(clipId, frame);
    if (!ok) return false;
    this.debugFrozen = true;
    this.p1.turnBanking.reset();
    this.hitstop.reset();
    this.flushHitboxes(this.p1);
    this.p1.prevPos.copy(this.p1.pos);
    this.p1.prevYaw = this.p1.yaw;
    this.applyVisualTransforms(1);
    return true;
  }

  public debugResumeLive(): void {
    this.debugFrozen = false;
    this.p1.state = 'IDLE';
    this.p1.comboStep = 0;
    this.p1.evaluator.playClip('Idle', { blendFrames: 4 });
  }

  public debugPlayClip(clipId: string): boolean {
    const clip = this.clipMeta.get(clipId);
    if (!clip) return false;
    this.debugFrozen = false;
    this.p1.comboStep = 0;
    let state: CombatFighterState = 'ATTACK';
    if (clip.loop) state = 'IDLE';
    else if (clip.id === 'Knockback_Air') state = 'LAUNCHED';
    else if (clip.id === 'Guard_Break_Stagger') state = 'GUARD_CRUSH';
    else if (clip.category === 'hitstun') state = 'HITSTUN';
    else if (clip.category === 'evasive') state = 'DASH';
    else if (clip.category === 'block') state = 'PARRY';
    else if (clip.category === 'ultimate') state = 'AWAKENING';
    this.startAction(this.p1, this.p2, clipId, state, 2, clip.category !== 'hitstun');
    return true;
  }

  public getClipTotalFrames(clipId: string): number {
    return this.clipMeta.get(clipId)?.totalFrames ?? 1;
  }

  /**
   * Advances only the idle stance animations for both fighters on the Title & Select screens.
   */
  public stepShowcaseIdle(): void {
    this.p1.prevPos.copy(this.p1.pos);
    this.p1.prevYaw = this.p1.yaw;
    this.p2.prevPos.copy(this.p2.pos);
    this.p2.prevYaw = this.p2.yaw;

    this.p1.evaluator.stepFixedFrame();
    this.p2.evaluator.stepFixedFrame();
    this.syncRigMatrix(this.p1);
    this.syncRigMatrix(this.p2);
  }

  public stepFixed(fixedDt: number): HitstopStepResult {
    this.keyboard.tickBuffer();

    if (this.keyboard.consumeAction('lock_on')) {
      this.lockedOn = !this.lockedOn;
    }

    if (this.debugFrozen) {
      this.lastHitstopResult = {
        active: false,
        simDt: 0,
        vfxDt: fixedDt,
        vibrationOffset: 0,
        vibrationAxis: 'horizontal',
      };
      return this.lastHitstopResult;
    }

    // Handle Match Round Phases in VS Bot mode
    let slowMoScale = 1;
    if (this.mode === 'vs_bot') {
      if (this.roundPhase === 'INTRO') {
        this.roundTimerSec -= fixedDt;
        if (this.roundTimerSec <= 0) {
          this.roundPhase = 'FIGHTING';
          this.roundBannerText = '';
          this.audio.playRoundCue('start');
        }
      } else if (this.roundPhase === 'KO_SLOWMO') {
        slowMoScale = 0.28;
        this.roundTimerSec -= fixedDt;
        if (this.roundTimerSec <= 0) {
          this.advanceAfterKo();
        }
      } else if (this.roundPhase === 'MATCH_OVER') {
        slowMoScale = 0.25;
      }
    }

    const hitstopStep = this.hitstop.step(fixedDt);
    this.lastHitstopResult = hitstopStep;

    if (hitstopStep.simDt <= 0) {
      return hitstopStep;
    }

    const dt = hitstopStep.simDt * slowMoScale;

    this.p1.prevPos.copy(this.p1.pos);
    this.p1.prevYaw = this.p1.yaw;
    this.p2.prevPos.copy(this.p2.pos);
    this.p2.prevYaw = this.p2.yaw;

    this.tickFighterTimers(this.p1, dt);
    this.tickFighterTimers(this.p2, dt);

    if (this.comboCount > 0) {
      this.comboTimer += dt;
      if (this.comboTimer >= COMBO_RESET_SEC) {
        this.comboCount = 0;
        this.comboTimer = 0;
      }
    }

    // Training Mode toggles: Auto-Regen & No Cooldown / Instant Awakening
    if (this.mode === 'training') {
      if (this.training.autoRegen) {
        if (this.p2.hp < MAX_HP && this.p2.timeSinceHit >= REGEN_DELAY_SEC) {
          this.p2.hp = Math.min(MAX_HP, this.p2.hp + HP_REGEN_RATE * dt);
        }
        if (this.p1.hp < MAX_HP && this.p1.timeSinceHit >= REGEN_DELAY_SEC) {
          this.p1.hp = Math.min(MAX_HP, this.p1.hp + HP_REGEN_RATE * dt);
        }
      }
      if (this.training.noCooldown) {
        this.p1.evasiveCooldown = 0;
        this.p1.specialCooldowns.fill(0);
        if (this.p1.awakeningActiveSec <= 0) {
          this.p1.awakening = 100;
        }
      }
    }

    const canFight = this.mode === 'training' || this.roundPhase === 'FIGHTING';
    if (canFight) {
      this.stepP1Input(dt);
      this.stepP2Brain(dt);
    } else {
      // Dampen velocity during intro / KO / match over
      this.p1.vel.multiplyScalar(Math.max(0, 1 - dt * 10));
      this.p2.vel.multiplyScalar(Math.max(0, 1 - dt * 10));
    }

    this.stepFighterPhysics(this.p1, dt);
    this.stepFighterPhysics(this.p2, dt);
    this.resolveFighterSeparation();

    // Advance animation evaluators with weighted JJS combat pacing (zero clip mutation, 32/32 lint-safe)
    const p1Events = this.p1.evaluator.stepFixedFrame(this.getClipSpeedScale(this.p1) * slowMoScale);
    this.handleClipEvents(this.p1, this.p2, p1Events);
    const p2Events = this.p2.evaluator.stepFixedFrame(this.getClipSpeedScale(this.p2) * slowMoScale);
    this.handleClipEvents(this.p2, this.p1, p2Events);

    this.syncRigMatrix(this.p1);
    this.syncRigMatrix(this.p2);

    if (canFight) {
      this.evaluateCombatHits();
    }

    return hitstopStep;
  }

  private getClipSpeedScale(f: FighterRuntime): number {
    const clipId = f.evaluator.getActiveClipId();
    if (!clipId) return 1.0;

    if (clipId === 'FlashStep_Dash') {
      // 18f / (60 * 0.85) = 0.353s crisp burst within 0.32-0.38s JJS dash target
      return 0.85;
    }
    if (clipId === 'AnimeSprint') {
      // Natural upright jog cadence matching grounded 5.1 m/s speed
      return 0.84;
    }
    if (
      clipId === 'Guard_Break_Stagger' ||
      clipId === 'Hitstun_Light' ||
      clipId === 'Hitstun_Heavy' ||
      clipId === 'Knockback_Air'
    ) {
      return 0.8;
    }
    if (clipId === 'Vex_S2_BlackFlash' || clipId === 'Vex_S3_RiftSlam') {
      return 0.66;
    }

    const meta = this.clipMeta.get(clipId);
    if (!meta) return 1.0;
    if (meta.category === 'm1') return 0.74;
    if (meta.category === 'heavy') return 0.68;
    if (meta.category === 'special') return 0.69;
    if (meta.category === 'ultimate') return 0.68;
    if (meta.category === 'hitstun') return 0.8;
    return 1.0;
  }

  public applyVisualTransforms(alpha: number): void {
    const a = this.debugFrozen ? 1 : THREE.MathUtils.clamp(alpha, 0, 1);
    const vib = this.lastHitstopResult.active ? this.lastHitstopResult.vibrationOffset : 0;
    const axis = this.lastHitstopResult.vibrationAxis;

    this.applyFighterVisual(
      this.p1,
      this.arena.p1Shadow,
      a,
      this.lastHitDefender === 'p1' ? vib : 0,
      axis,
    );
    this.applyFighterVisual(
      this.p2,
      this.arena.p2Shadow,
      a,
      this.lastHitDefender === 'p2' ? vib : 0,
      axis,
    );
  }

  public getCombatDebug(): {
    mode: string;
    dummyMode: string;
    p1State: string;
    p2State: string;
    p2ClipId: string;
    p2Pos: { x: number; z: number };
    p2Hp: number;
  } {
    return {
      mode: this.mode,
      dummyMode: this.training.dummyMode,
      p1State: this.p1.state,
      p2State: this.p2.state,
      p2ClipId: this.p2.evaluator.getActiveClipId() ?? 'Idle',
      p2Pos: { x: this.p2.pos.x, z: this.p2.pos.z },
      p2Hp: this.p2.hp,
    };
  }

  public getHudState(): SandboxHudState {
    const roundsToWin = this.matchFormat === 'bo3' ? 2 : 1;
    return {
      mode: this.mode,
      botDifficulty: this.botDifficulty,
      matchFormat: this.matchFormat,
      roundNumber: this.roundNumber,
      roundPhase: this.roundPhase,
      roundBannerText: this.roundBannerText,
      p1RoundsWon: this.p1RoundsWon,
      p2RoundsWon: this.p2RoundsWon,
      roundsToWin,
      winner: this.winner,
      p1Name: this.p1.fighter.spec.name,
      p2Name: this.p2.fighter.spec.name,
      arenaName: this.arena.displayName.toUpperCase(),
      p1Hp: Math.round(this.p1.hp),
      p2Hp: Math.round(this.p2.hp),
      maxHp: MAX_HP,
      p1Guard: Math.round(this.p1.guard),
      p2Guard: Math.round(this.p2.guard),
      maxGuard: MAX_GUARD,
      p1Awakening: Math.round(this.p1.awakening),
      p2Awakening: Math.round(this.p2.awakening),
      p1Awakened: this.p1.awakeningActiveSec > 0,
      p2Awakened: this.p2.awakeningActiveSec > 0,
      p1EvasiveCd: this.p1.evasiveCooldown,
      p1SpecialCds: this.p1.specialCooldowns,
      p1State: this.p1.state,
      p1ClipId: this.p1.evaluator.getActiveClipId() ?? 'Idle',
      p1Frame: this.p1.evaluator.getCurrentFrame(),
      lockedOn: this.lockedOn,
      comboCount: this.comboCount,
      debugFrozen: this.debugFrozen,
      p1Moveset: this.getMoveset(this.p1),
      training: this.training,
    };
  }

  // -------------------------------------------------------------------------
  // Round & Reset Management
  // -------------------------------------------------------------------------

  private startRound(showIntro: boolean): void {
    this.resetPositionsAndStats();
    this.botAi.reset();
    this.comboCount = 0;
    this.comboTimer = 0;
    if (showIntro) {
      this.roundPhase = 'INTRO';
      this.roundTimerSec = 1.15;
      this.roundBannerText = `ROUND ${this.roundNumber} - FIGHT`;
    } else {
      this.roundPhase = 'FIGHTING';
      this.roundTimerSec = 0;
      this.roundBannerText = '';
    }
    this.applyVisualTransforms(1);
  }

  private resetPositionsAndStats(): void {
    this.flushHitboxes(this.p1);
    this.flushHitboxes(this.p2);
    this.hitstop.reset();

    this.resetFighterRuntime(this.p1, this.arena.spawns.p1, this.arena.spawns.p2);
    this.resetFighterRuntime(this.p2, this.arena.spawns.p2, this.arena.spawns.p1);

    if (this.mode === 'training' && this.training.noCooldown) {
      this.p1.awakening = 100;
    }
  }

  private resetFighterRuntime(
    f: FighterRuntime,
    spawnPos: THREE.Vector3,
    facePos: THREE.Vector3,
  ): void {
    f.pos.copy(spawnPos);
    f.prevPos.copy(spawnPos);
    f.vel.set(0, 0, 0);
    f.yaw = Math.atan2(facePos.x - spawnPos.x, facePos.z - spawnPos.z);
    f.prevYaw = f.yaw;
    f.state = 'IDLE';
    f.hp = MAX_HP;
    f.guard = MAX_GUARD;
    f.guardRegenDelay = 0;
    f.awakening = 0;
    f.awakeningActiveSec = 0;
    f.evasiveCooldown = 0;
    f.dashCooldown = 0;
    f.specialCooldowns.fill(0);
    f.parryWindowFrames = 0;
    f.comboStep = 0;
    f.m1ChainGraceSec = 0;
    f.hitFlash = 0;
    f.hitstunSec = 0;
    f.timeSinceHit = 0;
    f.justBlockedOrHit = false;
    f.turnBanking.reset();
    f.evaluator.playClip('Idle', { blendFrames: 0 });
  }

  private triggerKo(loser: FighterRuntime): void {
    if (this.roundPhase !== 'FIGHTING') return;
    loser.state = 'KO';
    this.flushHitboxes(this.p1);
    this.flushHitboxes(this.p2);
    loser.evaluator.playClip('Knockback_Air', { blendFrames: 1 });
    this.roundPhase = 'KO_SLOWMO';
    this.roundTimerSec = 1.25;
    this.roundBannerText = 'K.O.';
    this.juice.addTrauma(0.95);
    this.juice.triggerImpactFrames(3);
    this.audio.playRoundCue('ko');

    if (loser.slotId === 'p2') {
      this.p1RoundsWon++;
    } else {
      this.p2RoundsWon++;
    }
  }

  private advanceAfterKo(): void {
    const roundsToWin = this.matchFormat === 'bo3' ? 2 : 1;
    if (this.p1RoundsWon >= roundsToWin) {
      this.roundPhase = 'MATCH_OVER';
      this.winner = 'p1';
      this.roundBannerText = `P1 ${this.p1.fighter.spec.name} WINS`;
      this.audio.playRoundCue('win');
      return;
    }
    if (this.p2RoundsWon >= roundsToWin) {
      this.roundPhase = 'MATCH_OVER';
      this.winner = 'p2';
      this.roundBannerText = `P2 ${this.p2.fighter.spec.name} WINS`;
      this.audio.playRoundCue('win');
      return;
    }
    this.roundNumber++;
    this.startRound(true);
  }

  // -------------------------------------------------------------------------
  // Per-Fighter Timers & Input / AI Dispatch
  // -------------------------------------------------------------------------

  private tickFighterTimers(f: FighterRuntime, dt: number): void {
    f.dashCooldown = Math.max(0, f.dashCooldown - dt);
    f.evasiveCooldown = Math.max(0, f.evasiveCooldown - dt);
    f.m1ChainGraceSec = Math.max(0, f.m1ChainGraceSec - dt);
    f.hitFlash = Math.max(0, f.hitFlash - dt * 5.2);
    f.hitstunSec = Math.max(0, f.hitstunSec - dt);
    f.timeSinceHit += dt;
    f.guardRegenDelay = Math.max(0, f.guardRegenDelay - dt);

    if (f.parryWindowFrames > 0) {
      f.parryWindowFrames = Math.max(0, f.parryWindowFrames - 1);
    }

    for (let i = 0; i < f.specialCooldowns.length; i++) {
      const cd = f.specialCooldowns[i] ?? 0;
      if (cd > 0) {
        f.specialCooldowns[i] = Math.max(0, cd - dt);
      }
    }

    if (f.awakeningActiveSec > 0) {
      f.awakeningActiveSec = Math.max(0, f.awakeningActiveSec - dt);
      f.awakening = (f.awakeningActiveSec / AWAKENING_DURATION_SEC) * 100;
    }

    // Guard meter regenerates when not blocking or guard-crushed
    if (
      f.guard < MAX_GUARD &&
      f.guardRegenDelay <= 0 &&
      f.state !== 'BLOCK' &&
      f.state !== 'GUARD_CRUSH'
    ) {
      f.guard = Math.min(MAX_GUARD, f.guard + GUARD_REGEN_RATE * dt);
    }
  }

  private getMoveset(f: FighterRuntime): FighterMoveset | null {
    const id = f.fighter.spec.id;
    return id === 'kai' || id === 'sora' || id === 'vex' ? FIGHTER_MOVESETS[id] : null;
  }

  private stepP1Input(dt: number): void {
    const snap = this.keyboard.getSnapshot();
    this.cameraController.getGroundBasis(this.camFwd, this.camRight);

    this.moveDir
      .set(0, 0, 0)
      .addScaledVector(this.camFwd, -snap.moveZ)
      .addScaledVector(this.camRight, snap.moveX);
    const hasMove = this.moveDir.lengthSq() > 1e-4;
    if (hasMove) this.moveDir.normalize();

    const f = this.p1;
    const inFree = f.state === 'IDLE' || f.state === 'MOVE' || f.state === 'BLOCK';
    const canCancel = inFree || f.evaluator.isInCancelWindow() || f.evaluator.isFinished();

    // Evasive Cancel out of Hitstun / Launched / Guard Crush
    if (
      EVASIVE_CANCEL_STATES.has(f.state) &&
      f.evasiveCooldown <= 0 &&
      this.keyboard.consumeAction('dash_evasive')
    ) {
      f.evasiveCooldown = this.isNoCooldown(f) ? 0 : EVASIVE_COOLDOWN_SEC;
      this.startEvasive(f, this.p2);
      return;
    }

    if (canCancel && this.tryStartP1Action(hasMove, snap.holdingJumpUp)) {
      return;
    }

    this.stepFighterLocomotion(f, this.p2, this.moveDir, hasMove, snap.holdingBlock, dt, this.lockedOn);
  }

  private tryStartP1Action(hasMove: boolean, holdingJumpUp: boolean): boolean {
    const f = this.p1;
    const afterRoundhouse =
      (f.state === 'ATTACK' && f.comboStep === 3) ||
      (f.m1ChainGraceSec > 0 && f.m1GraceStep === 3);
    const uppercutModifier = afterRoundhouse && holdingJumpUp;

    if (!uppercutModifier && f.dashCooldown <= 0 && this.keyboard.consumeAction('dash_evasive')) {
      if (hasMove) {
        this.startDash(f, this.p2, this.moveDir);
      } else {
        f.dashCooldown = DASH_COOLDOWN_SEC;
        this.startEvasive(f, this.p2);
      }
      return true;
    }

    const moveset = this.getMoveset(f);
    if (
      this.keyboard.consumeAction('awakening') &&
      moveset &&
      f.awakening >= 100 &&
      f.awakeningActiveSec <= 0
    ) {
      this.startAwakening(f, this.p2, moveset.awakening);
      return true;
    }

    for (let i = 0; i < SPECIAL_ACTIONS.length; i++) {
      const action = SPECIAL_ACTIONS[i];
      if (!action || !this.keyboard.consumeAction(action)) continue;
      const clipId = moveset?.specials[i];
      if (clipId && (f.specialCooldowns[i] ?? 0) <= 0) {
        this.startSpecial(f, this.p2, i, clipId);
        return true;
      }
    }

    if (this.keyboard.consumeAction('heavy')) {
      f.comboStep = 0;
      this.startAction(f, this.p2, 'Heavy_GuardBreak', 'ATTACK', 2, true);
      return true;
    }

    if (this.keyboard.consumeAction('m1')) {
      this.startNextM1(f, this.p2, holdingJumpUp, () => {
        this.keyboard.consumeAction('dash_evasive');
      });
      return true;
    }

    if (this.keyboard.consumeAction('block') && f.guard > 5) {
      this.startParryBlock(f, this.p2);
      return true;
    }

    return false;
  }

  /**
   * Training Dummy (STAND / BLOCK): the Bot AI is fully bypassed. P2 never walks, dashes,
   * or attacks. It only reacts to incoming hits (hitstun, knockback, guard crush) and
   * recovers to upright idle. BLOCK simply holds guard. Only COUNTER runs the AI brain.
   */
  private stepTrainingDummyPassive(dt: number): void {
    const f = this.p2;
    const holdBlock = this.training.dummyMode === 'block' && f.guard > 5;
    if (holdBlock && (f.state === 'IDLE' || f.state === 'MOVE')) {
      f.state = 'BLOCK';
      f.evaluator.playClip('Block_Idle', { blendFrames: 3 });
    }
    // Safety net: a passive dummy can never be mid-attack, dash, or special.
    if (
      f.state === 'ATTACK' ||
      f.state === 'DASH' ||
      f.state === 'CINEMATIC_FOLLOWUP' ||
      f.state === 'AWAKENING'
    ) {
      this.returnToNeutral(f, false);
    }
    this.botMoveDir.set(0, 0, 0);
    this.stepFighterLocomotion(f, this.p1, this.botMoveDir, false, holdBlock, dt, true);
  }

  private stepP2Brain(dt: number): void {
    if (this.mode === 'training' && this.training.dummyMode !== 'counter') {
      this.stepTrainingDummyPassive(dt);
      return;
    }
    const f = this.p2;
    const moveset = this.getMoveset(f);
    const specialCount = moveset ? moveset.specials.length : 0;
    const specialReady = [
      (f.specialCooldowns[0] ?? 0) <= 0,
      (f.specialCooldowns[1] ?? 0) <= 0,
      (f.specialCooldowns[2] ?? 0) <= 0,
      (f.specialCooldowns[3] ?? 0) <= 0,
      (f.specialCooldowns[4] ?? 0) <= 0,
    ];

    const inFree = f.state === 'IDLE' || f.state === 'MOVE' || f.state === 'BLOCK';
    const canCancel = inFree || f.evaluator.isInCancelWindow() || f.evaluator.isFinished();

    const obs: BotObservation = {
      botPos: f.pos,
      targetPos: this.p1.pos,
      botState: f.state,
      targetState: this.p1.state,
      botHp: f.hp,
      botGuard: f.guard,
      botAwakening: f.awakening,
      botAwakened: f.awakeningActiveSec > 0,
      botComboStep: f.comboStep,
      botCanCancel: canCancel,
      botEvasiveReady: f.evasiveCooldown <= 0,
      botDashReady: f.dashCooldown <= 0,
      specialCount,
      specialReady,
      targetAttacking: this.p1.state === 'ATTACK' || this.p1.state === 'CINEMATIC_FOLLOWUP',
      targetInRecovery: this.p1.state === 'ATTACK' && this.p1.evaluator.isInCancelWindow(),
      justBlockedOrHit: f.justBlockedOrHit,
    };
    f.justBlockedOrHit = false;

    const decision =
      this.mode === 'training'
        ? this.botAi.stepTrainingDummy(dt, this.training.dummyMode, obs)
        : this.botAi.stepVsBot(dt, this.botDifficulty, obs);

    this.botMoveDir.set(decision.moveX, 0, decision.moveZ);
    const hasMove = this.botMoveDir.lengthSq() > 1e-4;
    if (hasMove) this.botMoveDir.normalize();

    // Evasive Cancel
    if (
      EVASIVE_CANCEL_STATES.has(f.state) &&
      f.evasiveCooldown <= 0 &&
      decision.action === 'dash_evasive'
    ) {
      f.evasiveCooldown = EVASIVE_COOLDOWN_SEC;
      this.startEvasive(f, this.p1);
      return;
    }

    if (canCancel && decision.action) {
      const act = decision.action;
      if (act === 'dash_evasive' && f.dashCooldown <= 0) {
        this.startDash(f, this.p1, hasMove ? this.botMoveDir : null);
        return;
      }
      if (act === 'awakening' && moveset && f.awakening >= 100 && f.awakeningActiveSec <= 0) {
        this.startAwakening(f, this.p1, moveset.awakening);
        return;
      }
      const spIdx = SPECIAL_ACTIONS.indexOf(act);
      if (spIdx >= 0 && moveset?.specials[spIdx] && (f.specialCooldowns[spIdx] ?? 0) <= 0) {
        this.startSpecial(f, this.p1, spIdx, moveset.specials[spIdx]!);
        return;
      }
      if (act === 'heavy') {
        f.comboStep = 0;
        this.startAction(f, this.p1, 'Heavy_GuardBreak', 'ATTACK', 2, true);
        return;
      }
      if (act === 'm1') {
        this.startNextM1(f, this.p1, false);
        return;
      }
      if (act === 'block' && f.guard > 5) {
        this.startParryBlock(f, this.p1);
        return;
      }
    }

    this.stepFighterLocomotion(f, this.p1, this.botMoveDir, hasMove, decision.holdingBlock, dt, true);
  }

  private stepFighterLocomotion(
    f: FighterRuntime,
    opp: FighterRuntime,
    moveDir: THREE.Vector3,
    hasMove: boolean,
    holdingBlock: boolean,
    dt: number,
    autoFaceIdle: boolean,
  ): void {
    if (f.state === 'PARRY' && f.evaluator.isFinished()) {
      if (holdingBlock && f.guard > 5) {
        f.state = 'BLOCK';
        f.evaluator.playClip('Block_Idle', { blendFrames: 3 });
      } else {
        this.returnToNeutral(f, hasMove);
      }
    } else if (f.state === 'BLOCK' && (!holdingBlock || f.guard <= 0)) {
      this.returnToNeutral(f, hasMove);
    } else if (ONE_SHOT_STATES.has(f.state) && f.evaluator.isFinished()) {
      this.returnToNeutral(f, hasMove);
    }

    if (f.state === 'IDLE' || f.state === 'MOVE') {
      if (hasMove) {
        if (f.state !== 'MOVE') {
          f.state = 'MOVE';
          f.evaluator.playClip('AnimeSprint', { blendFrames: 5 });
        }
        const desiredYaw = Math.atan2(moveDir.x, moveDir.z);
        const yawDiff = wrapAngleRad(desiredYaw - f.yaw);
        const turnStep = yawDiff * Math.min(1, dt * 14);
        f.yaw = wrapAngleRad(f.yaw + turnStep);

        const speed = f.awakeningActiveSec > 0 ? SPRINT_SPEED * 1.12 : SPRINT_SPEED;
        f.vel.x = THREE.MathUtils.lerp(f.vel.x, moveDir.x * speed, Math.min(1, dt * 13));
        f.vel.z = THREE.MathUtils.lerp(f.vel.z, moveDir.z * speed, Math.min(1, dt * 13));
      } else {
        if (f.state !== 'IDLE') {
          f.state = 'IDLE';
          f.evaluator.playClip('Idle', { blendFrames: 6 });
        }
        f.vel.x *= Math.max(0, 1 - dt * 14);
        f.vel.z *= Math.max(0, 1 - dt * 14);
        if (autoFaceIdle) {
          const toOpp = Math.atan2(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
          const diff = wrapAngleRad(toOpp - f.yaw);
          f.yaw = wrapAngleRad(f.yaw + diff * Math.min(1, dt * 8));
        }
      }
    } else {
      const drag =
        f.state === 'DASH' || f.state === 'EVASIVE'
          ? 7.8
          : f.state === 'BLOCK' || f.state === 'PARRY'
            ? 18
            : f.state === 'LAUNCHED' && f.pos.y > 0.08
              ? 2.4
              : 8.5;
      const damp = Math.max(0, 1 - dt * drag);
      f.vel.x *= damp;
      f.vel.z *= damp;

      // Chunky flat-shaded square dust trail strictly during FlashStep_Dash
      if (f.state === 'DASH') {
        f.dashDustAccum += dt;
        if (f.dashDustAccum >= 0.048) {
          f.dashDustAccum = 0;
          this.vfx.spawnDashDustTrail(f.pos, f.yaw);
        }
      }

      // Chunky square dust scuffs while sliding backward from knockback on the ground
      if (
        (f.state === 'HITSTUN' || f.state === 'LAUNCHED' || f.state === 'GUARD_CRUSH') &&
        f.pos.y <= 0.06
      ) {
        const horizSpeedSq = f.vel.x * f.vel.x + f.vel.z * f.vel.z;
        if (horizSpeedSq > 4.8) {
          f.slideDustAccum += dt;
          if (f.slideDustAccum >= 0.058) {
            f.slideDustAccum = 0;
            this.vfx.spawnSlideDust(f.pos, f.vel.x, f.vel.z);
          }
        }
      }
    }

    // Lateral roll/banking strictly locked to 0 rad (upright Y-axis spine)
    f.turnBanking.step(0, dt);
  }

  // -------------------------------------------------------------------------
  // Action Starters
  // -------------------------------------------------------------------------

  private isNoCooldown(f: FighterRuntime): boolean {
    return this.mode === 'training' && this.training.noCooldown && f.slotId === 'p1';
  }

  private startDash(f: FighterRuntime, opp: FighterRuntime, dir: THREE.Vector3 | null): void {
    this.flushHitboxes(f);
    f.state = 'DASH';
    f.comboStep = 0;
    f.dashCooldown = DASH_COOLDOWN_SEC;
    f.dashDustAccum = 0;

    if (dir) {
      f.yaw = Math.atan2(dir.x, dir.z);
    } else {
      f.yaw = Math.atan2(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
    }

    f.evaluator.playClip('FlashStep_Dash', {
      blendFrames: 1,
      onFlushHitboxes: () => this.flushHitboxes(f),
    });
    if (f.slotId === 'p1') {
      this.juice.triggerDashFovPunch(9.5);
    }
    const el = ElementalVfxSystem.fighterIdToElement(f.fighter.spec.id);
    this.vfx.spawnDashRing(f.pos, f.yaw, el);
    this.vfx.spawnDashDustTrail(f.pos, f.yaw);
    this.audio.playDashWhoosh();
  }

  private startEvasive(f: FighterRuntime, opp: FighterRuntime): void {
    f.comboStep = 0;
    this.startAction(f, opp, 'Evasive_Cancel', 'EVASIVE', 0, true);
    if (f.slotId === 'p1') {
      this.juice.triggerDashFovPunch(11.5);
    }
    this.vfx.spawnEvasiveBurst(f.pos);
    this.audio.playEvasiveBurst();
  }

  private startParryBlock(f: FighterRuntime, opp: FighterRuntime): void {
    f.comboStep = 0;
    f.parryWindowFrames = PERFECT_PARRY_WINDOW_FRAMES;
    this.startAction(f, opp, 'Parry_Flash', 'PARRY', 1, true);
    f.vel.x = 0;
    f.vel.z = 0;
  }

  private startSpecial(
    f: FighterRuntime,
    opp: FighterRuntime,
    index: number,
    clipId: string,
  ): void {
    f.comboStep = 0;
    if (!this.isNoCooldown(f)) {
      f.specialCooldowns[index] = SPECIAL_COOLDOWN_DURATIONS[index] ?? 6.0;
    }
    this.startAction(f, opp, clipId, 'ATTACK', 2, true);
  }

  private startAwakening(f: FighterRuntime, opp: FighterRuntime, clipId: string): void {
    f.comboStep = 0;
    f.awakeningActiveSec = AWAKENING_DURATION_SEC;
    this.startAction(f, opp, clipId, 'AWAKENING', 3, true);
    f.vel.x = 0;
    f.vel.z = 0;
  }

  private startNextM1(
    f: FighterRuntime,
    opp: FighterRuntime,
    holdingJumpUp: boolean,
    onConsumeUppercutJump?: () => void,
  ): void {
    const inWindow = f.state === 'ATTACK' && f.evaluator.isInCancelWindow();
    const inGrace =
      !inWindow && f.m1ChainGraceSec > 0 && (f.state === 'IDLE' || f.state === 'MOVE');
    const chaining = inWindow || inGrace;
    if (inGrace) {
      f.comboStep = f.m1GraceStep;
    }
    const activeClip = inGrace ? f.m1GraceClipId : f.evaluator.getActiveClipId();
    f.m1ChainGraceSec = 0;

    let step = 1;
    let clipId = 'M1_1_Jab';
    if (chaining && activeClip === 'M1_4_Uppercut') {
      step = 5;
      clipId = 'M1_4_Downslam';
    } else if (chaining && f.comboStep === 1) {
      step = 2;
      clipId = 'M1_2_Cross';
    } else if (chaining && f.comboStep === 2) {
      step = 3;
      clipId = 'M1_3_Roundhouse';
    } else if (chaining && f.comboStep === 3) {
      step = 4;
      clipId = holdingJumpUp ? 'M1_4_Uppercut' : 'M1_4_Downslam';
      if (holdingJumpUp) {
        onConsumeUppercutJump?.();
      }
    }

    f.comboStep = step;
    this.startAction(f, opp, clipId, 'ATTACK', step === 1 ? 2 : 1, true);
  }

  private startAction(
    f: FighterRuntime,
    opp: FighterRuntime,
    clipId: string,
    state: CombatFighterState,
    blendFrames: number,
    faceTarget: boolean,
  ): void {
    this.flushHitboxes(f);
    f.state = state;

    if (faceTarget) {
      const distToOpp = f.pos.distanceTo(opp.pos);
      if (f.slotId === 'p2' || this.lockedOn || distToOpp < SPECIAL_FACE_RANGE) {
        f.yaw = Math.atan2(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
      }
    }

    f.evaluator.playClip(clipId, {
      blendFrames,
      onFlushHitboxes: () => this.flushHitboxes(f),
    });

    // Pre-Impact Charge Telegraph: glowing elemental orb on active hand/body + expanding ground ring
    const meta = this.clipMeta.get(clipId);
    if (
      meta &&
      (meta.category === 'heavy' || meta.category === 'special' || meta.category === 'ultimate')
    ) {
      const el = ElementalVfxSystem.fighterIdToElement(f.fighter.spec.id);
      const handBone = f.fighter.bones.get('JNT_Hand_R') ?? f.fighter.bones.get('JNT_UpperTorso');
      if (handBone) {
        handBone.getWorldPosition(this.scratchHitPos);
      } else {
        this.scratchHitPos.set(
          f.pos.x + Math.sin(f.yaw) * 0.45,
          f.pos.y + 1.25,
          f.pos.z + Math.cos(f.yaw) * 0.45,
        );
      }
      const telegraphDur = meta.category === 'ultimate' ? 0.55 : 0.38;
      this.vfx.spawnChargeTelegraph(this.scratchHitPos, f.pos, el, telegraphDur);
    }
  }

  private returnToNeutral(f: FighterRuntime, hasMove: boolean): void {
    this.flushHitboxes(f);
    const wasDash = f.state === 'DASH';
    if (f.state === 'ATTACK' && f.comboStep >= 1 && f.comboStep <= 4) {
      f.m1ChainGraceSec = M1_CHAIN_GRACE_SEC;
      f.m1GraceStep = f.comboStep;
      f.m1GraceClipId = f.evaluator.getActiveClipId();
    }
    f.comboStep = 0;
    if (hasMove) {
      f.state = 'MOVE';
      // Snap cleanly back to upright posture the moment FlashStep_Dash ends
      f.evaluator.playClip('AnimeSprint', { blendFrames: wasDash ? 2 : 5 });
    } else {
      f.state = 'IDLE';
      f.evaluator.playClip('Idle', { blendFrames: wasDash ? 2 : 6 });
    }
  }

  // -------------------------------------------------------------------------
  // Clip Event Dispatch (Root Impulse, SFX, Elemental VFX, Teleport, Hitboxes)
  // -------------------------------------------------------------------------

  private handleClipEvents(
    f: FighterRuntime,
    opp: FighterRuntime,
    events: readonly CombatClipEvent[],
  ): void {
    const element = ElementalVfxSystem.fighterIdToElement(f.fighter.spec.id);
    const activeClipId = f.evaluator.getActiveClipId() ?? '';

    for (const ev of events) {
      if (ev.type === 'root_impulse') {
        const rawSpeed = Number(ev.payload?.['forwardSpeed'] ?? 0);
        if (rawSpeed !== 0) {
          // Tune FlashStep_Dash burst for deliberate, controllable JJS neutral spacing
          const speed = activeClipId === 'FlashStep_Dash' ? rawSpeed * 0.82 : rawSpeed;
          f.vel.x = Math.sin(f.yaw) * speed;
          f.vel.z = Math.cos(f.yaw) * speed;
        }
      } else if (ev.type === 'sfx') {
        const sfxId = ev.id ?? '';
        this.playClipSfx(sfxId, element);
        // Crisp 4-point starburst glint right before peak impact on heavy swings/finishers
        if (sfxId === 'swing_heavy') {
          const bone = f.fighter.bones.get('JNT_Hand_R') ?? f.fighter.bones.get('JNT_Foot_R');
          if (bone) {
            bone.getWorldPosition(this.scratchHitPos);
          } else {
            this.scratchHitPos.set(
              f.pos.x + Math.sin(f.yaw) * 0.7,
              f.pos.y + 1.3,
              f.pos.z + Math.cos(f.yaw) * 0.7,
            );
          }
          this.vfx.spawnStarburstGlint(this.scratchHitPos, element, 2.05);
        }
      } else if (ev.type === 'vfx') {
        this.handleClipVfx(f, opp, ev);
      } else if (ev.type === 'teleport_followup') {
        this.handleTeleportFollowup(f, opp, ev, element);
      } else if (ev.type === 'hitbox_on') {
        const id = `${f.slotId}_${ev.id ?? 'hit'}`;
        const bone = (ev.payload?.['bone'] as JointBoneName | undefined) ?? 'JNT_Hand_L';
        const radius = Number(ev.payload?.['radius'] ?? 0.55);
        const rawDamage = Number(ev.payload?.['damage'] ?? 8);
        const damage = Math.round(rawDamage * (f.awakeningActiveSec > 0 ? 1.2 : 1.0));
        const guardDamage = Number(ev.payload?.['guardDamage'] ?? 14);
        const hitstopMs = Number(ev.payload?.['hitstopMs'] ?? 55);
        const knockback = Number(ev.payload?.['knockback'] ?? 5);
        const impactFrames = Number(ev.payload?.['impactFrames'] ?? 0);

        f.attackMeta.hitboxId = id;
        f.attackMeta.bone = bone;
        f.attackMeta.knockback = knockback;
        f.attackMeta.impactFrames = impactFrames;
        f.attackMeta.flags.launch = ev.payload?.['launch'] === true;
        f.attackMeta.flags.guardBreak = ev.payload?.['guardBreak'] === true;
        f.attackMeta.flags.blackFlash = ev.payload?.['blackFlash'] === true;

        // Spawn bold semi-transparent white/light-grey JJS crescent wind-slash ring on every strike
        this.spawnStrikeWindSlash(f, activeClipId, element, damage >= 11 || f.attackMeta.flags.guardBreak);

        this.hitboxSystem.registerHitbox({
          id,
          ownerId: f.slotId,
          volume: { center: f.pos.clone().setY(f.pos.y + 1.25), radius },
          damage,
          guardDamage,
          hitstopMs,
          guardBreaks: f.attackMeta.flags.guardBreak,
          hitTargets: new Set<string>(),
        });
      } else if (ev.type === 'hitbox_off') {
        const id = ev.id ? `${f.slotId}_${ev.id}` : f.attackMeta.hitboxId;
        if (id) {
          this.hitboxSystem.removeHitbox(id);
        }
        if (f.attackMeta.hitboxId === id) {
          f.attackMeta.hitboxId = null;
        }
      }
    }
  }

  private spawnStrikeWindSlash(
    f: FighterRuntime,
    clipId: string,
    element: ElementType,
    isHeavyStrike: boolean,
  ): void {
    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    this.scratchPos.set(f.pos.x + fwdX * 0.55, f.pos.y + 1.18, f.pos.z + fwdZ * 0.55);

    if (clipId === 'M1_1_Jab') {
      this.vfx.spawnWindSlashRing(this.scratchPos, f.yaw, {
        tiltX: 0.14,
        rollZ: -0.22,
        scale: 1.45,
        duration: 0.30,
        spinSpeed: 4.0,
      });
    } else if (clipId === 'M1_2_Cross') {
      this.vfx.spawnWindSlashRing(this.scratchPos, f.yaw, {
        tiltX: -0.12,
        rollZ: 0.24,
        scale: 1.55,
        duration: 0.32,
        spinSpeed: -4.2,
      });
    } else if (clipId === 'M1_3_Roundhouse') {
      this.vfx.spawnWindSlashRing(this.scratchPos, f.yaw, {
        tiltX: 0.06,
        rollZ: -0.26,
        scale: 1.78,
        duration: 0.34,
        spinSpeed: 4.8,
      });
    } else if (clipId === 'M1_4_Uppercut') {
      this.vfx.spawnWindSlashRing(this.scratchPos, f.yaw, {
        tiltX: 0.12,
        rollZ: 1.28,
        scale: 1.85,
        duration: 0.36,
        spinSpeed: 3.4,
      });
      this.vfx.spawnStarburstGlint(this.scratchPos, element, 2.0);
    } else if (clipId === 'M1_4_Downslam') {
      this.vfx.spawnWindSlashRing(this.scratchPos, f.yaw, {
        tiltX: 0.24,
        rollZ: -1.32,
        scale: 1.95,
        duration: 0.38,
        spinSpeed: -3.6,
      });
      this.vfx.spawnStarburstGlint(this.scratchPos, element, 2.1);
    } else {
      // Heavy_GuardBreak, Specials, Teleport Chains
      this.vfx.spawnWindSlashRing(this.scratchPos, f.yaw, {
        tiltX: isHeavyStrike ? 0.18 : 0.12,
        rollZ: isHeavyStrike ? -0.35 : 0.22,
        scale: isHeavyStrike ? 2.0 : 1.65,
        duration: isHeavyStrike ? 0.38 : 0.32,
        spinSpeed: isHeavyStrike ? 4.4 : 3.8,
      });
      if (isHeavyStrike) {
        this.vfx.spawnStarburstGlint(this.scratchPos, element, 2.25);
      }
    }
  }

  private playClipSfx(id: string, element: ElementType): void {
    switch (id) {
      case 'swing_light':
        this.audio.playWhoosh(false);
        break;
      case 'swing_heavy':
        this.audio.playWhoosh(true);
        break;
      case 'dash_whoosh':
        this.audio.playDashWhoosh();
        break;
      case 'footstep_l':
      case 'footstep_r':
        this.audio.playFootstep();
        break;
      case 'parry_ting':
        this.audio.playParryPing();
        break;
      case 'black_flash':
        this.audio.playBlackFlash();
        break;
      case 'awakening_roar':
        this.audio.playAwakeningRoar(element);
        break;
      default:
        break;
    }
  }

  private handleClipVfx(
    f: FighterRuntime,
    opp: FighterRuntime,
    ev: CombatClipEvent,
  ): void {
    const id = ev.id ?? '';
    this.vfx.triggerClipVfxEvent(id, f.fighter, f.pos, f.yaw, opp.pos, ev.payload);

    // Trigger elemental audio accents & camera juice for signature VFX events
    if (id === 'ember_trail' || id === 'flame_pillar' || id === 'flare_arc') {
      this.audio.playFireCrackle();
    } else if (id === 'frost_blink' || id === 'frost_ring' || id === 'ice_lance_form' || id === 'ice_pillar_form') {
      this.audio.playFrostChime();
    } else if (id === 'void_trail' || id === 'void_charge' || id === 'void_tether' || id === 'void_shockwave') {
      this.audio.playVoidHum();
    } else if (id === 'void_pull') {
      // Gravity Pull physically draws the opponent closer if within range
      const dist = f.pos.distanceTo(opp.pos);
      if (dist > 1.5 && dist < 8.5 && opp.state !== 'KO') {
        this.scratchDir.subVectors(f.pos, opp.pos).setY(0).normalize();
        opp.vel.addScaledVector(this.scratchDir, 9.5);
      }
      this.audio.playVoidHum();
    } else if (id === 'ground_crack' || id === 'void_shockwave' || id === 'ice_pillar_slam') {
      this.juice.addTrauma(0.45);
    } else if (id === 'awakening_burst') {
      this.hitstop.trigger(100, false);
      this.juice.addTrauma(0.75);
      this.juice.triggerHitFovPunch(-8.5);
      this.juice.triggerImpactFrames(3);
    }
  }

  private handleTeleportFollowup(
    f: FighterRuntime,
    opp: FighterRuntime,
    ev: CombatClipEvent,
    element: ElementType,
  ): void {
    const mode = String(ev.payload?.['mode'] ?? 'behind');
    const distance = Number(ev.payload?.['distance'] ?? 1.3);

    this.scratchDir.subVectors(opp.pos, f.pos).setY(0);
    if (this.scratchDir.lengthSq() < 1e-4) {
      this.scratchDir.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    }
    this.scratchDir.normalize();
    if (mode !== 'behind') {
      this.scratchDir.negate();
    }

    // Departure afterimage + elemental ring
    this.vfx.spawnAfterimage(f.pos, f.yaw, element);
    this.vfx.spawnDashRing(f.pos, f.yaw, element);

    // Arena raycast anti-clipping resolution
    const arrival = this.teleportResolver.resolveArrival({
      targetPosition: this.scratchTarget.set(opp.pos.x, 1.0, opp.pos.z),
      launchDirection: this.scratchDir,
      desiredDistance: distance,
      wallClearance: FIGHTER_RADIUS + 0.35,
      arenaColliders: this.arena.colliders,
    });

    f.pos.set(arrival.position.x, 0, arrival.position.z);
    clampToArenaAndObstacles(f.pos, FIGHTER_RADIUS, this.arena.boundsRadius, this.arena.obstacles);
    f.prevPos.copy(f.pos);
    f.vel.set(0, 0, 0);
    f.yaw = Math.atan2(opp.pos.x - f.pos.x, opp.pos.z - f.pos.z);
    f.prevYaw = f.yaw;
    f.state = 'CINEMATIC_FOLLOWUP';

    // Arrival VFX + audio
    this.vfx.spawnDashRing(f.pos, f.yaw, element);
    if (f.slotId === 'p1') {
      this.juice.triggerDashFovPunch(12);
    }
    if (element === 'fire') this.audio.playFireCrackle();
    else if (element === 'frost') this.audio.playFrostChime();
    else if (element === 'void') this.audio.playVoidHum();
    else this.audio.playDashWhoosh();
  }

  // -------------------------------------------------------------------------
  // Hit Resolution (Perfect Parry, Guard / Guard Break, Black Flash, KO)
  // -------------------------------------------------------------------------

  private evaluateCombatHits(): void {
    this.updateFighterHitbox(this.p1);
    this.updateFighterHitbox(this.p2);

    const p1Hurt = this.hurtboxes[0]!;
    p1Hurt.volume.center.set(this.p1.pos.x, this.p1.pos.y + 1.18, this.p1.pos.z);
    p1Hurt.invulnerable = this.p1.state === 'EVASIVE' || this.p1.state === 'KO';

    const p2Hurt = this.hurtboxes[1]!;
    p2Hurt.volume.center.set(this.p2.pos.x, this.p2.pos.y + 1.18, this.p2.pos.z);
    p2Hurt.invulnerable = this.p2.state === 'EVASIVE' || this.p2.state === 'KO';

    const hits = this.hitboxSystem.evaluate(this.hurtboxes);
    for (const hit of hits) {
      const attacker = hit.attackerId === 'p1' ? this.p1 : this.p2;
      const defender = hit.defenderId === 'p1' ? this.p1 : this.p2;
      this.resolveSingleHit(attacker, defender, hit.damage, hit.guardDamage, hit.hitstopMs);
    }
  }

  private resolveSingleHit(
    attacker: FighterRuntime,
    defender: FighterRuntime,
    damage: number,
    guardDamage: number,
    hitstopMs: number,
  ): void {
    const flags = attacker.attackMeta.flags;
    const element = ElementalVfxSystem.fighterIdToElement(attacker.fighter.spec.id);
    this.scratchHitPos.set(
      THREE.MathUtils.lerp(attacker.pos.x, defender.pos.x, 0.72),
      THREE.MathUtils.lerp(attacker.pos.y, defender.pos.y, 0.72) + 1.28,
      THREE.MathUtils.lerp(attacker.pos.z, defender.pos.z, 0.72),
    );

    // 1. Check 4-frame Perfect Parry!
    if (defender.state === 'PARRY' && defender.parryWindowFrames > 0) {
      defender.parryWindowFrames = 0;
      defender.justBlockedOrHit = true;
      defender.awakening = Math.min(100, defender.awakening + 15);
      this.flushHitboxes(attacker);
      attacker.state = 'HITSTUN';
      attacker.hitstunSec = 0.55;
      attacker.evaluator.playClip('Hitstun_Heavy', { blendFrames: 1 });
      this.lastHitDefender = attacker.slotId;

      this.hitstop.trigger(95, false);
      this.juice.addTrauma(0.55);
      this.juice.triggerHitFovPunch(-7);
      this.vfx.spawnParryFlash(this.scratchHitPos);
      this.audio.playParryPing();

      this.onDamage?.({
        amount: 0,
        worldPos: new THREE.Vector3(defender.pos.x, 2.0, defender.pos.z),
        isHeavy: true,
        comboCount: this.comboCount,
        label: 'PARRY',
      });
      return;
    }

    // 2. Check Guard / Block
    const isBlocking = defender.state === 'BLOCK' || defender.state === 'PARRY';
    if (isBlocking) {
      defender.guard = Math.max(0, defender.guard - guardDamage);
      defender.guardRegenDelay = GUARD_REGEN_DELAY_SEC;
      defender.justBlockedOrHit = true;
      defender.hitFlash = 0.45;

      const guardBroken = flags.guardBreak || defender.guard <= 0;
      if (guardBroken) {
        defender.guard = 0;
        defender.state = 'GUARD_CRUSH';
        defender.hitstunSec = GUARD_CRUSH_FRAMES / 60;
        defender.evaluator.playClip('Guard_Break_Stagger', { blendFrames: 1 });
        this.lastHitDefender = defender.slotId;

        this.hitstop.trigger(115, false);
        this.juice.addTrauma(0.8);
        this.juice.triggerHitFovPunch(-8.5);
        this.juice.triggerImpactFrames(2);
        this.vfx.spawnGuardShatter(this.scratchHitPos);
        this.audio.playGuardBreak();

        this.onDamage?.({
          amount: Math.round(damage * 0.5),
          worldPos: new THREE.Vector3(defender.pos.x, 2.0, defender.pos.z),
          isHeavy: true,
          comboCount: this.comboCount,
          label: 'GUARD BREAK',
        });
        defender.hp = Math.max(0, defender.hp - Math.round(damage * 0.5));
        if (defender.hp <= 0) {
          this.handleZeroHp(defender);
        }
        return;
      }

      // Blocked cleanly — minor pushback, dull audio, no HP loss
      this.scratchRecoilDir.subVectors(defender.pos, attacker.pos).setY(0).normalize();
      defender.vel.copy(this.scratchRecoilDir).multiplyScalar(2.6);
      this.hitstop.trigger(Math.min(45, hitstopMs), false);
      this.vfx.spawnHitSpark(this.scratchHitPos, false, 'neutral');
      this.audio.playBlockHit();
      return;
    }

    // 3. Clean Hit!
    defender.hp = Math.max(0, defender.hp - damage);
    defender.timeSinceHit = 0;
    defender.hitFlash = 1.0;
    defender.justBlockedOrHit = true;
    this.lastHitDefender = defender.slotId;

    // Awakening meter gain on dealing & taking damage
    if (attacker.awakeningActiveSec <= 0) {
      attacker.awakening = Math.min(100, attacker.awakening + (flags.blackFlash ? 18 : 9));
    }
    if (defender.awakeningActiveSec <= 0) {
      defender.awakening = Math.min(100, defender.awakening + 11);
    }

    const attackerClip = attacker.evaluator.getActiveClipId() ?? '';
    const isFinisherLaunch =
      flags.launch ||
      attackerClip === 'M1_4_Uppercut' ||
      attackerClip === 'M1_4_Downslam' ||
      attackerClip === 'Vex_S3_RiftSlam' ||
      attackerClip === 'Vex_S2_BlackFlash' ||
      attackerClip === 'Kai_S2_FlareKick';
    const isHeavy = damage >= 11 || flags.blackFlash || isFinisherLaunch;

    let reactionClip = 'Hitstun_Light';
    let nextState: CombatFighterState = 'HITSTUN';
    let stunSec = 0.34;

    if (flags.guardBreak) {
      reactionClip = 'Guard_Break_Stagger';
      nextState = 'GUARD_CRUSH';
      stunSec = GUARD_CRUSH_FRAMES / 60;
    } else if (isFinisherLaunch) {
      reactionClip = 'Knockback_Air';
      nextState = 'LAUNCHED';
      stunSec = 0.78;
    } else if (isHeavy) {
      reactionClip = 'Hitstun_Heavy';
      nextState = 'HITSTUN';
      stunSec = 0.54;
    }

    this.flushHitboxes(defender);
    defender.state = nextState;
    defender.hitstunSec = stunSec;
    defender.evaluator.playClip(reactionClip, { blendFrames: 1 });

    if (attacker.slotId === 'p1') {
      this.comboCount++;
      this.comboTimer = 0;
    }

    this.scratchRecoilDir.subVectors(defender.pos, attacker.pos).setY(0);
    if (this.scratchRecoilDir.lengthSq() < 1e-4) {
      this.scratchRecoilDir.set(Math.sin(attacker.yaw), 0, Math.cos(attacker.yaw));
    } else {
      this.scratchRecoilDir.normalize();
    }

    // Stronger, higher-arc knockback launches on signature JJS finishers
    let horizKb = attacker.attackMeta.knockback;
    let launchVelY = 0;
    if (attackerClip === 'M1_4_Uppercut') {
      horizKb = Math.max(horizKb, 5.2);
      launchVelY = 9.4;
    } else if (attackerClip === 'M1_4_Downslam') {
      horizKb = Math.max(horizKb * 1.45, 10.5);
      launchVelY = 7.4;
      this.vfx.spawnGroundDebrisSlabs(defender.pos, 8, 1.5);
    } else if (attackerClip === 'Vex_S3_RiftSlam') {
      horizKb = Math.max(horizKb * 1.4, 11.5);
      launchVelY = 9.0;
      this.vfx.spawnGroundDebrisSlabs(defender.pos, 9, 1.75);
    } else if (attackerClip === 'Vex_S2_BlackFlash' || flags.blackFlash) {
      horizKb = Math.max(horizKb * 1.32, 15.5);
      launchVelY = 8.4;
    } else if (attackerClip === 'Kai_S2_FlareKick') {
      horizKb = Math.max(horizKb * 1.55, 10.2);
      launchVelY = 8.2;
    } else if (flags.launch) {
      horizKb = Math.max(horizKb * 1.25, 6.2);
      launchVelY = 7.8;
    }

    defender.vel.set(
      this.scratchRecoilDir.x * horizKb,
      launchVelY > 0 ? launchVelY : defender.vel.y,
      this.scratchRecoilDir.z * horizKb,
    );

    const finalHitstop = flags.blackFlash
      ? 140
      : isHeavy
        ? THREE.MathUtils.clamp(hitstopMs, 85, 100)
        : hitstopMs;
    this.hitstop.trigger(finalHitstop, launchVelY > 0 || defender.pos.y > 0.1);
    this.juice.addTrauma(flags.blackFlash ? 1.0 : isHeavy ? 0.72 : 0.42);
    this.juice.triggerHitFovPunch(flags.blackFlash ? -9.5 : isHeavy ? -8.2 : -5.5);
    this.juice.applyDirectionalRecoil(this.scratchRecoilDir, flags.blackFlash ? 4.2 : isHeavy ? 3.2 : 1.9);

    const impactFrames = flags.blackFlash
      ? 3
      : flags.guardBreak
        ? 2
        : attacker.attackMeta.impactFrames;
    if (impactFrames >= 2) {
      this.juice.triggerImpactFrames(impactFrames);
    }

    if (flags.blackFlash) {
      this.vfx.spawnBlackFlash(this.scratchHitPos);
      this.audio.playBlackFlash();
    } else {
      this.vfx.spawnHitSpark(this.scratchHitPos, isHeavy, element);
      // 3-tier impact audio: Light Punch / Medium (kicks, crosses) / Heavy finisher & slam
      const isKick = attacker.attackMeta.bone.startsWith('JNT_Foot') || attacker.attackMeta.bone.startsWith('JNT_LowerLeg');
      if (isFinisherLaunch || flags.guardBreak || damage >= 13) {
        this.audio.playHeavyHit();
      } else if (isHeavy || isKick || damage >= 10) {
        this.audio.playMediumHit();
      } else {
        this.audio.playLightHit();
      }
    }

    this.onDamage?.({
      amount: damage,
      worldPos: new THREE.Vector3(defender.pos.x, defender.pos.y + 1.95, defender.pos.z),
      isHeavy,
      comboCount: attacker.slotId === 'p1' ? this.comboCount : 0,
      label: flags.blackFlash ? `BLACK FLASH -${damage}` : undefined,
    });

    if (defender.hp <= 0) {
      this.handleZeroHp(defender);
    }
  }

  private handleZeroHp(defender: FighterRuntime): void {
    if (this.mode === 'training') {
      defender.hp = MAX_HP;
      return;
    }
    this.triggerKo(defender);
  }

  private updateFighterHitbox(f: FighterRuntime): void {
    if (!f.attackMeta.hitboxId) return;
    const bone = f.fighter.bones.get(f.attackMeta.bone);
    if (bone) {
      bone.getWorldPosition(this.scratchHitPos);
      this.hitboxSystem.updateHitboxCenter(f.attackMeta.hitboxId, this.scratchHitPos);
    }
  }

  private flushHitboxes(f: FighterRuntime): void {
    this.hitboxSystem.flushOwnerHitboxes(f.slotId);
    f.attackMeta.hitboxId = null;
  }

  private stepFighterPhysics(f: FighterRuntime, dt: number): void {
    f.pos.x += f.vel.x * dt;
    f.pos.z += f.vel.z * dt;

    if (f.pos.y > 0 || f.vel.y > 0) {
      f.vel.y -= AIR_GRAVITY * dt;
      f.pos.y += f.vel.y * dt;
      if (f.pos.y <= 0) {
        const landingImpact = Math.abs(f.vel.y);
        f.pos.y = 0;
        f.vel.y = 0;
        if (landingImpact > 3.5) {
          this.vfx.spawnDustBurst(f.pos, 9, 1.15);
        }
      }
    }

    clampToArenaAndObstacles(f.pos, FIGHTER_RADIUS, this.arena.boundsRadius, this.arena.obstacles);
  }

  private resolveFighterSeparation(): void {
    const dx = this.p2.pos.x - this.p1.pos.x;
    const dz = this.p2.pos.z - this.p1.pos.z;
    const minSep = FIGHTER_RADIUS * 1.95;
    const distSq = dx * dx + dz * dz;
    if (distSq < minSep * minSep && distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const overlap = (minSep - dist) * 0.5;
      const nx = dx / dist;
      const nz = dz / dist;
      this.p1.pos.x -= nx * overlap;
      this.p1.pos.z -= nz * overlap;
      this.p2.pos.x += nx * overlap;
      this.p2.pos.z += nz * overlap;
    }
  }

  private syncRigMatrix(f: FighterRuntime): void {
    f.fighter.root.position.copy(f.pos);
    f.fighter.root.rotation.set(0, f.yaw, 0);
    f.evaluator.applyToRig(1, 0, 0, 'horizontal');
    f.fighter.root.updateMatrixWorld(true);
  }

  private applyFighterVisual(
    f: FighterRuntime,
    shadow: THREE.Mesh,
    alpha: number,
    vibOffset: number,
    vibAxis: 'horizontal' | 'vertical',
  ): void {
    this.scratchPos.lerpVectors(f.prevPos, f.pos, alpha);
    const yawDelta = wrapAngleRad(f.yaw - f.prevYaw);
    f.fighter.root.position.copy(this.scratchPos);
    f.fighter.root.rotation.set(0, f.prevYaw + yawDelta * alpha, 0);
    shadow.position.set(this.scratchPos.x, 0.015, this.scratchPos.z);
    const shadowScale = 1 / (1 + Math.max(0, this.scratchPos.y) * 0.28);
    shadow.scale.setScalar(shadowScale);

    f.evaluator.applyToRig(
      alpha,
      0,
      vibOffset,
      vibAxis,
    );
    f.fighter.setHitFlash(f.hitFlash);
  }
}
