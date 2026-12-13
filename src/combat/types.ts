import type * as THREE from 'three';

export const MAX_HP = 100;
export const MAX_GUARD = 100;
export const GUARD_CRUSH_FRAMES = 36;
export const PERFECT_PARRY_WINDOW_FRAMES = 4;
export const EVASIVE_COOLDOWN_SEC = 20;
export const INPUT_BUFFER_FRAMES = 10;
export const MAX_HITSTOP_MS = 140;

export type CombatFighterState =
  | 'IDLE'
  | 'MOVE'
  | 'DASH'
  | 'ATTACK'
  | 'BLOCK'
  | 'PARRY'
  | 'HITSTUN'
  | 'GUARD_CRUSH'
  | 'LAUNCHED'
  | 'RAGDOLL'
  | 'EVASIVE'
  | 'CINEMATIC_FOLLOWUP'
  | 'AWAKENING'
  | 'KO';

export interface SphereVolume {
  center: THREE.Vector3;
  radius: number;
}

export interface ActiveHitbox {
  id: string;
  ownerId: string;
  volume: SphereVolume;
  damage: number;
  guardDamage: number;
  hitstopMs: number;
  guardBreaks: boolean;
  hitTargets: Set<string>;
}

export interface HurtboxVolume {
  ownerId: string;
  volume: SphereVolume;
  invulnerable: boolean;
}

export interface HitResolution {
  hitboxId: string;
  attackerId: string;
  defenderId: string;
  damage: number;
  guardDamage: number;
  hitstopMs: number;
  guardBreaks: boolean;
}
