import type { CombatAnimationClip } from '../motor6d-combat-schema.ts';
import { ANIME_SPRINT_CLIP } from './anime-sprint.ts';
import { BLOCK_IDLE_CLIP } from './block-idle.ts';
import { EVASIVE_CANCEL_CLIP } from './evasive-cancel.ts';
import { FLASH_STEP_DASH_CLIP } from './flash-step-dash.ts';
import { GUARD_BREAK_STAGGER_CLIP } from './guard-break-stagger.ts';
import { HEAVY_GUARD_BREAK_CLIP } from './heavy-guard-break.ts';
import { HITSTUN_HEAVY_CLIP } from './hitstun-heavy.ts';
import { HITSTUN_LIGHT_CLIP } from './hitstun-light.ts';
import { IDLE_CLIP } from './idle.ts';
import { KAI_AWAKENING_SOLAR_OVERDRIVE_CLIP } from './kai-awakening-solar-overdrive.ts';
import { KAI_S1_EMBER_DASH_CLIP } from './kai-s1-ember-dash.ts';
import { KAI_S2_FLARE_KICK_CLIP } from './kai-s2-flare-kick.ts';
import { KAI_S3_RISING_FLAME_CLIP } from './kai-s3-rising-flame.ts';
import { KAI_S4_EMBER_BARRAGE_CLIP } from './kai-s4-ember-barrage.ts';
import { KNOCKBACK_AIR_CLIP } from './knockback-air.ts';
import { M1_1_JAB_CLIP } from './m1-1-jab.ts';
import { M1_2_CROSS_CLIP } from './m1-2-cross.ts';
import { M1_3_ROUNDHOUSE_CLIP } from './m1-3-roundhouse.ts';
import { M1_4_DOWNSLAM_CLIP } from './m1-4-downslam.ts';
import { M1_4_UPPERCUT_CLIP } from './m1-4-uppercut.ts';
import { PARRY_FLASH_CLIP } from './parry-flash.ts';
import { SORA_AWAKENING_ABSOLUTE_ZERO_CLIP } from './sora-awakening-absolute-zero.ts';
import { SORA_S1_FROST_STEP_CLIP } from './sora-s1-frost-step.ts';
import { SORA_S2_ICE_LANCE_CLIP } from './sora-s2-ice-lance.ts';
import { SORA_S3_GLACIAL_SPIN_CLIP } from './sora-s3-glacial-spin.ts';
import { SORA_S4_MIRROR_BLINK_CLIP } from './sora-s4-mirror-blink.ts';
import { VEX_AWAKENING_CRIMSON_DOMAIN_CLIP } from './vex-awakening-crimson-domain.ts';
import { VEX_S1_VOID_LUNGE_CLIP } from './vex-s1-void-lunge.ts';
import { VEX_S2_BLACK_FLASH_CLIP } from './vex-s2-black-flash.ts';
import { VEX_S3_RIFT_SLAM_CLIP } from './vex-s3-rift-slam.ts';
import { VEX_S4_GRAVITY_PULL_CLIP } from './vex-s4-gravity-pull.ts';
import { VEX_S5_VOID_RUSH_CLIP } from './vex-s5-void-rush.ts';

/**
 * Declarative 60 FPS Motor6D combat animation clip registry (Milestone 3: full moveset).
 * Order defines the sandbox clip selector order.
 */
export const COMBAT_ANIMATION_CLIPS: readonly CombatAnimationClip[] = [
  // Locomotion & movement
  IDLE_CLIP,
  ANIME_SPRINT_CLIP,
  FLASH_STEP_DASH_CLIP,
  EVASIVE_CANCEL_CLIP,
  // Universal M1 chain & heavy
  M1_1_JAB_CLIP,
  M1_2_CROSS_CLIP,
  M1_3_ROUNDHOUSE_CLIP,
  M1_4_UPPERCUT_CLIP,
  M1_4_DOWNSLAM_CLIP,
  HEAVY_GUARD_BREAK_CLIP,
  // Defense & reactions
  BLOCK_IDLE_CLIP,
  PARRY_FLASH_CLIP,
  GUARD_BREAK_STAGGER_CLIP,
  HITSTUN_LIGHT_CLIP,
  HITSTUN_HEAVY_CLIP,
  KNOCKBACK_AIR_CLIP,
  // Kai
  KAI_S1_EMBER_DASH_CLIP,
  KAI_S2_FLARE_KICK_CLIP,
  KAI_S3_RISING_FLAME_CLIP,
  KAI_S4_EMBER_BARRAGE_CLIP,
  KAI_AWAKENING_SOLAR_OVERDRIVE_CLIP,
  // Sora
  SORA_S1_FROST_STEP_CLIP,
  SORA_S2_ICE_LANCE_CLIP,
  SORA_S3_GLACIAL_SPIN_CLIP,
  SORA_S4_MIRROR_BLINK_CLIP,
  SORA_AWAKENING_ABSOLUTE_ZERO_CLIP,
  // Vex
  VEX_S1_VOID_LUNGE_CLIP,
  VEX_S2_BLACK_FLASH_CLIP,
  VEX_S3_RIFT_SLAM_CLIP,
  VEX_S4_GRAVITY_PULL_CLIP,
  VEX_S5_VOID_RUSH_CLIP,
  VEX_AWAKENING_CRIMSON_DOMAIN_CLIP,
];

export interface FighterMoveset {
  /** Special clip ids bound to keys 1..5 (in order). */
  specials: readonly string[];
  awakening: string;
}

/** Per-fighter signature moveset bindings (keys 1-5 + R). */
export const FIGHTER_MOVESETS: Readonly<Record<'kai' | 'sora' | 'vex', FighterMoveset>> = {
  kai: {
    specials: [
      'Kai_S1_EmberDash',
      'Kai_S2_FlareKick',
      'Kai_S3_RisingFlame',
      'Kai_S4_EmberBarrage',
    ],
    awakening: 'Kai_Awakening_SolarOverdrive',
  },
  sora: {
    specials: [
      'Sora_S1_FrostStep',
      'Sora_S2_IceLance',
      'Sora_S3_GlacialSpin',
      'Sora_S4_MirrorBlink',
    ],
    awakening: 'Sora_Awakening_AbsoluteZero',
  },
  vex: {
    specials: [
      'Vex_S1_VoidLunge',
      'Vex_S2_BlackFlash',
      'Vex_S3_RiftSlam',
      'Vex_S4_GravityPull',
      'Vex_S5_VoidRush',
    ],
    awakening: 'Vex_Awakening_CrimsonDomain',
  },
};

export {
  ANIME_SPRINT_CLIP,
  BLOCK_IDLE_CLIP,
  EVASIVE_CANCEL_CLIP,
  FLASH_STEP_DASH_CLIP,
  GUARD_BREAK_STAGGER_CLIP,
  HEAVY_GUARD_BREAK_CLIP,
  HITSTUN_HEAVY_CLIP,
  HITSTUN_LIGHT_CLIP,
  IDLE_CLIP,
  KNOCKBACK_AIR_CLIP,
  M1_1_JAB_CLIP,
  M1_2_CROSS_CLIP,
  M1_3_ROUNDHOUSE_CLIP,
  M1_4_DOWNSLAM_CLIP,
  M1_4_UPPERCUT_CLIP,
  PARRY_FLASH_CLIP,
};
