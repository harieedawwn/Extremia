import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { DeformBoneName, RigBoneName } from '../animation/motor6d-combat-schema.ts';
import {
  FOOT_SOLE_OFFSET_Y,
  buildCanonicalBoneHierarchy,
} from '../animation/rig-rest-layout.ts';
import { createCelMrtMaterial } from '../render/cel-material.ts';
import { mountHairOnHead, type MountedHairHandle } from './hair-loader.ts';
import { FIGHTER_ROSTER, type FighterSpec, type SandboxFighterId } from './roster.ts';

export interface FighterInstance {
  id: string;
  fighterId: SandboxFighterId;
  spec: FighterSpec;
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  material: THREE.ShaderMaterial;
  skeleton: THREE.Skeleton;
  bones: Map<RigBoneName, THREE.Bone>;
  hair: MountedHairHandle | null;
  setHitFlash: (amount: number) => void;
  dispose: () => void;
}

interface SegmentGeometryPiece {
  geometry: THREE.BufferGeometry;
  deformBone: DeformBoneName;
  baseColor: THREE.Color;
  partId: number;
  accentMask: number;
}

/**
 * Creates a closed flat-shaded tapered rectangular prism spanning y in [yBottom, yTop].
 */
function createTaperedPrism(
  wBottom: number,
  dBottom: number,
  wTop: number,
  dTop: number,
  yBottom: number,
  yTop: number,
  zOffsetBottom = 0,
  zOffsetTop = 0,
): THREE.BufferGeometry {
  const bx = wBottom * 0.5;
  const bz = dBottom * 0.5;
  const tx = wTop * 0.5;
  const tz = dTop * 0.5;

  const v = [
    [-bx, yBottom, -bz + zOffsetBottom],
    [bx, yBottom, -bz + zOffsetBottom],
    [bx, yBottom, bz + zOffsetBottom],
    [-bx, yBottom, bz + zOffsetBottom],
    [-tx, yTop, -tz + zOffsetTop],
    [tx, yTop, -tz + zOffsetTop],
    [tx, yTop, tz + zOffsetTop],
    [-tx, yTop, tz + zOffsetTop],
  ] as const;

  const quads: readonly (readonly [number, number, number, number])[] = [
    [3, 2, 6, 7], // +Z front
    [1, 0, 4, 5], // -Z back
    [2, 1, 5, 6], // +X left
    [0, 3, 7, 4], // -X right
    [7, 6, 5, 4], // +Y top
    [0, 1, 2, 3], // -Y bottom
  ];

  const positions: number[] = [];
  for (const [a, b, c, d] of quads) {
    const va = v[a]!;
    const vb = v[b]!;
    const vc = v[c]!;
    const vd = v[d]!;
    positions.push(
      va[0], va[1], va[2],
      vb[0], vb[1], vb[2],
      vc[0], vc[1], vc[2],
      va[0], va[1], va[2],
      vc[0], vc[1], vc[2],
      vd[0], vd[1], vd[2],
    );
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Smooth blank faceless oval head centered at (0, 0, 0) in DEF_Head local space
 * (matching normalized GLB hair head radius R = 0.145m).
 */
function createFacelessOvalHead(widthScale = 1.0): THREE.BufferGeometry {
  const geom = new THREE.SphereGeometry(1, 16, 12).toNonIndexed();
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const chinTaper = y < 0 ? 1 + y * 0.24 : 1;
    x *= 0.122 * widthScale * chinTaper;
    y *= 0.144;
    z *= 0.130 * chinTaper;

    if (y < -0.02 && z > 0) {
      z += 0.011 * (-y / 0.144);
    }

    pos.setXYZ(i, x, y, z);
  }

  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds Kai's detached silhouette: baggy open-front jacket with tall standing collar,
 * flared cuffs & baggy pants, mitten fists, blocky shoes.
 */
function buildKaiPieces(spec: FighterSpec): SegmentGeometryPiece[] {
  const colHead = new THREE.Color(spec.headColor);
  const colJacket = new THREE.Color(spec.baseColor);
  const colInner = new THREE.Color(spec.secondaryBaseColor);
  const colPants = new THREE.Color(spec.secondaryBaseColor);
  const colHand = new THREE.Color(spec.headColor);
  const colShoe = new THREE.Color(spec.shoeColor);

  const pieces: SegmentGeometryPiece[] = [];

  // Smooth faceless oval head (centered at DEF_Head origin)
  pieces.push({
    geometry: createFacelessOvalHead(1.0),
    deformBone: 'DEF_Head',
    baseColor: colHead,
    partId: 1,
    accentMask: 0,
  });

  // UpperTorso: inner chest core + open-front left/right jacket lapels + tall standing collar
  pieces.push({
    geometry: createTaperedPrism(0.28, 0.19, 0.40, 0.22, 0.025, 0.335),
    deformBone: 'DEF_UpperTorso',
    baseColor: colInner,
    partId: 3,
    accentMask: 0,
  });
  // Open-front baggy jacket left & right front panels
  const lapelL = createTaperedPrism(0.135, 0.23, 0.165, 0.255, 0.018, 0.345);
  lapelL.translate(0.125, 0, 0.012);
  pieces.push({
    geometry: lapelL,
    deformBone: 'DEF_UpperTorso',
    baseColor: colJacket,
    partId: 3,
    accentMask: 0,
  });
  const lapelR = createTaperedPrism(0.135, 0.23, 0.165, 0.255, 0.018, 0.345);
  lapelR.translate(-0.125, 0, 0.012);
  pieces.push({
    geometry: lapelR,
    deformBone: 'DEF_UpperTorso',
    baseColor: colJacket,
    partId: 3,
    accentMask: 0,
  });
  // Tall standing anime collar
  const collarBack = createTaperedPrism(0.22, 0.05, 0.25, 0.055, 0.33, 0.425, -0.08, -0.095);
  pieces.push({
    geometry: collarBack,
    deformBone: 'DEF_UpperTorso',
    baseColor: colJacket,
    partId: 3,
    accentMask: 0,
  });
  const collarL = createTaperedPrism(0.05, 0.16, 0.055, 0.17, 0.33, 0.415);
  collarL.translate(0.115, 0, -0.005);
  pieces.push({
    geometry: collarL,
    deformBone: 'DEF_UpperTorso',
    baseColor: colJacket,
    partId: 3,
    accentMask: 0,
  });
  const collarR = createTaperedPrism(0.05, 0.16, 0.055, 0.17, 0.33, 0.415);
  collarR.translate(-0.115, 0, -0.005);
  pieces.push({
    geometry: collarR,
    deformBone: 'DEF_UpperTorso',
    baseColor: colJacket,
    partId: 3,
    accentMask: 0,
  });

  // LowerTorso: compact pelvic block with subtle gap below jacket hem
  pieces.push({
    geometry: createTaperedPrism(0.275, 0.19, 0.305, 0.205, 0.015, 0.185),
    deformBone: 'DEF_LowerTorso',
    baseColor: colPants,
    partId: 4,
    accentMask: 0,
  });

  // Arms: baggy sleeves + wide flared jacket cuffs + angular mitten fists
  const armSides: readonly { side: 'L' | 'R'; basePartId: number }[] = [
    { side: 'L', basePartId: 5 },
    { side: 'R', basePartId: 8 },
  ];
  for (const { side, basePartId } of armSides) {
    pieces.push({
      geometry: createTaperedPrism(0.155, 0.155, 0.130, 0.130, -0.255, -0.018),
      deformBone: `DEF_UpperArm_${side}`,
      baseColor: colJacket,
      partId: basePartId,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.185, 0.185, 0.135, 0.135, -0.248, -0.022),
      deformBone: `DEF_LowerArm_${side}`,
      baseColor: colJacket,
      partId: basePartId + 1,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.092, 0.098, 0.104, 0.106, -0.118, -0.018, 0.008, 0),
      deformBone: `DEF_Hand_${side}`,
      baseColor: colHand,
      partId: basePartId + 2,
      accentMask: 0,
    });
  }

  // Legs & Feet: flared baggy pants + blocky wedge shoes
  const legSides: readonly { side: 'L' | 'R'; basePartId: number }[] = [
    { side: 'L', basePartId: 11 },
    { side: 'R', basePartId: 14 },
  ];
  for (const { side, basePartId } of legSides) {
    pieces.push({
      geometry: createTaperedPrism(0.192, 0.198, 0.168, 0.178, -0.395, -0.022),
      deformBone: `DEF_UpperLeg_${side}`,
      baseColor: colPants,
      partId: basePartId,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.222, 0.226, 0.164, 0.174, -0.365, -0.022),
      deformBone: `DEF_LowerLeg_${side}`,
      baseColor: colPants,
      partId: basePartId + 1,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.134, 0.248, 0.112, 0.166, FOOT_SOLE_OFFSET_Y, 0.012, 0.042, 0.015),
      deformBone: `DEF_Foot_${side}`,
      baseColor: colShoe,
      partId: basePartId + 2,
      accentMask: 0,
    });
  }

  return pieces;
}

/**
 * Builds Sora's detached silhouette: slim agile proportions, tapered A-line tunic,
 * sleek slim sleeves & cuffs, agile tapered pants, lightweight wedge shoes.
 */
function buildSoraPieces(spec: FighterSpec): SegmentGeometryPiece[] {
  const colHead = new THREE.Color(spec.headColor);
  const colTunic = new THREE.Color(spec.baseColor);
  const colPants = new THREE.Color(spec.secondaryBaseColor);
  const colHand = new THREE.Color(spec.headColor);
  const colShoe = new THREE.Color(spec.shoeColor);

  const pieces: SegmentGeometryPiece[] = [];

  // Slightly sleeker faceless oval head
  pieces.push({
    geometry: createFacelessOvalHead(0.95),
    deformBone: 'DEF_Head',
    baseColor: colHead,
    partId: 1,
    accentMask: 0,
  });

  // UpperTorso: slim agile tapered tunic bodice + low clean mock collar
  pieces.push({
    geometry: createTaperedPrism(0.245, 0.165, 0.355, 0.195, 0.024, 0.34),
    deformBone: 'DEF_UpperTorso',
    baseColor: colTunic,
    partId: 3,
    accentMask: 0,
  });
  const collarRing = createTaperedPrism(0.155, 0.145, 0.145, 0.138, 0.34, 0.382);
  pieces.push({
    geometry: collarRing,
    deformBone: 'DEF_UpperTorso',
    baseColor: colTunic,
    partId: 3,
    accentMask: 0,
  });

  // LowerTorso: clean A-line flared tunic lower skirt/hem
  pieces.push({
    geometry: createTaperedPrism(0.325, 0.225, 0.242, 0.168, -0.025, 0.185),
    deformBone: 'DEF_LowerTorso',
    baseColor: colTunic,
    partId: 4,
    accentMask: 0,
  });

  // Arms: slim tapered sleeves & compact cuffs + slender mitten fists
  const armSides: readonly { side: 'L' | 'R'; basePartId: number }[] = [
    { side: 'L', basePartId: 5 },
    { side: 'R', basePartId: 8 },
  ];
  for (const { side, basePartId } of armSides) {
    pieces.push({
      geometry: createTaperedPrism(0.106, 0.106, 0.114, 0.114, -0.255, -0.018),
      deformBone: `DEF_UpperArm_${side}`,
      baseColor: colTunic,
      partId: basePartId,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.098, 0.098, 0.104, 0.104, -0.248, -0.022),
      deformBone: `DEF_LowerArm_${side}`,
      baseColor: colTunic,
      partId: basePartId + 1,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.076, 0.082, 0.084, 0.088, -0.112, -0.018, 0.006, 0),
      deformBone: `DEF_Hand_${side}`,
      baseColor: colHand,
      partId: basePartId + 2,
      accentMask: 0,
    });
  }

  // Legs & Feet: slim agile trousers + sleek tapered shoes
  const legSides: readonly { side: 'L' | 'R'; basePartId: number }[] = [
    { side: 'L', basePartId: 11 },
    { side: 'R', basePartId: 14 },
  ];
  for (const { side, basePartId } of legSides) {
    pieces.push({
      geometry: createTaperedPrism(0.132, 0.138, 0.146, 0.152, -0.395, -0.022),
      deformBone: `DEF_UpperLeg_${side}`,
      baseColor: colPants,
      partId: basePartId,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.112, 0.118, 0.128, 0.134, -0.365, -0.022),
      deformBone: `DEF_LowerLeg_${side}`,
      baseColor: colPants,
      partId: basePartId + 1,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.112, 0.228, 0.094, 0.148, FOOT_SOLE_OFFSET_Y, 0.010, 0.040, 0.014),
      deformBone: `DEF_Foot_${side}`,
      baseColor: colShoe,
      partId: basePartId + 2,
      accentMask: 0,
    });
  }

  return pieces;
}

/**
 * Builds Vex's detached silhouette: broader bulky brawler torso, heavy arms & fists,
 * heavy brawler boots, and crimson wrist wraps & waist belt (#B8262E) as the single accent.
 */
function buildVexPieces(spec: FighterSpec): SegmentGeometryPiece[] {
  const colHead = new THREE.Color(spec.headColor);
  const colTorso = new THREE.Color(spec.baseColor);
  const colPants = new THREE.Color(spec.secondaryBaseColor);
  const colHand = new THREE.Color(spec.headColor);
  const colShoe = new THREE.Color(spec.shoeColor);
  const colAccent = new THREE.Color(spec.accentColor);

  const pieces: SegmentGeometryPiece[] = [];

  // Slightly broader jaw faceless oval head
  pieces.push({
    geometry: createFacelessOvalHead(1.06),
    deformBone: 'DEF_Head',
    baseColor: colHead,
    partId: 1,
    accentMask: 0,
  });

  // UpperTorso: broad heavy brawler chest & squared shoulders
  pieces.push({
    geometry: createTaperedPrism(0.35, 0.23, 0.52, 0.285, 0.025, 0.35),
    deformBone: 'DEF_UpperTorso',
    baseColor: colTorso,
    partId: 3,
    accentMask: 0,
  });

  // LowerTorso: sturdy pelvic block + CRIMSON WAIST BELT (single colored accent)
  pieces.push({
    geometry: createTaperedPrism(0.32, 0.22, 0.345, 0.235, 0.015, 0.185),
    deformBone: 'DEF_LowerTorso',
    baseColor: colPants,
    partId: 4,
    accentMask: 0,
  });
  pieces.push({
    geometry: createTaperedPrism(0.358, 0.248, 0.362, 0.252, 0.125, 0.195),
    deformBone: 'DEF_LowerTorso',
    baseColor: colAccent,
    partId: 17,
    accentMask: 1,
  });

  // Arms: thick brawler arms + CRIMSON WRIST WRAPS (single colored accent) + chunky fists
  const armSides: readonly { side: 'L' | 'R'; basePartId: number; wrapPartId: number }[] = [
    { side: 'L', basePartId: 5, wrapPartId: 18 },
    { side: 'R', basePartId: 8, wrapPartId: 19 },
  ];
  for (const { side, basePartId, wrapPartId } of armSides) {
    pieces.push({
      geometry: createTaperedPrism(0.168, 0.168, 0.182, 0.182, -0.255, -0.016),
      deformBone: `DEF_UpperArm_${side}`,
      baseColor: colTorso,
      partId: basePartId,
      accentMask: 0,
    });
    // Upper portion of forearm (matte grey)
    pieces.push({
      geometry: createTaperedPrism(0.158, 0.158, 0.166, 0.166, -0.175, -0.022),
      deformBone: `DEF_LowerArm_${side}`,
      baseColor: colTorso,
      partId: basePartId + 1,
      accentMask: 0,
    });
    // Crimson wrist wrap cuff (distinct partId for crisp ink separation)
    pieces.push({
      geometry: createTaperedPrism(0.164, 0.164, 0.168, 0.168, -0.252, -0.175),
      deformBone: `DEF_LowerArm_${side}`,
      baseColor: colAccent,
      partId: wrapPartId,
      accentMask: 1,
    });
    // Heavy chunky brawler mitten fist
    pieces.push({
      geometry: createTaperedPrism(0.116, 0.122, 0.124, 0.126, -0.126, -0.018, 0.008, 0),
      deformBone: `DEF_Hand_${side}`,
      baseColor: colHand,
      partId: basePartId + 2,
      accentMask: 0,
    });
  }

  // Legs & Feet: sturdy brawler trousers + heavy squared boots
  const legSides: readonly { side: 'L' | 'R'; basePartId: number }[] = [
    { side: 'L', basePartId: 11 },
    { side: 'R', basePartId: 14 },
  ];
  for (const { side, basePartId } of legSides) {
    pieces.push({
      geometry: createTaperedPrism(0.208, 0.214, 0.194, 0.204, -0.395, -0.022),
      deformBone: `DEF_UpperLeg_${side}`,
      baseColor: colPants,
      partId: basePartId,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.216, 0.222, 0.186, 0.194, -0.365, -0.022),
      deformBone: `DEF_LowerLeg_${side}`,
      baseColor: colPants,
      partId: basePartId + 1,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.154, 0.268, 0.132, 0.188, FOOT_SOLE_OFFSET_Y, 0.016, 0.044, 0.016),
      deformBone: `DEF_Foot_${side}`,
      baseColor: colShoe,
      partId: basePartId + 2,
      accentMask: 0,
    });
  }

  return pieces;
}

/**
 * Builds neutral matte grey faceless Training Dummy mannequin.
 */
function buildDummyPieces(spec: FighterSpec): SegmentGeometryPiece[] {
  const colHead = new THREE.Color(spec.headColor);
  const colBody = new THREE.Color(spec.baseColor);
  const colLower = new THREE.Color(spec.secondaryBaseColor);
  const colShoe = new THREE.Color(spec.shoeColor);

  const pieces: SegmentGeometryPiece[] = [];

  pieces.push({
    geometry: createFacelessOvalHead(1.0),
    deformBone: 'DEF_Head',
    baseColor: colHead,
    partId: 1,
    accentMask: 0,
  });
  pieces.push({
    geometry: createTaperedPrism(0.29, 0.19, 0.40, 0.22, 0.025, 0.34),
    deformBone: 'DEF_UpperTorso',
    baseColor: colBody,
    partId: 3,
    accentMask: 0,
  });
  pieces.push({
    geometry: createTaperedPrism(0.27, 0.185, 0.295, 0.195, 0.015, 0.185),
    deformBone: 'DEF_LowerTorso',
    baseColor: colLower,
    partId: 4,
    accentMask: 0,
  });

  const armSides: readonly { side: 'L' | 'R'; basePartId: number }[] = [
    { side: 'L', basePartId: 5 },
    { side: 'R', basePartId: 8 },
  ];
  for (const { side, basePartId } of armSides) {
    pieces.push({
      geometry: createTaperedPrism(0.128, 0.128, 0.128, 0.128, -0.255, -0.018),
      deformBone: `DEF_UpperArm_${side}`,
      baseColor: colBody,
      partId: basePartId,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.122, 0.122, 0.122, 0.122, -0.248, -0.022),
      deformBone: `DEF_LowerArm_${side}`,
      baseColor: colBody,
      partId: basePartId + 1,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.088, 0.094, 0.096, 0.098, -0.115, -0.018, 0.006, 0),
      deformBone: `DEF_Hand_${side}`,
      baseColor: colHead,
      partId: basePartId + 2,
      accentMask: 0,
    });
  }

  const legSides: readonly { side: 'L' | 'R'; basePartId: number }[] = [
    { side: 'L', basePartId: 11 },
    { side: 'R', basePartId: 14 },
  ];
  for (const { side, basePartId } of legSides) {
    pieces.push({
      geometry: createTaperedPrism(0.164, 0.168, 0.156, 0.162, -0.395, -0.022),
      deformBone: `DEF_UpperLeg_${side}`,
      baseColor: colLower,
      partId: basePartId,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.158, 0.164, 0.148, 0.154, -0.365, -0.022),
      deformBone: `DEF_LowerLeg_${side}`,
      baseColor: colLower,
      partId: basePartId + 1,
      accentMask: 0,
    });
    pieces.push({
      geometry: createTaperedPrism(0.126, 0.236, 0.108, 0.160, FOOT_SOLE_OFFSET_Y, 0.012, 0.040, 0.014),
      deformBone: `DEF_Foot_${side}`,
      baseColor: colShoe,
      partId: basePartId + 2,
      accentMask: 0,
    });
  }

  return pieces;
}

/**
 * Merges detached low-poly segment geometries into 1 single SkinnedMesh BufferGeometry
 * with rigid 1.0 weights to DEF_* leaf bones, per-segment part IDs, and accent masks.
 */
function buildMergedFighterGeometry(
  pieces: readonly SegmentGeometryPiece[],
  boneMap: Map<RigBoneName, THREE.Bone>,
  boneIndexMap: Map<RigBoneName, number>,
): THREE.BufferGeometry {
  let totalVerts = 0;
  const prepared: Array<{
    geom: THREE.BufferGeometry;
    boneIdx: number;
    color: THREE.Color;
    partId: number;
    accentMask: number;
  }> = [];

  for (const piece of pieces) {
    const defBone = boneMap.get(piece.deformBone);
    const boneIdx = boneIndexMap.get(piece.deformBone);
    if (!defBone || boneIdx === undefined) {
      throw new Error(`Missing deform bone '${piece.deformBone}' during fighter build.`);
    }

    const g = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone();
    g.applyMatrix4(defBone.matrixWorld);
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }

    const posAttr = g.getAttribute('position');
    totalVerts += posAttr.count;
    prepared.push({
      geom: g,
      boneIdx,
      color: piece.baseColor,
      partId: piece.partId,
      accentMask: piece.accentMask,
    });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const baseColors = new Float32Array(totalVerts * 3);
  const partIds = new Float32Array(totalVerts);
  const accentMasks = new Float32Array(totalVerts);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);

  let vCursor = 0;
  for (const item of prepared) {
    const pos = item.geom.getAttribute('position') as THREE.BufferAttribute;
    const norm = item.geom.getAttribute('normal') as THREE.BufferAttribute;

    for (let i = 0; i < pos.count; i++) {
      const i3 = vCursor * 3;
      const i4 = vCursor * 4;

      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);

      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);

      baseColors[i3] = item.color.r;
      baseColors[i3 + 1] = item.color.g;
      baseColors[i3 + 2] = item.color.b;

      partIds[vCursor] = item.partId;
      accentMasks[vCursor] = item.accentMask;

      skinIndices[i4] = item.boneIdx;
      skinIndices[i4 + 1] = 0;
      skinIndices[i4 + 2] = 0;
      skinIndices[i4 + 3] = 0;

      skinWeights[i4] = 1.0;
      skinWeights[i4 + 1] = 0.0;
      skinWeights[i4 + 2] = 0.0;
      skinWeights[i4 + 3] = 0.0;

      vCursor++;
    }

    item.geom.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('aBaseColor', new THREE.BufferAttribute(baseColors, 3));
  merged.setAttribute('aPartId', new THREE.BufferAttribute(partIds, 1));
  merged.setAttribute('aAccentMask', new THREE.BufferAttribute(accentMasks, 1));
  merged.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  merged.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  merged.computeBoundingSphere();

  return merged;
}

function buildFighterTemplate(spec: FighterSpec): THREE.Group {
  const { rootBone, bones, boneMap, boneIndexMap } = buildCanonicalBoneHierarchy();

  let pieces: SegmentGeometryPiece[];
  switch (spec.silhouette) {
    case 'baggy_jacket':
      pieces = buildKaiPieces(spec);
      break;
    case 'slim_tunic':
      pieces = buildSoraPieces(spec);
      break;
    case 'bulky_brawler':
      pieces = buildVexPieces(spec);
      break;
    case 'dummy':
      pieces = buildDummyPieces(spec);
      break;
  }

  const geometry = buildMergedFighterGeometry(pieces, boneMap, boneIndexMap);
  const skeleton = new THREE.Skeleton(bones);

  const templateMat = createCelMrtMaterial({
    baseColor: spec.baseColor,
    accentColor: spec.accentColor,
    objectId: 10,
    useRigAttributes: true,
  });

  const skinnedMesh = new THREE.SkinnedMesh(geometry, templateMat);
  skinnedMesh.name = `FighterSkinnedMesh_${spec.id}`;
  skinnedMesh.frustumCulled = false;
  skinnedMesh.add(rootBone);
  skinnedMesh.bind(skeleton);

  const templateRoot = new THREE.Group();
  templateRoot.name = `FighterTemplate_${spec.id}`;
  templateRoot.add(skinnedMesh);
  templateRoot.updateMatrixWorld(true);

  return templateRoot;
}

export interface SpawnRosterFighterOptions {
  slotId: string;
  fighterId: SandboxFighterId;
  objectIdBase: number;
}

/**
 * Caches the 36-bone detached low-poly body templates for Kai, Sora, Vex, and Dummy,
 * clones instances strictly via SkeletonUtils.clone() (Rule 03), and mounts the
 * cached normalized GLB hair directly onto DEF_Head with 2-band cel MRT toon shading.
 */
export class FighterFactory {
  private readonly templates = new Map<SandboxFighterId, THREE.Group>();

  private getOrBuildTemplate(fighterId: SandboxFighterId): THREE.Group {
    const existing = this.templates.get(fighterId);
    if (existing) {
      return existing;
    }
    const spec = FIGHTER_ROSTER[fighterId];
    const built = buildFighterTemplate(spec);
    this.templates.set(fighterId, built);
    return built;
  }

  public async spawn(options: SpawnRosterFighterOptions): Promise<FighterInstance> {
    const spec = FIGHTER_ROSTER[options.fighterId];
    const template = this.getOrBuildTemplate(options.fighterId);

    const cloned = SkeletonUtils.clone(template) as THREE.Group;
    cloned.name = `Fighter_${options.slotId}_${spec.id}`;

    let skinnedMesh: THREE.SkinnedMesh | null = null;
    const bones = new Map<RigBoneName, THREE.Bone>();

    cloned.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        skinnedMesh = obj;
      }
      if (obj instanceof THREE.Bone) {
        bones.set(obj.name as RigBoneName, obj);
      }
    });

    if (!skinnedMesh) {
      throw new Error(`Cloned fighter '${options.slotId}' (${spec.id}) is missing its SkinnedMesh.`);
    }

    const mesh = skinnedMesh as THREE.SkinnedMesh;
    mesh.frustumCulled = false;

    const material = createCelMrtMaterial({
      baseColor: spec.baseColor,
      accentColor: spec.accentColor,
      objectId: options.objectIdBase,
      useRigAttributes: true,
    });
    mesh.material = material;

    // Mount normalized GLB hair directly onto DEF_Head at local (0, offsetY, 0), rot (0,0,0), scale (1,1,1)
    let hair: MountedHairHandle | null = null;
    const defHeadBone = bones.get('DEF_Head');
    if (spec.hairUrl && spec.hairColor !== null && defHeadBone) {
      try {
        hair = await mountHairOnHead({
          hairUrl: spec.hairUrl,
          defHeadBone,
          color: spec.hairColor,
          shadowColor: spec.hairShadowColor ?? undefined,
          objectId: options.objectIdBase + 2,
          offsetY: spec.hairOffsetY,
        });
      } catch (err) {
        console.warn(`[Extremia] Hair load failed for ${spec.id}, continuing with base head:`, err);
      }
    }

    const skeleton = mesh.skeleton;

    const setHitFlash = (amount: number): void => {
      const bodyUniform = material.uniforms['uHitFlash'];
      if (bodyUniform) {
        bodyUniform.value = amount;
      }
      if (hair) {
        const hairUniform = hair.material.uniforms['uHitFlash'];
        if (hairUniform) {
          hairUniform.value = amount;
        }
      }
    };

    return {
      id: options.slotId,
      fighterId: options.fighterId,
      spec,
      root: cloned,
      skinnedMesh: mesh,
      material,
      skeleton,
      bones,
      hair,
      setHitFlash,
      dispose: () => {
        hair?.dispose();
        skeleton.dispose();
        material.dispose();
        cloned.removeFromParent();
      },
    };
  }

  public dispose(): void {
    for (const template of this.templates.values()) {
      template.traverse((obj) => {
        if (obj instanceof THREE.SkinnedMesh) {
          obj.skeleton.dispose();
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }
    this.templates.clear();
  }
}
