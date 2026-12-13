import * as THREE from 'three';
import {
  createArenaCelMaterial,
  createArenaFloorMaterial,
  createInstancedGrassMaterial,
  createSkyDomeMaterial,
} from '../render/cel-material.ts';
import {
  createBlobShadowMesh,
  type ArenaObstacleCollider,
  type PlayableArenaInstance,
} from './types.ts';

const MONOLITH_SPECS: ReadonlyArray<{
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
}> = [
  { x: -7.6, z: -6.8, w: 2.1, h: 4.8, d: 1.9, rotY: 0.25 },
  { x: 7.8, z: -6.2, w: 2.3, h: 5.4, d: 2.0, rotY: -0.35 },
  { x: -8.2, z: 7.0, w: 2.0, h: 4.2, d: 2.2, rotY: 0.42 },
  { x: 7.4, z: 7.4, w: 2.2, h: 5.0, d: 1.8, rotY: -0.18 },
  { x: -13.2, z: 0.4, w: 2.4, h: 3.6, d: 2.2, rotY: 0.12 },
  { x: 13.4, z: -0.6, w: 2.4, h: 3.9, d: 2.1, rotY: -0.28 },
];

const MOUNTAIN_PEAKS: ReadonlyArray<{
  x: number;
  z: number;
  radius: number;
  height: number;
}> = [
  { x: -42, z: -34, radius: 18, height: 22 },
  { x: -16, z: -48, radius: 22, height: 28 },
  { x: 14, z: -46, radius: 20, height: 24 },
  { x: 42, z: -32, radius: 19, height: 26 },
  { x: 48, z: 8, radius: 20, height: 21 },
  { x: 36, z: 40, radius: 21, height: 25 },
  { x: 2, z: 50, radius: 24, height: 29 },
  { x: -34, z: 42, radius: 19, height: 23 },
  { x: -48, z: 10, radius: 21, height: 25 },
];

function createGrassTuftGeometry(): THREE.BufferGeometry {
  // 2 crossed flat triangular blades per tuft (12 verts, zero alpha discard)
  const positions = new Float32Array([
    // Blade A
    -0.12, 0.0, 0.0,
    0.12, 0.0, 0.0,
    0.0, 0.44, 0.04,
    // Blade B (rotated 90 deg)
    0.0, 0.0, -0.12,
    0.0, 0.0, 0.12,
    -0.03, 0.40, 0.0,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Arena 2: Open Plains (Wide Sunlit Anime Training Field, 720p Cel-Shaded)
 * - Sunlit cel-shaded meadow ground with warm sandstone boundary ring
 * - Instanced low-poly swaying grass tufts (vertex-shader sine sway, 1 draw call)
 * - 6 scattered low-poly monolith rocks registered in BOTH occluderScene (Low-Res
 *   Depth Pre-Pass) and arena collision/raycast bounds
 * - Terraced cel-shaded cliff perimeter + distant anime mountain silhouettes
 */
export function createPlainsArena(): PlayableArenaInstance {
  const boundsRadius = 21.5;
  const arenaScene = new THREE.Scene();
  const occluderScene = new THREE.Scene();
  const colliders: THREE.Object3D[] = [];
  const obstacles: ArenaObstacleCollider[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Bright sunlit anime sky dome
  const skyGeom = new THREE.SphereGeometry(90, 20, 12);
  const skyMat = createSkyDomeMaterial({
    zenithColor: 0x3b7ec8,
    midColor: 0x7cb6e8,
    horizonColor: 0xc2dff5,
  });
  const skyMesh = new THREE.Mesh(skyGeom, skyMat);
  skyMesh.frustumCulled = false;
  arenaScene.add(skyMesh);
  disposables.push(skyGeom, skyMat);

  // 2. Sunlit stylized cel-shaded meadow floor
  const floorGeom = new THREE.CircleGeometry(66, 48);
  floorGeom.rotateX(-Math.PI / 2);
  const floorMat = createArenaFloorMaterial({
    boundsRadius,
    tileA: 0x6ea353,
    tileB: 0x64994c,
    gridLineColor: 0x4e7e3b,
    ringAccentColor: 0xdcc08a,
    fogColor: 0xc2dff5,
  });
  const floorMesh = new THREE.Mesh(floorGeom, floorMat);
  floorMesh.name = 'OpenPlainsFloor';
  arenaScene.add(floorMesh);
  disposables.push(floorGeom, floorMat);

  const floorOccluder = new THREE.Mesh(floorGeom);
  occluderScene.add(floorOccluder);

  // Shared 720p cel materials
  const rockMat = createArenaCelMaterial({
    baseColor: 0x8f948e,
    shadowColor: 0x5c6260,
    highlightColor: 0xb5bbb2,
    fogColor: 0xc2dff5,
    bandStripeHeight: 1.65,
  });
  const cliffMat = createArenaCelMaterial({
    baseColor: 0xa88f6c,
    shadowColor: 0x755f45,
    highlightColor: 0xcab28e,
    fogColor: 0xc2dff5,
  });
  const cliffCapMat = createArenaCelMaterial({
    baseColor: 0x6b9f50,
    shadowColor: 0x497336,
    highlightColor: 0x8cc26c,
    fogColor: 0xc2dff5,
  });
  const mountainMat = createArenaCelMaterial({
    baseColor: 0x7a9ec2,
    shadowColor: 0x557599,
    highlightColor: 0x9ebde0,
    fogColor: 0xc2dff5,
  });
  disposables.push(rockMat, cliffMat, cliffCapMat, mountainMat);

  // 3. 6 Scattered low-poly monolith rocks (visual + occluder + collider + obstacle)
  const monolithGeom = new THREE.CylinderGeometry(0.42, 0.62, 1, 6, 1).toNonIndexed();
  monolithGeom.computeVertexNormals();
  disposables.push(monolithGeom);

  MONOLITH_SPECS.forEach((m, idx) => {
    const mesh = new THREE.Mesh(monolithGeom, rockMat);
    mesh.name = `PlainsMonolith_${idx + 1}`;
    mesh.scale.set(m.w, m.h, m.d);
    mesh.position.set(m.x, m.h * 0.5 - 0.1, m.z);
    mesh.rotation.y = m.rotY;
    arenaScene.add(mesh);
    colliders.push(mesh);

    const occMesh = new THREE.Mesh(monolithGeom);
    occMesh.scale.copy(mesh.scale);
    occMesh.position.copy(mesh.position);
    occMesh.rotation.copy(mesh.rotation);
    occluderScene.add(occMesh);

    obstacles.push({
      x: m.x,
      z: m.z,
      halfWidth: m.w * 0.55,
      halfDepth: m.d * 0.55,
    });
  });

  // 4. Terraced cliff perimeter ringing the training field (12 stylized flat-topped bluffs)
  const cliffBodyGeom = new THREE.BoxGeometry(10.5, 4.4, 3.6).toNonIndexed();
  cliffBodyGeom.computeVertexNormals();
  const cliffTopGeom = new THREE.BoxGeometry(10.8, 0.55, 3.9).toNonIndexed();
  cliffTopGeom.computeVertexNormals();
  disposables.push(cliffBodyGeom, cliffTopGeom);

  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const r = boundsRadius + 3.2;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    const heightScale = i % 2 === 0 ? 1.0 : 1.42;

    const cliffGroup = new THREE.Group();
    cliffGroup.position.set(cx, 0, cz);
    cliffGroup.rotation.y = -angle + Math.PI / 2;

    const body = new THREE.Mesh(cliffBodyGeom, cliffMat);
    body.scale.y = heightScale;
    body.position.y = 2.2 * heightScale;

    const top = new THREE.Mesh(cliffTopGeom, cliffCapMat);
    top.position.y = 4.4 * heightScale + 0.275;

    cliffGroup.add(body, top);
    arenaScene.add(cliffGroup);
    colliders.push(body);

    const occBody = new THREE.Mesh(cliffBodyGeom);
    occBody.position.set(cx, 2.2 * heightScale, cz);
    occBody.rotation.y = cliffGroup.rotation.y;
    occBody.scale.y = heightScale;
    occluderScene.add(occBody);
  }

  // 5. Distant stylized low-poly mountain silhouettes
  const peakGeom = new THREE.ConeGeometry(1, 1, 5, 1).toNonIndexed();
  peakGeom.computeVertexNormals();
  disposables.push(peakGeom);

  for (const peak of MOUNTAIN_PEAKS) {
    const mesh = new THREE.Mesh(peakGeom, mountainMat);
    mesh.scale.set(peak.radius, peak.height, peak.radius);
    mesh.position.set(peak.x, peak.height * 0.5 - 1.0, peak.z);
    mesh.rotation.y = (peak.x + peak.z) * 0.05;
    arenaScene.add(mesh);
  }

  // 6. InstancedMesh swaying low-poly grass tufts (1 draw call, deterministic distribution)
  const grassGeom = createGrassTuftGeometry();
  const grassMat = createInstancedGrassMaterial(0x528844, 0x82be5d, 0xc2dff5);
  const tuftCount = 160;
  const grassInst = new THREE.InstancedMesh(grassGeom, grassMat, tuftCount);
  const dummy = new THREE.Object3D();

  let placed = 0;
  for (let i = 0; i < tuftCount * 2 && placed < tuftCount; i++) {
    // Deterministic golden-angle phyllotaxis across the training field (avoiding center spawn circle)
    const frac = (i + 1) / (tuftCount * 2);
    const radius = 3.8 + Math.sqrt(frac) * (boundsRadius - 4.4);
    const theta = i * 2.399963229728653;
    const gx = Math.cos(theta) * radius;
    const gz = Math.sin(theta) * radius;

    // Skip tufts inside monolith footprints
    let insideRock = false;
    for (const obs of obstacles) {
      if (
        Math.abs(gx - obs.x) < obs.halfWidth + 0.5 &&
        Math.abs(gz - obs.z) < obs.halfDepth + 0.5
      ) {
        insideRock = true;
        break;
      }
    }
    if (insideRock) continue;

    dummy.position.set(gx, 0, gz);
    dummy.rotation.set(0, theta, 0);
    const s = 0.78 + ((i * 37) % 100) / 180;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  grassInst.count = placed;
  grassInst.instanceMatrix.needsUpdate = true;
  arenaScene.add(grassInst);
  disposables.push(grassGeom, grassMat);

  // 7. Ground blob shadows under P1 & P2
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
    id: 'plains',
    displayName: 'Open Plains',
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
    backgroundColor: 0x7cb6e8,
    update: (elapsedTimeSec: number) => {
      const timeU = grassMat.uniforms['uTime'];
      if (timeU) {
        timeU.value = elapsedTimeSec;
      }
    },
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
      arenaScene.clear();
      occluderScene.clear();
    },
  };
}
