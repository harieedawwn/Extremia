import * as THREE from 'three';

export const PROCEDURAL_VFX_TEXTURE_SIZE = 256;

function hash2i(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2i(x0, y0, period, seed);
  const n10 = hash2i(x0 + 1, y0, period, seed);
  const n01 = hash2i(x0, y0 + 1, period, seed);
  const n11 = hash2i(x0 + 1, y0 + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbm3Tileable(u: number, v: number): number {
  const o1 = tileableValueNoise(u, v, 8, 11) * 0.57;
  const o2 = tileableValueNoise(u, v, 16, 23) * 0.29;
  const o3 = tileableValueNoise(u, v, 32, 47) * 0.14;
  return Math.min(Math.max(o1 + o2 + o3, 0), 1);
}

/**
 * 2-pass exact Voronoi Border SDF + F1 distance (never F2 - F1).
 */
function exactVoronoiTileable(u: number, v: number, cells: number): { borderSdf: number; f1: number } {
  const px = u * cells;
  const py = v * cells;
  const cx = Math.floor(px);
  const cy = Math.floor(py);

  let bestDistSq = 1e9;
  let bestOx = 0;
  let bestOy = 0;
  let bestCellX = 0;
  let bestCellY = 0;

  // Pass 1: find closest feature point
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx;
      const gy = cy + dy;
      const jx = hash2i(gx, gy, cells, 101);
      const jy = hash2i(gx, gy, cells, 211);
      const ox = gx + jx - px;
      const oy = gy + jy - py;
      const dSq = ox * ox + oy * oy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestOx = ox;
        bestOy = oy;
        bestCellX = gx;
        bestCellY = gy;
      }
    }
  }

  // Pass 2: exact perpendicular distance to closest Voronoi bisector
  let minEdgeDist = 1e9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx;
      const gy = cy + dy;
      if (gx === bestCellX && gy === bestCellY) {
        continue;
      }
      const jx = hash2i(gx, gy, cells, 101);
      const jy = hash2i(gx, gy, cells, 211);
      const ox = gx + jx - px;
      const oy = gy + jy - py;

      const diffX = ox - bestOx;
      const diffY = oy - bestOy;
      const diffLen = Math.hypot(diffX, diffY);
      if (diffLen < 1e-6) {
        continue;
      }
      const midX = 0.5 * (bestOx + ox);
      const midY = 0.5 * (bestOy + oy);
      const edgeDist = (midX * diffX + midY * diffY) / diffLen;
      if (edgeDist < minEdgeDist) {
        minEdgeDist = edgeDist;
      }
    }
  }

  return {
    borderSdf: Math.min(Math.max(minEdgeDist, 0), 1),
    f1: Math.min(Math.max(Math.sqrt(bestDistSq), 0), 1),
  };
}

/**
 * Generates the single 256x256 RGBA8 procedural VFX DataTexture (256 KB VRAM, 0 external files):
 * - R: 3-octave tileable fBm noise
 * - G: 2-pass exact Voronoi Border SDF
 * - B: Voronoi F1 cells
 * - A: Anisotropic motion streaks
 */
export function createProceduralVfxDataTexture(): THREE.DataTexture {
  const size = PROCEDURAL_VFX_TEXTURE_SIZE;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      const r = fbm3Tileable(u, v);
      const vor = exactVoronoiTileable(u, v, 8);
      const streak =
        tileableValueNoise(u, v * 0.25, 32, 307) * 0.65 +
        tileableValueNoise(u, v * 0.125, 64, 409) * 0.35;

      data[idx] = Math.round(r * 255);
      data[idx + 1] = Math.round(vor.borderSdf * 255);
      data[idx + 2] = Math.round(vor.f1 * 255);
      data[idx + 3] = Math.round(Math.min(Math.max(streak, 0), 1) * 255);
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}
