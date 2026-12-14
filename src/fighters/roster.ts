import type { FighterId } from '../core/game-state.ts';

export type SandboxFighterId = FighterId | 'dummy';

export interface FighterSpec {
  id: SandboxFighterId;
  name: string;
  title: string;
  roleTag: string;
  silhouette: 'baggy_jacket' | 'slim_tunic' | 'bulky_brawler' | 'dummy';
  /** Flat matte light-grey base outfit colors (Rule 03). */
  baseColor: number;
  secondaryBaseColor: number;
  headColor: number;
  shoeColor: number;
  /** Single colored accent per fighter (hair for Kai/Sora, crimson wraps+belt for Vex). */
  accentColor: number;
  /** Hair color for the normalized GLB hair mounted on DEF_Head (null for Training Dummy). */
  hairColor: number | null;
  hairShadowColor: number | null;
  hairUrl: string | null;
  /** Optional micro Y fine-tune (strictly <= 0.015m) to seat hair cleanly on the oval head. */
  hairOffsetY: number;
}

export const FIGHTER_ROSTER: Readonly<Record<SandboxFighterId, FighterSpec>> = {
  kai: {
    id: 'kai',
    name: 'KAI',
    title: 'Ember Striker',
    roleTag: 'FIRE / SPEED',
    silhouette: 'baggy_jacket',
    baseColor: 0xd8dce3,
    secondaryBaseColor: 0xc9cfd9,
    headColor: 0xe4e7ec,
    shoeColor: 0xa4acb9,
    accentColor: 0xf0704a,
    hairColor: 0xf0704a,
    hairShadowColor: 0xb44425,
    hairUrl: './models/hair/hair_kai.glb',
    hairOffsetY: 0.0,
  },
  sora: {
    id: 'sora',
    name: 'SORA',
    title: 'Frost Phantom',
    roleTag: 'FROST / BLINK',
    silhouette: 'slim_tunic',
    baseColor: 0xdce0e7,
    secondaryBaseColor: 0xcbd1dc,
    headColor: 0xe4e7ec,
    shoeColor: 0xaab2c0,
    accentColor: 0xf4b8c4,
    hairColor: 0xf4b8c4,
    hairShadowColor: 0xc27b8d,
    hairUrl: './models/hair/hair_sora.glb',
    hairOffsetY: 0.0,
  },
  vex: {
    id: 'vex',
    name: 'VEX',
    title: 'Void Breaker',
    roleTag: 'VOID / BLACK FLASH',
    silhouette: 'bulky_brawler',
    baseColor: 0xd8dce3,
    secondaryBaseColor: 0xc2c8d3,
    headColor: 0xe4e7ec,
    shoeColor: 0x9aa2b0,
    accentColor: 0xb8262e,
    hairColor: 0x3a3d45,
    hairShadowColor: 0x202229,
    hairUrl: './models/hair/hair_vex.glb',
    hairOffsetY: 0.0,
  },
  dummy: {
    id: 'dummy',
    name: 'TRAINING DUMMY',
    title: 'Practice Target',
    roleTag: 'NEUTRAL',
    silhouette: 'dummy',
    baseColor: 0xbcc3cf,
    secondaryBaseColor: 0xaeb6c4,
    headColor: 0xc8ced9,
    shoeColor: 0x949ca9,
    accentColor: 0x8e96a6,
    hairColor: null,
    hairShadowColor: null,
    hairUrl: null,
    hairOffsetY: 0.0,
  },
};

export const MVP_FIGHTER_IDS: readonly FighterId[] = ['kai', 'sora', 'vex'] as const;
export const SANDBOX_P2_IDS: readonly SandboxFighterId[] = ['dummy', 'kai', 'sora', 'vex'] as const;
