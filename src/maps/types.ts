import type * as THREE from 'three';
import type { ArenaId } from '../core/game-state.ts';

export interface ArenaSpawnPoints {
  p1: THREE.Vector3;
  p2: THREE.Vector3;
}

export interface ArenaInstance {
  id: ArenaId;
  displayName: string;
  root: THREE.Group;
  /** Depth-only occluder meshes rendered into Architecture B low-res target before fighters. */
  occluderMeshes: THREE.Object3D[];
  /** Raycast colliders for camera anti-clipping and teleport follow-up safety. */
  colliders: THREE.Object3D[];
  spawns: ArenaSpawnPoints;
  boundsRadius: number;
  dispose: () => void;
}
