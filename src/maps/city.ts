import * as THREE from 'three';
import type { ArenaInstance } from './types.ts';

/**
 * City Arena stub (Milestone 2 will populate merged buildings, InstancedMesh
 * streetlights/trees, destructible prop swaps, and occluder depth pillars).
 */
export function createCityArena(): ArenaInstance {
  const root = new THREE.Group();
  root.name = 'Arena_City';

  return {
    id: 'city',
    displayName: 'City',
    root,
    occluderMeshes: [],
    colliders: [],
    spawns: {
      p1: new THREE.Vector3(-4, 0, 0),
      p2: new THREE.Vector3(4, 0, 0),
    },
    boundsRadius: 28,
    dispose: () => {
      root.clear();
    },
  };
}
