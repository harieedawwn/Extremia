import * as THREE from 'three';
import type { ArenaInstance } from './types.ts';

/**
 * Open Plains Arena stub (Milestone 2 will populate stylized rolling terrain,
 * InstancedMesh vertex-shader sway grass, and soft fighter blob shadows).
 */
export function createPlainsArena(): ArenaInstance {
  const root = new THREE.Group();
  root.name = 'Arena_OpenPlains';

  return {
    id: 'plains',
    displayName: 'Open Plains',
    root,
    occluderMeshes: [],
    colliders: [],
    spawns: {
      p1: new THREE.Vector3(-4, 0, 0),
      p2: new THREE.Vector3(4, 0, 0),
    },
    boundsRadius: 34,
    dispose: () => {
      root.clear();
    },
  };
}
