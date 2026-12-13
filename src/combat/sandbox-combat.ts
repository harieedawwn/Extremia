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
import type { FighterInstance } from '../fighters/index.ts';
import type { CombatAction, PcKeyboardController } from '../input/index.ts';
import type { CombatJuiceController, HitVfxPool } from '../vfx/index.ts';
import { HitboxSystem } from './hitbox-system.ts';
import { HitstopController, type HitstopStepResult } from './hitstop.ts';
import type { OrbitCameraController } from './orbit-camera.ts';
import { TeleportSafetyResolver } from './teleport-safety.ts';
import {
  EVASIVE_COOLDOWN_SEC,
  GUARD_CRUSH_FRAMES,
  MAX_HP,
  type CombatFighterState,
  type HurtboxVolume,
} from './types.ts';

export interface DamageEvent {
  amount: number;
  worldPos: THREE.Vector3;
  isHeavy: boolean;
  comboCount: number;
}

export interface SandboxHudState {
  p1Name: string;
  p2Name: string;
  arenaName: string;
  p1Hp: number;
  p2Hp: number;
  maxHp: number;
  p1State: CombatFighterState;
  p1ClipId: string;
  p1Frame: number;
  lockedOn: boolean;
  comboCount: number;
  debugFrozen: boolean;
  /** Active P1 fighter signature moveset (keys 1-5 + R). */
  p1Moveset: FighterMoveset | null;
}

interface AttackFlags {
  launch: boolean;
  guardBreak: boolean;
  blackFlash: boolean;
}

export interface SandboxCombatConfig {
  p1: FighterInstance;
  p2: FighterInstance;
  arena: PlayableArenaInstance;
  keyboard: PcKeyboardController;
  cameraController: OrbitCameraController;
  juice: CombatJuiceController;
  vfxPool: HitVfxPool;
  audio: CombatAudioEngine;
  onDamage?: (ev: DamageEvent) => void;
}

const FIGHTER_RADIUS = 0.52;
const SPRINT_SPEED = 7.4;
const DASH_COOLDOWN_SEC = 0.52;
const DUMMY_REGEN_DELAY_SEC = 4.0;
const DUMMY_REGEN_RATE = 28;
const COMBO_RESET_SEC = 1.8;
const SPECIAL_FACE_RANGE = 6.5;
/** Time after an M1 clip ends during which the next J press still continues the chain. */
const M1_CHAIN_GRACE_SEC = 0.4;

const SPECIAL_ACTIONS: readonly CombatAction[] = [
  'special_1',
  'special_2',
  'special_3',
  'special_4',
  'special_5',
];

/** States that play a one-shot clip and return to neutral when it finishes. */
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

/** States that can burst out with Evasive_Cancel (Evasive / Ragdoll Cancel). */
const EVASIVE_CANCEL_STATES: ReadonlySet<CombatFighterState> = new Set<CombatFighterState>([
  'HITSTUN',
  'LAUNCHED',
  'GUARD_CRUSH',
]);

const BLINK_VFX_IDS: ReadonlySet<string> = new Set([
  'ember_trail',
  'ember_vanish',
  'ember_appear',
  'frost_blink',
  'frost_shatter',
  'frost_appear',
  'void_trail',
  'crimson_lightning',
  'evasive_burst',
  'frost_ring',
]);

const IMPACT_VFX_IDS: ReadonlySet<string> = new Set([
  'ground_crack',
  'void_shockwave',
  'ice_pillar_slam',
  'land_dust',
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

/**
 * Playable 3rd-Person Combat Sandbox Controller (Milestone 2):
 * Supports live hot-swapping of P1 Fighter, P2 Fighter/Dummy, and Arena without page reload.
 */
export class SandboxCombatController {
  private p1: FighterInstance;
  private p2: FighterInstance;
  private arena: PlayableArenaInstance;
  private readonly keyboard: PcKeyboardController;
  private readonly cameraController: OrbitCameraController;
  private readonly juice: CombatJuiceController;
  private readonly vfxPool: HitVfxPool;
  private readonly audio: CombatAudioEngine;
  private readonly onDamage?: (ev: DamageEvent) => void;

  public readonly p1Evaluator = new CombatPoseEvaluator();
  private readonly p2Evaluator = new CombatPoseEvaluator();
  private readonly turnBanking = new TurnBankingController();
  private readonly hitboxSystem = new HitboxSystem();
  private readonly hitstop = new HitstopController();

  private p1State: CombatFighterState = 'IDLE';
  private p1Hp = MAX_HP;
  private readonly p1Pos = new THREE.Vector3();
  private readonly p1PrevPos = new THREE.Vector3();
  private readonly p1Vel = new THREE.Vector3();
  private p1Yaw = 0;
  private p1PrevYaw = 0;
  private p1DashCooldown = 0;
  private p1ComboStep = 0;
  private p1EvasiveCooldown = 0;
  private m1ChainGraceSec = 0;
  private m1GraceStep = 0;
  private m1GraceClipId: string | null = null;
  private lockedOn = false;
  private debugFrozen = false;

  private activeAttackHitboxId: string | null = null;
  private activeAttackBone: JointBoneName = 'JNT_Hand_L';
  private activeAttackKnockback = 4.5;
  private activeAttackImpactFrames = 0;
  private readonly activeAttackFlags: AttackFlags = {
    launch: false,
    guardBreak: false,
    blackFlash: false,
  };
  private readonly teleportResolver = new TeleportSafetyResolver();
  private readonly clipMeta = new Map<string, CombatAnimationClip>();
  private p2Reacting = false;

  private p2Hp = MAX_HP;
  private readonly p2Pos = new THREE.Vector3();
  private readonly p2PrevPos = new THREE.Vector3();
  private readonly p2Vel = new THREE.Vector3();
  private p2Yaw = Math.PI;
  private p2PrevYaw = Math.PI;
  private p2HitFlash = 0;
  private p2HitstunSec = 0;
  private p2TimeSinceHit = 0;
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
  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchHitPos = new THREE.Vector3();
  private readonly scratchRecoilDir = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchTarget = new THREE.Vector3();
  private readonly hurtboxes: HurtboxVolume[];

  constructor(config: SandboxCombatConfig) {
    this.p1 = config.p1;
    this.p2 = config.p2;
    this.arena = config.arena;
    this.keyboard = config.keyboard;
    this.cameraController = config.cameraController;
    this.juice = config.juice;
    this.vfxPool = config.vfxPool;
    this.audio = config.audio;
    this.onDamage = config.onDamage;

    for (const clip of COMBAT_ANIMATION_CLIPS) {
      this.p1Evaluator.registerClip(clip);
      this.p2Evaluator.registerClip(clip);
      this.clipMeta.set(clip.id, clip);
    }

    this.p1Evaluator.bindRig(this.p1.bones);
    this.p2Evaluator.bindRig(this.p2.bones);

    this.p1Pos.copy(this.arena.spawns.p1);
    this.p1PrevPos.copy(this.p1Pos);
    this.p2Pos.copy(this.arena.spawns.p2);
    this.p2PrevPos.copy(this.p2Pos);

    this.p1Yaw = Math.atan2(this.p2Pos.x - this.p1Pos.x, this.p2Pos.z - this.p1Pos.z);
    this.p1PrevYaw = this.p1Yaw;
    this.p2Yaw = Math.atan2(this.p1Pos.x - this.p2Pos.x, this.p1Pos.z - this.p2Pos.z);
    this.p2PrevYaw = this.p2Yaw;

    this.p1Evaluator.playClip('Idle', { blendFrames: 0 });
    this.p2Evaluator.playClip('Idle', { blendFrames: 0 });

    this.hurtboxes = [
      {
        ownerId: 'p2',
        volume: { center: new THREE.Vector3(), radius: 0.62 },
        invulnerable: false,
      },
    ];

    this.applyVisualTransforms(1);
  }

  public swapP1(nextP1: FighterInstance): void {
    this.flushP1Hitboxes();
    this.p1 = nextP1;
    this.p1Evaluator.bindRig(this.p1.bones);
    this.p1State = 'IDLE';
    this.p1ComboStep = 0;
    this.p1Vel.set(0, 0, 0);
    if (!this.debugFrozen) {
      this.p1Evaluator.playClip('Idle', { blendFrames: 0 });
    }
    this.applyVisualTransforms(1);
  }

  public swapP2(nextP2: FighterInstance): void {
    this.p2 = nextP2;
    this.p2Evaluator.bindRig(this.p2.bones);
    this.p2Hp = MAX_HP;
    this.p2HitFlash = 0;
    this.p2HitstunSec = 0;
    this.p2Reacting = false;
    this.p2Vel.set(0, 0, 0);
    this.p2Evaluator.playClip('Idle', { blendFrames: 0 });
    this.applyVisualTransforms(1);
  }

  public swapArena(nextArena: PlayableArenaInstance): void {
    this.arena = nextArena;
    this.p1Pos.copy(nextArena.spawns.p1);
    this.p1PrevPos.copy(this.p1Pos);
    this.p2Pos.copy(nextArena.spawns.p2);
    this.p2PrevPos.copy(this.p2Pos);
    this.p1Vel.set(0, 0, 0);
    this.p2Vel.set(0, 0, 0);
    this.p1Yaw = Math.atan2(this.p2Pos.x - this.p1Pos.x, this.p2Pos.z - this.p1Pos.z);
    this.p1PrevYaw = this.p1Yaw;
    this.p2Yaw = Math.atan2(this.p1Pos.x - this.p2Pos.x, this.p1Pos.z - this.p2Pos.z);
    this.p2PrevYaw = this.p2Yaw;
    this.applyVisualTransforms(1);
  }

  public getP1Position(): THREE.Vector3 {
    return this.p1Pos;
  }

  public getP2Position(): THREE.Vector3 {
    return this.p2Pos;
  }

  public isLockedOn(): boolean {
    return this.lockedOn;
  }

  public debugSeekFrame(clipId: string, frame: number): boolean {
    const ok = this.p1Evaluator.seekFrame(clipId, frame);
    if (!ok) return false;
    this.debugFrozen = true;
    this.turnBanking.reset();
    this.hitstop.reset();
    this.flushP1Hitboxes();
    this.p1PrevPos.copy(this.p1Pos);
    this.p1PrevYaw = this.p1Yaw;
    this.applyVisualTransforms(1);
    return true;
  }

  public debugResumeLive(): void {
    this.debugFrozen = false;
    this.p1State = 'IDLE';
    this.p1ComboStep = 0;
    this.p1Evaluator.playClip('Idle', { blendFrames: 4 });
  }

  /** Plays any registered clip live on P1 (events, hitboxes, root motion, teleports). */
  public debugPlayClip(clipId: string): boolean {
    const clip = this.clipMeta.get(clipId);
    if (!clip) return false;
    this.debugFrozen = false;
    this.p1ComboStep = 0;
    let state: CombatFighterState = 'ATTACK';
    if (clip.loop) state = 'IDLE';
    else if (clip.id === 'Knockback_Air') state = 'LAUNCHED';
    else if (clip.id === 'Guard_Break_Stagger') state = 'GUARD_CRUSH';
    else if (clip.category === 'hitstun') state = 'HITSTUN';
    else if (clip.category === 'evasive') state = 'DASH';
    else if (clip.category === 'block') state = 'PARRY';
    else if (clip.category === 'ultimate') state = 'AWAKENING';
    this.startAction(clipId, state, 2, clip.category !== 'hitstun');
    return true;
  }

  public getClipTotalFrames(clipId: string): number {
    return this.clipMeta.get(clipId)?.totalFrames ?? 1;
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

    const hitstopStep = this.hitstop.step(fixedDt);
    this.lastHitstopResult = hitstopStep;

    if (hitstopStep.simDt <= 0) {
      return hitstopStep;
    }

    const dt = hitstopStep.simDt;

    this.p1PrevPos.copy(this.p1Pos);
    this.p1PrevYaw = this.p1Yaw;
    this.p2PrevPos.copy(this.p2Pos);
    this.p2PrevYaw = this.p2Yaw;

    this.p1DashCooldown = Math.max(0, this.p1DashCooldown - dt);
    this.p1EvasiveCooldown = Math.max(0, this.p1EvasiveCooldown - dt);
    this.m1ChainGraceSec = Math.max(0, this.m1ChainGraceSec - dt);
    this.p2HitFlash = Math.max(0, this.p2HitFlash - dt * 5.2);
    this.p2HitstunSec = Math.max(0, this.p2HitstunSec - dt);
    this.p2TimeSinceHit += dt;

    if (this.comboCount > 0) {
      this.comboTimer += dt;
      if (this.comboTimer >= COMBO_RESET_SEC) {
        this.comboCount = 0;
        this.comboTimer = 0;
      }
    }

    if (this.p2Hp < MAX_HP && this.p2TimeSinceHit >= DUMMY_REGEN_DELAY_SEC) {
      this.p2Hp = Math.min(MAX_HP, this.p2Hp + DUMMY_REGEN_RATE * dt);
    }

    this.stepP1InputAndState(dt);
    this.stepP1Physics(dt);
    this.stepP2Dummy(dt);

    const p1Events = this.p1Evaluator.stepFixedFrame();
    this.handleP1ClipEvents(p1Events);
    this.p2Evaluator.stepFixedFrame();

    this.p1.root.position.copy(this.p1Pos);
    this.p1.root.rotation.set(0, this.p1Yaw, 0);
    this.p1Evaluator.applyToRig(1, this.turnBanking.getBankRad(), 0, 'horizontal');
    this.p1.root.updateMatrixWorld(true);

    this.evaluateCombatHits();

    return hitstopStep;
  }

  public applyVisualTransforms(alpha: number): void {
    const a = this.debugFrozen ? 1 : THREE.MathUtils.clamp(alpha, 0, 1);

    this.scratchPos.lerpVectors(this.p1PrevPos, this.p1Pos, a);
    const p1YawDelta = wrapAngleRad(this.p1Yaw - this.p1PrevYaw);
    this.p1.root.position.copy(this.scratchPos);
    this.p1.root.rotation.set(0, this.p1PrevYaw + p1YawDelta * a, 0);
    this.arena.p1Shadow.position.set(this.scratchPos.x, 0.015, this.scratchPos.z);

    this.p1Evaluator.applyToRig(
      a,
      this.debugFrozen ? 0 : this.turnBanking.getBankRad(),
      0,
      'horizontal',
    );

    this.scratchPos.lerpVectors(this.p2PrevPos, this.p2Pos, a);
    const p2YawDelta = wrapAngleRad(this.p2Yaw - this.p2PrevYaw);
    this.p2.root.position.copy(this.scratchPos);
    this.p2.root.rotation.set(0, this.p2PrevYaw + p2YawDelta * a, 0);
    this.arena.p2Shadow.position.set(this.scratchPos.x, 0.015, this.scratchPos.z);

    const vibOffset = this.lastHitstopResult.active ? this.lastHitstopResult.vibrationOffset : 0;
    this.p2Evaluator.applyToRig(a, 0, vibOffset, this.lastHitstopResult.vibrationAxis);
    this.p2.setHitFlash(this.p2HitFlash);
  }

  public getHudState(): SandboxHudState {
    return {
      p1Name: this.p1.spec.name,
      p2Name: this.p2.spec.name,
      arenaName: this.arena.displayName.toUpperCase(),
      p1Hp: Math.round(this.p1Hp),
      p2Hp: Math.round(this.p2Hp),
      maxHp: MAX_HP,
      p1State: this.p1State,
      p1ClipId: this.p1Evaluator.getActiveClipId() ?? 'Idle',
      p1Frame: this.p1Evaluator.getCurrentFrame(),
      lockedOn: this.lockedOn,
      comboCount: this.comboCount,
      debugFrozen: this.debugFrozen,
      p1Moveset: this.getP1Moveset(),
    };
  }

  private getP1Moveset(): FighterMoveset | null {
    const id = this.p1.spec.id;
    return id === 'kai' || id === 'sora' || id === 'vex' ? FIGHTER_MOVESETS[id] : null;
  }

  private stepP1InputAndState(dt: number): void {
    const snap = this.keyboard.getSnapshot();
    this.cameraController.getGroundBasis(this.camFwd, this.camRight);

    this.moveDir
      .set(0, 0, 0)
      .addScaledVector(this.camFwd, -snap.moveZ)
      .addScaledVector(this.camRight, snap.moveX);
    const hasMoveInput = this.moveDir.lengthSq() > 1e-4;
    if (hasMoveInput) {
      this.moveDir.normalize();
    }

    const inFreeState =
      this.p1State === 'IDLE' || this.p1State === 'MOVE' || this.p1State === 'BLOCK';
    const canCancelAction =
      inFreeState || this.p1Evaluator.isInCancelWindow() || this.p1Evaluator.isFinished();

    // Evasive / Ragdoll Cancel: Space bursts out of hitstun, launch, or Guard Crush.
    if (
      EVASIVE_CANCEL_STATES.has(this.p1State) &&
      this.p1EvasiveCooldown <= 0 &&
      this.keyboard.consumeAction('dash_evasive')
    ) {
      this.p1EvasiveCooldown = EVASIVE_COOLDOWN_SEC;
      this.startEvasive();
      return;
    }

    if (canCancelAction && this.tryStartAction(hasMoveInput, snap.holdingJumpUp)) {
      return;
    }

    if (this.p1State === 'PARRY' && this.p1Evaluator.isFinished()) {
      if (snap.holdingBlock) {
        this.p1State = 'BLOCK';
        this.p1Evaluator.playClip('Block_Idle', { blendFrames: 3 });
      } else {
        this.returnToNeutral(hasMoveInput);
      }
    } else if (this.p1State === 'BLOCK' && !snap.holdingBlock) {
      this.returnToNeutral(hasMoveInput);
    } else if (ONE_SHOT_STATES.has(this.p1State) && this.p1Evaluator.isFinished()) {
      this.returnToNeutral(hasMoveInput);
    }

    let angularVelY = 0;
    if (this.p1State === 'IDLE' || this.p1State === 'MOVE') {
      if (hasMoveInput) {
        if (this.p1State !== 'MOVE') {
          this.p1State = 'MOVE';
          this.p1Evaluator.playClip('AnimeSprint', { blendFrames: 6 });
        }

        const desiredYaw = Math.atan2(this.moveDir.x, this.moveDir.z);
        const yawDiff = wrapAngleRad(desiredYaw - this.p1Yaw);
        const turnStep = yawDiff * Math.min(1, dt * 14);
        this.p1Yaw = wrapAngleRad(this.p1Yaw + turnStep);
        angularVelY = turnStep / Math.max(dt, 1e-4);

        this.p1Vel.x = THREE.MathUtils.lerp(
          this.p1Vel.x,
          this.moveDir.x * SPRINT_SPEED,
          Math.min(1, dt * 14),
        );
        this.p1Vel.z = THREE.MathUtils.lerp(
          this.p1Vel.z,
          this.moveDir.z * SPRINT_SPEED,
          Math.min(1, dt * 14),
        );
      } else {
        if (this.p1State !== 'IDLE') {
          this.p1State = 'IDLE';
          this.p1Evaluator.playClip('Idle', { blendFrames: 7 });
        }
        this.p1Vel.multiplyScalar(Math.max(0, 1 - dt * 14));

        if (this.lockedOn) {
          const toTargetYaw = Math.atan2(
            this.p2Pos.x - this.p1Pos.x,
            this.p2Pos.z - this.p1Pos.z,
          );
          const diff = wrapAngleRad(toTargetYaw - this.p1Yaw);
          this.p1Yaw = wrapAngleRad(this.p1Yaw + diff * Math.min(1, dt * 10));
        }
      }
    } else {
      const drag =
        this.p1State === 'DASH' || this.p1State === 'EVASIVE'
          ? 6.2
          : this.p1State === 'BLOCK' || this.p1State === 'PARRY'
            ? 18
            : 11.5;
      this.p1Vel.multiplyScalar(Math.max(0, 1 - dt * drag));
    }

    this.turnBanking.step(this.p1State === 'MOVE' ? angularVelY : 0, dt);
  }

  private startDash(dir: THREE.Vector3 | null): void {
    this.flushP1Hitboxes();
    this.p1State = 'DASH';
    this.p1ComboStep = 0;
    this.p1DashCooldown = DASH_COOLDOWN_SEC;

    if (dir) {
      this.p1Yaw = Math.atan2(dir.x, dir.z);
    } else if (this.lockedOn) {
      this.p1Yaw = Math.atan2(this.p2Pos.x - this.p1Pos.x, this.p2Pos.z - this.p1Pos.z);
    }

    this.p1Evaluator.playClip('FlashStep_Dash', {
      blendFrames: 1,
      onFlushHitboxes: () => this.flushP1Hitboxes(),
    });
    this.juice.triggerDashFovPunch(10);
    this.vfxPool.spawnDashRing(this.p1Pos, this.p1Yaw);
    this.audio.playCombatTone(420, 0.09, 'triangle');
  }

  /** Priority: Dash/Evasive > Awakening > Specials > Heavy > M1 > Block/Parry. */
  private tryStartAction(hasMoveInput: boolean, holdingJumpUp: boolean): boolean {
    // Holding Space through the M1-3 cancel window turns the 4th hit into the Uppercut.
    const afterRoundhouse =
      (this.p1State === 'ATTACK' && this.p1ComboStep === 3) ||
      (this.m1ChainGraceSec > 0 && this.m1GraceStep === 3);
    const uppercutModifier = afterRoundhouse && holdingJumpUp;
    if (
      !uppercutModifier &&
      this.p1DashCooldown <= 0 &&
      this.keyboard.consumeAction('dash_evasive')
    ) {
      if (hasMoveInput) {
        this.startDash(this.moveDir);
      } else {
        this.p1DashCooldown = DASH_COOLDOWN_SEC;
        this.startEvasive();
      }
      return true;
    }

    const moveset = this.getP1Moveset();
    if (this.keyboard.consumeAction('awakening') && moveset) {
      this.p1ComboStep = 0;
      this.startAction(moveset.awakening, 'AWAKENING', 3, true);
      this.p1Vel.set(0, 0, 0);
      return true;
    }

    for (let i = 0; i < SPECIAL_ACTIONS.length; i++) {
      const action = SPECIAL_ACTIONS[i];
      if (!action || !this.keyboard.consumeAction(action)) continue;
      const clipId = moveset?.specials[i];
      if (clipId) {
        this.p1ComboStep = 0;
        this.startAction(clipId, 'ATTACK', 2, true);
        return true;
      }
    }

    if (this.keyboard.consumeAction('heavy')) {
      this.p1ComboStep = 0;
      this.startAction('Heavy_GuardBreak', 'ATTACK', 2, true);
      return true;
    }

    if (this.keyboard.consumeAction('m1')) {
      this.startNextM1(holdingJumpUp);
      return true;
    }

    if (this.keyboard.consumeAction('block')) {
      this.p1ComboStep = 0;
      this.startAction('Parry_Flash', 'PARRY', 1, true);
      this.p1Vel.set(0, 0, 0);
      return true;
    }

    return false;
  }

  /** M1 4-hit chain: Jab -> Cross -> Roundhouse -> Downslam (or Uppercut -> Air Downslam). */
  private startNextM1(holdingJumpUp: boolean): void {
    const inWindow = this.p1State === 'ATTACK' && this.p1Evaluator.isInCancelWindow();
    const inGrace =
      !inWindow &&
      this.m1ChainGraceSec > 0 &&
      (this.p1State === 'IDLE' || this.p1State === 'MOVE');
    const chaining = inWindow || inGrace;
    if (inGrace) {
      this.p1ComboStep = this.m1GraceStep;
    }
    const activeClip = inGrace ? this.m1GraceClipId : this.p1Evaluator.getActiveClipId();
    this.m1ChainGraceSec = 0;

    let step = 1;
    let clipId = 'M1_1_Jab';
    if (chaining && activeClip === 'M1_4_Uppercut') {
      step = 5;
      clipId = 'M1_4_Downslam';
    } else if (chaining && this.p1ComboStep === 1) {
      step = 2;
      clipId = 'M1_2_Cross';
    } else if (chaining && this.p1ComboStep === 2) {
      step = 3;
      clipId = 'M1_3_Roundhouse';
    } else if (chaining && this.p1ComboStep === 3) {
      step = 4;
      clipId = holdingJumpUp ? 'M1_4_Uppercut' : 'M1_4_Downslam';
      if (holdingJumpUp) {
        // The held Space was the uppercut modifier, not a dash request.
        this.keyboard.consumeAction('dash_evasive');
      }
    }

    this.p1ComboStep = step;
    this.startAction(clipId, 'ATTACK', step === 1 ? 2 : 1, true);
  }

  /** Snapshot-Pose Interrupt: flush hitboxes, face the target, and blend into the clip. */
  private startAction(
    clipId: string,
    state: CombatFighterState,
    blendFrames: number,
    faceTarget: boolean,
  ): void {
    this.flushP1Hitboxes();
    this.p1State = state;

    if (faceTarget) {
      const distToP2 = this.p1Pos.distanceTo(this.p2Pos);
      if (this.lockedOn || distToP2 < SPECIAL_FACE_RANGE) {
        this.p1Yaw = Math.atan2(this.p2Pos.x - this.p1Pos.x, this.p2Pos.z - this.p1Pos.z);
      }
    }

    this.p1Evaluator.playClip(clipId, {
      blendFrames,
      onFlushHitboxes: () => this.flushP1Hitboxes(),
    });
  }

  private startEvasive(): void {
    this.p1ComboStep = 0;
    this.startAction('Evasive_Cancel', 'EVASIVE', 0, true);
    this.juice.triggerDashFovPunch(12);
    this.vfxPool.spawnDashRing(this.p1Pos, this.p1Yaw);
  }

  private returnToNeutral(hasMoveInput: boolean): void {
    this.flushP1Hitboxes();
    if (this.p1State === 'ATTACK' && this.p1ComboStep >= 1 && this.p1ComboStep <= 4) {
      this.m1ChainGraceSec = M1_CHAIN_GRACE_SEC;
      this.m1GraceStep = this.p1ComboStep;
      this.m1GraceClipId = this.p1Evaluator.getActiveClipId();
    }
    this.p1ComboStep = 0;
    if (hasMoveInput) {
      this.p1State = 'MOVE';
      this.p1Evaluator.playClip('AnimeSprint', { blendFrames: 5 });
    } else {
      this.p1State = 'IDLE';
      this.p1Evaluator.playClip('Idle', { blendFrames: 6 });
    }
  }

  /**
   * Teleport Follow-Up: raycasts the arena before snapping P1 behind the launched target's
   * trajectory ('behind') or back in close on the current side ('above'; the clip supplies
   * the airborne height), rotating into open space near walls and buildings.
   */
  private handleTeleportFollowup(ev: CombatClipEvent): void {
    const mode = String(ev.payload?.['mode'] ?? 'behind');
    const distance = Number(ev.payload?.['distance'] ?? 1.3);

    this.scratchDir.subVectors(this.p2Pos, this.p1Pos).setY(0);
    if (this.scratchDir.lengthSq() < 1e-4) {
      this.scratchDir.set(Math.sin(this.p1Yaw), 0, Math.cos(this.p1Yaw));
    }
    this.scratchDir.normalize();
    if (mode !== 'behind') {
      this.scratchDir.negate();
    }

    this.vfxPool.spawnDashRing(this.p1Pos, this.p1Yaw);

    const arrival = this.teleportResolver.resolveArrival({
      targetPosition: this.scratchTarget.set(this.p2Pos.x, 1.0, this.p2Pos.z),
      launchDirection: this.scratchDir,
      desiredDistance: distance,
      wallClearance: FIGHTER_RADIUS + 0.3,
      arenaColliders: this.arena.colliders,
    });

    this.p1Pos.set(arrival.position.x, 0, arrival.position.z);
    clampToArenaAndObstacles(
      this.p1Pos,
      FIGHTER_RADIUS,
      this.arena.boundsRadius,
      this.arena.obstacles,
    );
    this.p1PrevPos.copy(this.p1Pos);
    this.p1Vel.set(0, 0, 0);
    this.p1Yaw = Math.atan2(this.p2Pos.x - this.p1Pos.x, this.p2Pos.z - this.p1Pos.z);
    this.p1PrevYaw = this.p1Yaw;
    this.p1State = 'CINEMATIC_FOLLOWUP';

    this.vfxPool.spawnDashRing(this.p1Pos, this.p1Yaw);
    this.juice.triggerDashFovPunch(12);
    this.audio.playCombatTone(640, 0.07, 'triangle');
  }

  private handleP1Vfx(ev: CombatClipEvent): void {
    const id = ev.id ?? '';
    if (BLINK_VFX_IDS.has(id)) {
      this.vfxPool.spawnDashRing(this.p1Pos, this.p1Yaw);
    } else if (IMPACT_VFX_IDS.has(id)) {
      this.scratchHitPos.set(
        this.p1Pos.x + Math.sin(this.p1Yaw) * 0.8,
        0.3,
        this.p1Pos.z + Math.cos(this.p1Yaw) * 0.8,
      );
      this.vfxPool.spawnHitSpark(this.scratchHitPos, true);
      this.juice.addTrauma(0.35);
    } else if (id === 'awakening_burst') {
      this.scratchHitPos.set(this.p1Pos.x, 1.25, this.p1Pos.z);
      this.vfxPool.spawnHitSpark(this.scratchHitPos, true);
      this.vfxPool.spawnDashRing(this.p1Pos, this.p1Yaw);
      this.juice.addTrauma(0.6);
      this.juice.triggerHitFovPunch(-8);
      const impactFrames = Number(ev.payload?.['impactFrames'] ?? 0);
      if (impactFrames >= 2) {
        this.juice.triggerImpactFrames(impactFrames);
      }
      this.audio.duckBgm(0.6, 0.2);
    } else if (id === 'parry_flash') {
      this.scratchHitPos.set(
        this.p1Pos.x + Math.sin(this.p1Yaw) * 0.45,
        1.35,
        this.p1Pos.z + Math.cos(this.p1Yaw) * 0.45,
      );
      this.vfxPool.spawnHitSpark(this.scratchHitPos, false);
    }
  }

  private handleP1ClipEvents(events: readonly CombatClipEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'root_impulse') {
        const speed = Number(ev.payload?.['forwardSpeed'] ?? 0);
        if (speed !== 0) {
          this.p1Vel.set(Math.sin(this.p1Yaw) * speed, 0, Math.cos(this.p1Yaw) * speed);
        }
      } else if (ev.type === 'sfx') {
        if (ev.id === 'swing_light') {
          this.audio.playCombatTone(310, 0.06, 'sine');
        } else if (ev.id === 'swing_heavy') {
          this.audio.playCombatTone(210, 0.09, 'sawtooth');
        } else if (ev.id === 'dash_whoosh') {
          this.audio.playCombatTone(420, 0.09, 'triangle');
        } else if (ev.id === 'parry_ting') {
          this.audio.playCombatTone(1180, 0.08, 'sine', 0.16);
        } else if (ev.id === 'black_flash') {
          this.audio.playCombatTone(70, 0.24, 'sawtooth', 0.3);
        } else if (ev.id === 'awakening_roar') {
          this.audio.playCombatTone(96, 0.42, 'sawtooth', 0.26);
        }
      } else if (ev.type === 'vfx') {
        this.handleP1Vfx(ev);
      } else if (ev.type === 'teleport_followup') {
        this.handleTeleportFollowup(ev);
      } else if (ev.type === 'hitbox_on') {
        const id = ev.id ?? 'p1_hit';
        const bone = (ev.payload?.['bone'] as JointBoneName | undefined) ?? 'JNT_Hand_L';
        const radius = Number(ev.payload?.['radius'] ?? 0.55);
        const damage = Number(ev.payload?.['damage'] ?? 8);
        const guardDamage = Number(ev.payload?.['guardDamage'] ?? 10);
        const hitstopMs = Number(ev.payload?.['hitstopMs'] ?? 55);
        const knockback = Number(ev.payload?.['knockback'] ?? 5);
        const impactFrames = Number(ev.payload?.['impactFrames'] ?? 0);

        this.activeAttackHitboxId = id;
        this.activeAttackBone = bone;
        this.activeAttackKnockback = knockback;
        this.activeAttackImpactFrames = impactFrames;
        this.activeAttackFlags.launch = ev.payload?.['launch'] === true;
        this.activeAttackFlags.guardBreak = ev.payload?.['guardBreak'] === true;
        this.activeAttackFlags.blackFlash = ev.payload?.['blackFlash'] === true;

        this.hitboxSystem.registerHitbox({
          id,
          ownerId: 'p1',
          volume: { center: this.p1Pos.clone().setY(1.25), radius },
          damage,
          guardDamage,
          hitstopMs,
          guardBreaks: this.activeAttackFlags.guardBreak,
          hitTargets: new Set<string>(),
        });
      } else if (ev.type === 'hitbox_off') {
        const id = ev.id ?? this.activeAttackHitboxId;
        if (id) {
          this.hitboxSystem.removeHitbox(id);
        }
        if (this.activeAttackHitboxId === id) {
          this.activeAttackHitboxId = null;
        }
      }
    }
  }

  private evaluateCombatHits(): void {
    if (this.activeAttackHitboxId) {
      const handBone = this.p1.bones.get(this.activeAttackBone);
      if (handBone) {
        handBone.getWorldPosition(this.scratchHitPos);
        this.hitboxSystem.updateHitboxCenter(this.activeAttackHitboxId, this.scratchHitPos);
      }
    }

    const p2Hurtbox = this.hurtboxes[0];
    if (p2Hurtbox) {
      p2Hurtbox.volume.center.set(this.p2Pos.x, 1.18, this.p2Pos.z);
    }

    const hits = this.hitboxSystem.evaluate(this.hurtboxes);
    for (const hit of hits) {
      if (hit.defenderId !== 'p2') continue;

      this.p2Hp = Math.max(0, this.p2Hp - hit.damage);
      if (this.p2Hp === 0) {
        this.p2Hp = MAX_HP;
      }
      this.p2TimeSinceHit = 0;
      this.p2HitFlash = 1.0;

      const isHeavy = hit.damage >= 11;
      const flags = this.activeAttackFlags;
      let reactionClip = 'Hitstun_Light';
      let stunSec = 0.3;
      if (flags.guardBreak) {
        reactionClip = 'Guard_Break_Stagger';
        stunSec = GUARD_CRUSH_FRAMES / 60;
      } else if (flags.launch) {
        reactionClip = 'Knockback_Air';
        stunSec = 0.66;
      } else if (isHeavy) {
        reactionClip = 'Hitstun_Heavy';
        stunSec = 0.5;
      }
      this.p2HitstunSec = stunSec;
      this.p2Reacting = true;
      // Hitstun / Guard Crush use a 0-1f snapshot blend (Rule 02)
      this.p2Evaluator.playClip(reactionClip, { blendFrames: 1 });

      this.comboCount++;
      this.comboTimer = 0;

      this.scratchRecoilDir.subVectors(this.p2Pos, this.p1Pos).setY(0);
      if (this.scratchRecoilDir.lengthSq() < 1e-4) {
        this.scratchRecoilDir.set(Math.sin(this.p1Yaw), 0, Math.cos(this.p1Yaw));
      } else {
        this.scratchRecoilDir.normalize();
      }
      this.p2Vel.copy(this.scratchRecoilDir).multiplyScalar(this.activeAttackKnockback);

      this.hitstop.trigger(hit.hitstopMs, flags.launch);
      this.juice.addTrauma(flags.blackFlash ? 0.95 : isHeavy ? 0.68 : 0.42);
      if (flags.blackFlash) {
        this.audio.duckBgm(0.5, 0.2);
      }
      this.juice.triggerHitFovPunch(isHeavy ? -8 : -5.5);
      this.juice.applyDirectionalRecoil(this.scratchRecoilDir, isHeavy ? 3.2 : 1.9);
      if (this.activeAttackImpactFrames >= 2) {
        this.juice.triggerImpactFrames(this.activeAttackImpactFrames);
      }

      this.scratchHitPos.set(
        THREE.MathUtils.lerp(this.p1Pos.x, this.p2Pos.x, 0.72),
        1.28,
        THREE.MathUtils.lerp(this.p1Pos.z, this.p2Pos.z, 0.72),
      );
      this.vfxPool.spawnHitSpark(this.scratchHitPos, isHeavy);
      this.audio.playCombatTone(isHeavy ? 118 : 165, isHeavy ? 0.13 : 0.08, 'square');

      this.onDamage?.({
        amount: hit.damage,
        worldPos: new THREE.Vector3(this.p2Pos.x, 1.95, this.p2Pos.z),
        isHeavy,
        comboCount: this.comboCount,
      });
    }
  }

  private flushP1Hitboxes(): void {
    this.hitboxSystem.flushOwnerHitboxes('p1');
    this.activeAttackHitboxId = null;
  }

  private stepP1Physics(dt: number): void {
    this.p1Pos.x += this.p1Vel.x * dt;
    this.p1Pos.z += this.p1Vel.z * dt;
    clampToArenaAndObstacles(
      this.p1Pos,
      FIGHTER_RADIUS,
      this.arena.boundsRadius,
      this.arena.obstacles,
    );
    this.resolveFighterSeparation();
  }

  private stepP2Dummy(dt: number): void {
    this.p2Pos.x += this.p2Vel.x * dt;
    this.p2Pos.z += this.p2Vel.z * dt;
    this.p2Vel.multiplyScalar(Math.max(0, 1 - dt * 8.5));

    clampToArenaAndObstacles(
      this.p2Pos,
      FIGHTER_RADIUS,
      this.arena.boundsRadius,
      this.arena.obstacles,
    );
    this.resolveFighterSeparation();

    if (this.p2Reacting && this.p2HitstunSec <= 0 && this.p2Evaluator.isFinished()) {
      this.p2Reacting = false;
      this.p2Evaluator.playClip('Idle', { blendFrames: 8 });
    }

    if (this.p2HitstunSec <= 0) {
      const targetYaw = Math.atan2(this.p1Pos.x - this.p2Pos.x, this.p1Pos.z - this.p2Pos.z);
      const diff = wrapAngleRad(targetYaw - this.p2Yaw);
      this.p2Yaw = wrapAngleRad(this.p2Yaw + diff * Math.min(1, dt * 4.5));
    }
  }

  private resolveFighterSeparation(): void {
    const dx = this.p2Pos.x - this.p1Pos.x;
    const dz = this.p2Pos.z - this.p1Pos.z;
    const minSep = FIGHTER_RADIUS * 1.95;
    const distSq = dx * dx + dz * dz;
    if (distSq < minSep * minSep && distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const overlap = (minSep - dist) * 0.5;
      const nx = dx / dist;
      const nz = dz / dist;
      this.p1Pos.x -= nx * overlap;
      this.p1Pos.z -= nz * overlap;
      this.p2Pos.x += nx * overlap;
      this.p2Pos.z += nz * overlap;
    }
  }
}
