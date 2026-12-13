import * as THREE from 'three';
import type { ArenaId } from '../core/game-state.ts';

export interface ArenaObstacleCollider {
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
}

export interface PlayableArenaInstance {
  id: ArenaId;
  displayName: string;
  arenaScene: THREE.Scene;
  /** Depth-only occluders rendered into Architecture B low-res MRT before fighters. */
  occluderScene: THREE.Scene;
  /** Raycast colliders for camera anti-clipping and teleport follow-up safety. */
  colliders: THREE.Object3D[];
  /** 2D AABB collision bounds for fighter movement & knockback. */
  obstacles: readonly ArenaObstacleCollider[];
  boundsRadius: number;
  spawns: {
    p1: THREE.Vector3;
    p2: THREE.Vector3;
  };
  p1Shadow: THREE.Mesh;
  p2Shadow: THREE.Mesh;
  backgroundColor: number;
  update?: (elapsedTimeSec: number) => void;
  dispose: () => void;
}

export function createBlobShadowMesh(): THREE.Mesh {
  const geom = new THREE.CircleGeometry(0.58, 20);
  geom.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0b0f18,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.y = 0.015;
  return mesh;
}
