import type { ArenaId } from '../core/game-state.ts';
import { createCityArena } from './city.ts';
import { createPlainsArena } from './plains.ts';
import type { PlayableArenaInstance } from './types.ts';

export const PLAYABLE_ARENA_IDS: readonly ArenaId[] = ['city', 'plains'] as const;

export function createPlayableArena(id: ArenaId): PlayableArenaInstance {
  return id === 'plains' ? createPlainsArena() : createCityArena();
}

export { createCityArena } from './city.ts';
export { createPlainsArena } from './plains.ts';
export {
  createBlobShadowMesh,
  type ArenaObstacleCollider,
  type PlayableArenaInstance,
} from './types.ts';
