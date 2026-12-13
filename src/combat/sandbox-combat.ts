import * as THREE from 'three';
import {
  COMBAT_ANIMATION_CLIPS,
  CombatPoseEvaluator,
  TurnBankingController,
  type CombatClipEvent,
  type JointBoneName,
} from '../animation/index.ts';
import type { ArenaObstacleCollider, PlayableArenaInstance } from '../arenas/index.ts';
import type { CombatAudioEngine } from '../audio/index.ts';
import type { FighterInstance } from '../fighters/index.ts';
import type { PcKeyboardController } from '../input/index.ts';
import type { CombatJuiceController, HitVfxPool } from '../vfx/index.ts';
import { HitboxSystem } from './hitbox-system.ts';
import { HitstopController, type HitstopStepResult } from './hitstop.ts';
import type { OrbitCameraController } from './orbit-camera.ts';
import { MAX_HP, type CombatFighterState, type HurtboxVolume } from './types.ts';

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
  private p1ComboStep: 0 | 1 | 2 = 0;
  private lockedOn = false;
  private debugFrozen = false;

  private activeAttackHitboxId: string | null = null;
  private activeAttackBone: JointBoneName = 'JNT_Hand_L';
  private activeAttackKnockback = 4.5;
  private activeAttackImpactFrames = 0;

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
    this.p1Evaluator.playClip('Idle', { blendFrames: 4 });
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
    };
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

    const canCancelAction =
      this.p1State === 'IDLE' ||
      this.p1State === 'MOVE' ||
      this.p1Evaluator.isInCancelWindow() ||
      this.p1Evaluator.isFinished();

    if (canCancelAction && this.p1DashCooldown <= 0 && this.keyboard.consumeAction('dash_evasive')) {
      this.startDash(hasMoveInput ? this.moveDir : null);
      return;
    }

    if (canCancelAction && this.keyboard.consumeAction('m1')) {
      if (this.p1State === 'ATTACK' && this.p1ComboStep === 1 && this.p1Evaluator.isInCancelWindow()) {
        this.startM1Attack(2);
      } else {
        this.startM1Attack(1);
      }
      return;
    }

    if ((this.p1State === 'ATTACK' || this.p1State === 'DASH') && this.p1Evaluator.isFinished()) {
      this.flushP1Hitboxes();
      this.p1ComboStep = 0;
      if (hasMoveInput) {
        this.p1State = 'MOVE';
        this.p1Evaluator.playClip('AnimeSprint', { blendFrames: 5 });
      } else {
        this.p1State = 'IDLE';
        this.p1Evaluator.playClip('Idle', { blendFrames: 6 });
      }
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
      const drag = this.p1State === 'DASH' ? 6.2 : 11.5;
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

  private startM1Attack(step: 1 | 2): void {
    this.flushP1Hitboxes();
    this.p1State = 'ATTACK';
    this.p1ComboStep = step;

    const distToP2 = this.p1Pos.distanceTo(this.p2Pos);
    if (this.lockedOn || distToP2 < 4.2) {
      this.p1Yaw = Math.atan2(this.p2Pos.x - this.p1Pos.x, this.p2Pos.z - this.p1Pos.z);
    }

    const clipId = step === 1 ? 'M1_1_Jab' : 'M1_2_Cross';
    this.p1Evaluator.playClip(clipId, {
      blendFrames: step === 1 ? 2 : 1,
      onFlushHitboxes: () => this.flushP1Hitboxes(),
    });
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
        }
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

        this.hitboxSystem.registerHitbox({
          id,
          ownerId: 'p1',
          volume: { center: this.p1Pos.clone().setY(1.25), radius },
          damage,
          guardDamage,
          hitstopMs,
          guardBreaks: false,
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
      this.p2HitstunSec = 0.28;

      this.comboCount++;
      this.comboTimer = 0;

      this.scratchRecoilDir.subVectors(this.p2Pos, this.p1Pos).setY(0);
      if (this.scratchRecoilDir.lengthSq() < 1e-4) {
        this.scratchRecoilDir.set(Math.sin(this.p1Yaw), 0, Math.cos(this.p1Yaw));
      } else {
        this.scratchRecoilDir.normalize();
      }
      this.p2Vel.copy(this.scratchRecoilDir).multiplyScalar(this.activeAttackKnockback);

      const isHeavy = hit.damage >= 11;
      this.hitstop.trigger(hit.hitstopMs, false);
      this.juice.addTrauma(isHeavy ? 0.68 : 0.42);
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
