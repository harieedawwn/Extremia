import type { CombatAnimationClip } from '../motor6d-combat-schema.ts';
import { ANIME_SPRINT_CLIP } from './anime-sprint.ts';
import { FLASH_STEP_DASH_CLIP } from './flash-step-dash.ts';
import { IDLE_CLIP } from './idle.ts';
import { M1_1_JAB_CLIP } from './m1-1-jab.ts';
import { M1_2_CROSS_CLIP } from './m1-2-cross.ts';

/**
 * Declarative 60 FPS Motor6D combat animation clip registry.
 * Milestone 1 ships 5 verified starter clips; Milestone 3 expands the full roster movesets.
 */
export const COMBAT_ANIMATION_CLIPS: readonly CombatAnimationClip[] = [
  IDLE_CLIP,
  ANIME_SPRINT_CLIP,
  FLASH_STEP_DASH_CLIP,
  M1_1_JAB_CLIP,
  M1_2_CROSS_CLIP,
];

export {
  ANIME_SPRINT_CLIP,
  FLASH_STEP_DASH_CLIP,
  IDLE_CLIP,
  M1_1_JAB_CLIP,
  M1_2_CROSS_CLIP,
};
