import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createCelMrtMaterial } from '../render/cel-material.ts';
import { FIGHTER_ROSTER, MVP_FIGHTER_IDS } from './roster.ts';

const gltfLoader = new GLTFLoader();
const hairSceneCache = new Map<string, Promise<THREE.Group>>();

/**
 * Loads and caches a normalized GLB hair asset via GLTFLoader.
 * Subsequent mounts clone the cached geometry/hierarchy without re-fetching.
 */
export function loadHairAsset(url: string): Promise<THREE.Group> {
  const existing = hairSceneCache.get(url);
  if (existing) {
    return existing;
  }

  const promise = new Promise<THREE.Group>((resolve, reject) => {
    gltfLoader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.frustumCulled = false;
            if (!obj.geometry.getAttribute('normal')) {
              obj.geometry.computeVertexNormals();
            }
          }
        });
        resolve(root);
      },
      undefined,
      (err) => {
        hairSceneCache.delete(url);
        reject(err);
      },
    );
  });

  hairSceneCache.set(url, promise);
  return promise;
}

/**
 * Preloads all 3 MVP fighter GLB hairs in parallel behind the startup loading overlay.
 */
export async function preloadAllFighterHairs(): Promise<void> {
  const urls: string[] = [];
  for (const id of MVP_FIGHTER_IDS) {
    const url = FIGHTER_ROSTER[id].hairUrl;
    if (url) {
      urls.push(url);
    }
  }
  await Promise.allSettled(urls.map((url) => loadHairAsset(url)));
}

export interface MountedHairHandle {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  dispose: () => void;
}

export interface MountHairOptions {
  hairUrl: string;
  defHeadBone: THREE.Bone;
  color: THREE.ColorRepresentation;
  shadowColor?: THREE.ColorRepresentation;
  objectId: number;
  offsetY?: number;
}

/**
 * Clones a cached normalized GLB hair, replaces its materials with Extremia's
 * 2-band WebGL2 MRT cel-shading Toon material, and mounts it directly onto DEF_Head
 * at local position (0, offsetY, 0), rotation (0, 0, 0), scale (1, 1, 1).
 */
export async function mountHairOnHead(options: MountHairOptions): Promise<MountedHairHandle> {
  const template = await loadHairAsset(options.hairUrl);
  const cloned = template.clone(true);
  cloned.name = `MountedHair_${options.objectId}`;

  // Clamp fine-tune Y offset strictly within +/-0.015m
  const safeOffsetY = THREE.MathUtils.clamp(options.offsetY ?? 0, -0.015, 0.015);
  cloned.position.set(0, safeOffsetY, 0);
  cloned.rotation.set(0, 0, 0);
  cloned.scale.set(1, 1, 1);

  const hairMat = createCelMrtMaterial({
    baseColor: options.color,
    shadowColor: options.shadowColor,
    objectId: options.objectId,
    twoBand: true,
    doubleSide: true,
  });

  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.material = hairMat;
      obj.frustumCulled = false;
    }
  });

  options.defHeadBone.add(cloned);

  return {
    group: cloned,
    material: hairMat,
    dispose: () => {
      cloned.removeFromParent();
      hairMat.dispose();
    },
  };
}
