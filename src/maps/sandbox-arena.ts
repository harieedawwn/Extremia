import * as THREE from 'three';
import {
  createArenaCelMaterial,
  createArenaFloorMaterial,
  createSkyDomeMaterial,
} from '../render/cel-material.ts';

export interface PillarCollider2D {
  x: number;
  z: number;
  halfWidth: number;
  halfDepth: number;
}

export interface SandboxArenaInstance {
  arenaScene: THREE.Scene;
  occluderScene: THREE.Scene;
  colliders: THREE.Object3D[];
  pillarColliders: readonly PillarCollider2D[];
  boundsRadius: number;
  spawns: {
    p1: THREE.Vector3;
    p2: THREE.Vector3;
  };
  p1Shadow: THREE.Mesh;
  p2Shadow: THREE.Mesh;
  dispose: () => void;
}

const PILLAR_COORDS: ReadonlyArray<readonly [number, number]> = [
  [-5.8, -5.8],
  [5.8, -5.8],
  [-5.8, 5.8],
  [5.8, 5.8],
];

function createBlobShadowMesh(): THREE.Mesh {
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

/**
 * Clean 720p stylized cel-shaded 3D test arena for Milestone 1:
 * - Procedural fwidth()-antialiased cel tile grid & outer combat ring
 * - Stylized cel sky gradient dome (zero shimmer on 360 deg camera orbit)
 * - 4 tall cel-shaded test pillars mirrored into occluderScene for the Low-Res Depth Pre-Pass
 *   and registered as raycast colliders for camera anti-clipping
 */
export function createSandboxArena(): SandboxArenaInstance {
  const boundsRadius = 18;
  const arenaScene = new THREE.Scene();
  const occluderScene = new THREE.Scene();
  const colliders: THREE.Object3D[] = [];
  const pillarColliders: PillarCollider2D[] = [];

  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Stylized cel-shaded sky dome
  const skyGeom = new THREE.SphereGeometry(72, 20, 12);
  const skyMat = createSkyDomeMaterial();
  const skyMesh = new THREE.Mesh(skyGeom, skyMat);
  skyMesh.frustumCulled = false;
  arenaScene.add(skyMesh);
  disposables.push(skyGeom, skyMat);

  // 2. Clean 720p cel-shaded arena floor grid
  const floorGeom = new THREE.CircleGeometry(58, 48);
  floorGeom.rotateX(-Math.PI / 2);
  const floorMat = createArenaFloorMaterial(boundsRadius);
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.name = 'SandboxFloor';
  arenaScene.add(floorMesh);
  disposables.push(floorGeom, floorMat);

  // Floor depth-only occluder so ground contact clips cleanly in low-res MRT
  const floorOccluder = new THREE.Mesh(floorGeom);
  floorOccluder.name = 'SandboxFloorOccluder';
  occluderScene.add(floorOccluder);

  // 3. 4 tall cel-shaded test pillars (visual 720p + low-res occluder + raycast colliders)
  const shaftGeom = new THREE.BoxGeometry(1.8, 7.6, 1.8).toNonIndexed();
  shaftGeom.computeVertexNormals();
  const plinthGeom = new THREE.BoxGeometry(2.18, 0.36, 2.18).toNonIndexed();
  plinthGeom.computeVertexNormals();
  const capGeom = new THREE.BoxGeometry(2.1, 0.32, 2.1).toNonIndexed();
  capGeom.computeVertexNormals();

  const pillarMat = createArenaCelMaterial({
    baseColor: 0x8e99ab,
    shadowColor: 0x566175,
    highlightColor: 0xb7c2d4,
    fogColor: 0x8fa7c2,
    bandStripeHeight: 2.35,
  });
  const trimMat = createArenaCelMaterial({
    baseColor: 0x677285,
    shadowColor: 0x3e4758,
    highlightColor: 0x8794a8,
    fogColor: 0x8fa7c2,
  });

  disposables.push(shaftGeom, plinthGeom, capGeom, pillarMat, trimMat);

  PILLAR_COORDS.forEach(([px, pz], idx) => {
    const pillarGroup = new THREE.Group();
    pillarGroup.name = `ArenaPillar_${idx + 1}`;
    pillarGroup.position.set(px, 0, pz);

    const shaft = new THREE.Mesh(shaftGeom, pillarMat);
    shaft.position.y = 3.8;
    pillarGroup.add(shaft);

    const plinth = new THREE.Mesh(plinthGeom, trimMat);
    plinth.position.y = 0.18;
    pillarGroup.add(plinth);

    const cap = new THREE.Mesh(capGeom, trimMat);
    cap.position.y = 7.76;
    pillarGroup.add(cap);

    arenaScene.add(pillarGroup);
    colliders.push(shaft, plinth);

    // Mirror exact pillar geometry into low-res occluderScene for depth-only pre-pass
    const occGroup = new THREE.Group();
    occGroup.position.set(px, 0, pz);
    const occShaft = new THREE.Mesh(shaftGeom);
    occShaft.position.y = 3.8;
    const occPlinth = new THREE.Mesh(plinthGeom);
    occPlinth.position.y = 0.18;
    const occCap = new THREE.Mesh(capGeom);
    occCap.position.y = 7.76;
    occGroup.add(occShaft, occPlinth, occCap);
    occluderScene.add(occGroup);

    pillarColliders.push({
      x: px,
      z: pz,
      halfWidth: 1.09,
      halfDepth: 1.09,
    });
  });

  // 4. Soft grounded blob shadows under P1 and P2
  const p1Shadow = createBlobShadowMesh();
  const p2Shadow = createBlobShadowMesh();
  arenaScene.add(p1Shadow, p2Shadow);
  disposables.push(
    p1Shadow.geometry,
    p1Shadow.material as THREE.Material,
    p2Shadow.geometry,
    p2Shadow.material as THREE.Material,
  );

  return {
    arenaScene,
    occluderScene,
    colliders,
    pillarColliders,
    boundsRadius,
    spawns: {
      p1: new THREE.Vector3(0, 0, -2.0),
      p2: new THREE.Vector3(0, 0, 1.8),
    },
    p1Shadow,
    p2Shadow,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
      arenaScene.clear();
      occluderScene.clear();
    },
  };
}
