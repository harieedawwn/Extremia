import * as THREE from 'three';
import {
  createArenaCelMaterial,
  createArenaFloorMaterial,
  createSkyDomeMaterial,
} from '../render/cel-material.ts';
import {
  createBlobShadowMesh,
  type ArenaObstacleCollider,
  type PlayableArenaInstance,
} from './types.ts';

const COVER_PILLAR_COORDS: ReadonlyArray<readonly [number, number]> = [
  [-6.4, -6.4],
  [6.4, -6.4],
  [-6.4, 6.4],
  [6.4, 6.4],
];

const BARRIER_SPECS: ReadonlyArray<{ x: number; z: number; rotY: number }> = [
  { x: -10.5, z: 0, rotY: Math.PI / 2 },
  { x: 10.5, z: 0, rotY: Math.PI / 2 },
  { x: 0, z: -10.5, rotY: 0 },
  { x: 0, z: 10.5, rotY: 0 },
];

const SKYLINE_BUILDINGS: ReadonlyArray<{
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  tone: 'light' | 'mid' | 'dark';
}> = [
  { x: -28, z: -24, w: 9, h: 24, d: 9, tone: 'mid' },
  { x: -14, z: -30, w: 11, h: 32, d: 10, tone: 'light' },
  { x: 2, z: -32, w: 12, h: 22, d: 9, tone: 'dark' },
  { x: 18, z: -29, w: 10, h: 36, d: 11, tone: 'mid' },
  { x: 30, z: -20, w: 9, h: 26, d: 10, tone: 'light' },
  { x: 32, z: -4, w: 10, h: 30, d: 12, tone: 'dark' },
  { x: 30, z: 14, w: 11, h: 24, d: 10, tone: 'mid' },
  { x: 22, z: 28, w: 10, h: 34, d: 10, tone: 'light' },
  { x: 5, z: 32, w: 13, h: 26, d: 9, tone: 'mid' },
  { x: -13, z: 30, w: 10, h: 31, d: 11, tone: 'dark' },
  { x: -27, z: 22, w: 11, h: 25, d: 10, tone: 'light' },
  { x: -32, z: 4, w: 10, h: 29, d: 12, tone: 'mid' },
  { x: -31, z: -12, w: 9, h: 20, d: 9, tone: 'dark' },
];

/**
 * Arena 1: City (Stylized Anime Rooftop / Plaza Battleground, 720p Cel-Shaded)
 * - Clean concrete plaza floor with crosswalk/grid markings & orange boundary ring
 * - 4 destructible-ready tall cover pillars + 4 street barriers registered in BOTH
 *   occluderScene (Low-Res Depth Pre-Pass) and arena collision/raycast bounds
 * - Low-poly anime skyline buildings, parapet walls, and instanced streetlights
 */
export function createCityArena(): PlayableArenaInstance {
  const boundsRadius = 18.5;
  const arenaScene = new THREE.Scene();
  const occluderScene = new THREE.Scene();
  const colliders: THREE.Object3D[] = [];
  const obstacles: ArenaObstacleCollider[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Crisp urban anime sky dome
  const skyGeom = new THREE.SphereGeometry(84, 20, 12);
  const skyMat = createSkyDomeMaterial({
    zenithColor: 0x38557d,
    midColor: 0x6b8db5,
    horizonColor: 0xa4bcd6,
  });
  const skyMesh = new THREE.Mesh(skyGeom, skyMat);
  skyMesh.frustumCulled = false;
  arenaScene.add(skyMesh);
  disposables.push(skyGeom, skyMat);

  // 2. Clean 720p plaza concrete floor
  const floorGeom = new THREE.CircleGeometry(62, 48);
  floorGeom.rotateX(-Math.PI / 2);
  const floorMat = createArenaFloorMaterial({
    boundsRadius,
    tileA: 0x5d6778,
    tileB: 0x545e6e,
    gridLineColor: 0x323a48,
    ringAccentColor: 0xf0704a,
    fogColor: 0xa4bcd6,
  });
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.name = 'CityPlazaFloor';
  arenaScene.add(floorMesh);
  disposables.push(floorGeom, floorMat);

  const floorOccluder = new THREE.Mesh(floorGeom);
  occluderScene.add(floorOccluder);

  // Shared 720p cel materials
  const pillarMat = createArenaCelMaterial({
    baseColor: 0x9aa4b5,
    shadowColor: 0x616c7f,
    highlightColor: 0xc2ccdc,
    fogColor: 0xa4bcd6,
    bandStripeHeight: 2.35,
  });
  const trimMat = createArenaCelMaterial({
    baseColor: 0x6b7588,
    shadowColor: 0x414a5b,
    highlightColor: 0x8a95aa,
    fogColor: 0xa4bcd6,
  });
  const barrierMat = createArenaCelMaterial({
    baseColor: 0x8690a1,
    shadowColor: 0x525c6e,
    highlightColor: 0xb1bac9,
    fogColor: 0xa4bcd6,
    bandStripeHeight: 0.72,
  });
  const bldgLightMat = createArenaCelMaterial({
    baseColor: 0x7e8da3,
    shadowColor: 0x515f75,
    highlightColor: 0xa1b0c7,
    fogColor: 0xa4bcd6,
  });
  const bldgMidMat = createArenaCelMaterial({
    baseColor: 0x67768c,
    shadowColor: 0x414e63,
    highlightColor: 0x8898b0,
    fogColor: 0xa4bcd6,
  });
  const bldgDarkMat = createArenaCelMaterial({
    baseColor: 0x536075,
    shadowColor: 0x343e4f,
    highlightColor: 0x708099,
    fogColor: 0xa4bcd6,
  });
  disposables.push(pillarMat, trimMat, barrierMat, bldgLightMat, bldgMidMat, bldgDarkMat);

  // 3. 4 Destructible-ready tall cover pillars (visual + occluder + collider + obstacle)
  const shaftGeom = new THREE.BoxGeometry(1.85, 7.2, 1.85).toNonIndexed();
  shaftGeom.computeVertexNormals();
  const plinthGeom = new THREE.BoxGeometry(2.24, 0.38, 2.24).toNonIndexed();
  plinthGeom.computeVertexNormals();
  const capGeom = new THREE.BoxGeometry(2.14, 0.34, 2.14).toNonIndexed();
  capGeom.computeVertexNormals();
  disposables.push(shaftGeom, plinthGeom, capGeom);

  COVER_PILLAR_COORDS.forEach(([px, pz], idx) => {
    const group = new THREE.Group();
    group.name = `CityCoverPillar_${idx + 1}`;
    group.position.set(px, 0, pz);

    const shaft = new THREE.Mesh(shaftGeom, pillarMat);
    shaft.position.y = 3.6;
    const plinth = new THREE.Mesh(plinthGeom, trimMat);
    plinth.position.y = 0.19;
    const cap = new THREE.Mesh(capGeom, trimMat);
    cap.position.y = 7.37;

    group.add(shaft, plinth, cap);
    arenaScene.add(group);
    colliders.push(shaft, plinth);

    const occGroup = new THREE.Group();
    occGroup.position.set(px, 0, pz);
    const occShaft = new THREE.Mesh(shaftGeom);
    occShaft.position.y = 3.6;
    const occPlinth = new THREE.Mesh(plinthGeom);
    occPlinth.position.y = 0.19;
    const occCap = new THREE.Mesh(capGeom);
    occCap.position.y = 7.37;
    occGroup.add(occShaft, occPlinth, occCap);
    occluderScene.add(occGroup);

    obstacles.push({
      x: px,
      z: pz,
      halfWidth: 1.12,
      halfDepth: 1.12,
    });
  });

  // 4. 4 Low-poly street barriers (concrete jersey barricades)
  const barrierBaseGeom = new THREE.BoxGeometry(3.2, 0.42, 0.84).toNonIndexed();
  barrierBaseGeom.computeVertexNormals();
  const barrierTopGeom = new THREE.BoxGeometry(3.12, 0.68, 0.48).toNonIndexed();
  barrierTopGeom.computeVertexNormals();
  disposables.push(barrierBaseGeom, barrierTopGeom);

  BARRIER_SPECS.forEach((b, idx) => {
    const group = new THREE.Group();
    group.name = `CityBarrier_${idx + 1}`;
    group.position.set(b.x, 0, b.z);
    group.rotation.y = b.rotY;

    const base = new THREE.Mesh(barrierBaseGeom, trimMat);
    base.position.y = 0.21;
    const top = new THREE.Mesh(barrierTopGeom, barrierMat);
    top.position.y = 0.76;
    group.add(base, top);
    arenaScene.add(group);
    colliders.push(base, top);

    const occGroup = new THREE.Group();
    occGroup.position.set(b.x, 0, b.z);
    occGroup.rotation.y = b.rotY;
    const occBase = new THREE.Mesh(barrierBaseGeom);
    occBase.position.y = 0.21;
    const occTop = new THREE.Mesh(barrierTopGeom);
    occTop.position.y = 0.76;
    occGroup.add(occBase, occTop);
    occluderScene.add(occGroup);

    const rotated = Math.abs(Math.sin(b.rotY)) > 0.5;
    obstacles.push({
      x: b.x,
      z: b.z,
      halfWidth: rotated ? 0.45 : 1.62,
      halfDepth: rotated ? 1.62 : 0.45,
    });
  });

  // 5. Perimeter rooftop parapet walls (8 clean architectural curb blocks framing combat ring)
  const parapetGeom = new THREE.BoxGeometry(8.2, 1.35, 1.1).toNonIndexed();
  parapetGeom.computeVertexNormals();
  disposables.push(parapetGeom);

  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const r = boundsRadius + 1.1;
    const px = Math.cos(angle) * r;
    const pz = Math.sin(angle) * r;

    const wall = new THREE.Mesh(parapetGeom, trimMat);
    wall.position.set(px, 0.675, pz);
    wall.rotation.y = -angle + Math.PI / 2;
    arenaScene.add(wall);
    colliders.push(wall);

    const occWall = new THREE.Mesh(parapetGeom);
    occWall.position.copy(wall.position);
    occWall.rotation.copy(wall.rotation);
    occluderScene.add(occWall);
  }

  // 6. Instanced stylized streetlights around plaza perimeter (1 draw call)
  const poleGeom = new THREE.BoxGeometry(0.18, 4.6, 0.18).toNonIndexed();
  poleGeom.computeVertexNormals();
  const poleInst = new THREE.InstancedMesh(poleGeom, trimMat, 8);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const r = boundsRadius + 0.5;
    dummy.position.set(Math.cos(angle) * r, 2.3, Math.sin(angle) * r);
    dummy.rotation.set(0, -angle, 0);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  arenaScene.add(poleInst);
  disposables.push(poleGeom);

  // 7. Surrounding low-poly anime skyline buildings
  const unitBox = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  unitBox.computeVertexNormals();
  disposables.push(unitBox);

  for (const b of SKYLINE_BUILDINGS) {
    const mat =
      b.tone === 'light' ? bldgLightMat : b.tone === 'dark' ? bldgDarkMat : bldgMidMat;
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.scale.set(b.w, b.h, b.d);
    mesh.position.set(b.x, b.h * 0.5 - 2.0, b.z);
    arenaScene.add(mesh);

    // Rooftop mechanical block silhouette
    const roofBlock = new THREE.Mesh(unitBox, trimMat);
    roofBlock.scale.set(b.w * 0.42, 2.2, b.d * 0.42);
    roofBlock.position.set(b.x + b.w * 0.12, b.h - 2.0 + 1.1, b.z - b.d * 0.1);
    arenaScene.add(roofBlock);
  }

  // 8. Ground blob shadows under P1 & P2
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
    id: 'city',
    displayName: 'City',
    arenaScene,
    occluderScene,
    colliders,
    obstacles,
    boundsRadius,
    spawns: {
      p1: new THREE.Vector3(0, 0, -2.2),
      p2: new THREE.Vector3(0, 0, 2.0),
    },
    p1Shadow,
    p2Shadow,
    backgroundColor: 0x6b8db5,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
      arenaScene.clear();
      occluderScene.clear();
    },
  };
}
