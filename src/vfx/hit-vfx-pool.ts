import * as THREE from 'three';

const IMPACT_VFX_VERTEX_SHADER = /* glsl */ `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const IMPACT_VFX_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D uNoiseTex;
uniform vec3 uCoreColor;
uniform vec3 uRimColor;
uniform float uProgress;
uniform float uOpacity;
uniform float uSeed;

in vec2 vUv;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);

  // Sample booted 256x256 procedural DataTexture: R=fBm, G=Voronoi border SDF, A=streaks
  vec2 noiseUv = vUv * 1.4 + vec2(uSeed, uProgress * 0.65);
  vec4 n = texture(uNoiseTex, noiseUv);

  float ringCenter = mix(0.18, 0.84, uProgress);
  float ringWidth = mix(0.26, 0.08, uProgress);
  float ringDist = abs(r - ringCenter);
  float ringMask = smoothstep(ringWidth, ringWidth * 0.25, ringDist);

  // Stylized anime jagged burst modulated by fBm & Voronoi border SDF (zero discard!)
  float jag = mix(0.75, 1.25, n.r * 0.65 + n.g * 0.35);
  float coreBurst = smoothstep(0.55 * (1.0 - uProgress * 0.7), 0.05, r * jag);
  float intensity = clamp((ringMask * 0.9 + coreBurst * 1.15) * (1.0 - uProgress) * uOpacity, 0.0, 1.0);

  vec3 col = mix(uRimColor, uCoreColor, clamp(coreBurst + n.a * 0.25, 0.0, 1.0));
  // Premultiplied alpha output (Rule 01: zero discard in transparent VFX shaders)
  gColor = vec4(col * intensity * 1.35, intensity);
  // Keep objectId = 0 when nearly invisible so outline pass never draws boxes around transparent quads
  float vfxId = step(0.18, intensity) * 0.98;
  gMeta = vec4(0.5, 0.5, vfxId, 0.0);
}
`;

interface PooledImpactSlot {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  duration: number;
  baseScale: number;
  endScale: number;
  billboard: boolean;
}

/**
 * Zero-GC pooled procedural combat hit-spark / shockwave ring VFX using the booted
 * 256x256 RGBA8 procedural DataTexture (Premultiplied Alpha CustomBlending, zero discard,
 * allowOverride = false so energy blazes over monochrome Impact Frames).
 */
export class HitVfxPool {
  private readonly slots: PooledImpactSlot[] = [];
  private readonly quadGeom: THREE.PlaneGeometry;
  private cursor = 0;

  constructor(scene: THREE.Scene, noiseTexture: THREE.DataTexture, poolSize = 10) {
    this.quadGeom = new THREE.PlaneGeometry(1, 1);

    for (let i = 0; i < poolSize; i++) {
      const material = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: IMPACT_VFX_VERTEX_SHADER,
        fragmentShader: IMPACT_VFX_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendEquation: THREE.AddEquation,
        uniforms: {
          uNoiseTex: { value: noiseTexture },
          uCoreColor: { value: new THREE.Color(0xfff1cc) },
          uRimColor: { value: new THREE.Color(0xff6b3d) },
          uProgress: { value: 0 },
          uOpacity: { value: 0 },
          uSeed: { value: i * 0.17 },
        },
      });
      // Rule 01: allowOverride = false keeps fiery VFX glowing during monochrome Impact Frames
      material.allowOverride = false;

      const mesh = new THREE.Mesh(this.quadGeom, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);

      this.slots.push({
        mesh,
        material,
        active: false,
        age: 0,
        duration: 0.22,
        baseScale: 0.8,
        endScale: 2.2,
        billboard: true,
      });
    }
  }

  public spawnHitSpark(
    worldPos: THREE.Vector3,
    isHeavy = false,
  ): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;
    if (!slot) return;

    slot.active = true;
    slot.age = 0;
    slot.duration = isHeavy ? 0.28 : 0.2;
    slot.baseScale = isHeavy ? 0.95 : 0.7;
    slot.endScale = isHeavy ? 2.6 : 1.75;
    slot.billboard = true;

    slot.mesh.position.copy(worldPos);
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;

    const rimUniform = slot.material.uniforms['uRimColor'];
    const coreUniform = slot.material.uniforms['uCoreColor'];
    if (rimUniform) {
      (rimUniform.value as THREE.Color).set(isHeavy ? 0xff4422 : 0xff7b42);
    }
    if (coreUniform) {
      (coreUniform.value as THREE.Color).set(isHeavy ? 0xfff7dc : 0xffe4b5);
    }
  }

  public spawnDashRing(worldPos: THREE.Vector3, yawRad: number): void {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;
    if (!slot) return;

    slot.active = true;
    slot.age = 0;
    slot.duration = 0.24;
    slot.baseScale = 0.75;
    slot.endScale = 2.15;
    slot.billboard = false;

    slot.mesh.position.copy(worldPos);
    slot.mesh.position.y = Math.max(0.85, worldPos.y);
    slot.mesh.rotation.set(0, yawRad, 0);
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;

    const rimUniform = slot.material.uniforms['uRimColor'];
    const coreUniform = slot.material.uniforms['uCoreColor'];
    if (rimUniform) (rimUniform.value as THREE.Color).set(0xff7e4a);
    if (coreUniform) (coreUniform.value as THREE.Color).set(0xfff4de);
  }

  /**
   * Temporarily activates one slot at center during startup Pre-Warm so the VFX
   * GLSL3 shader compiles cleanly on GPU behind the loading overlay.
   */
  public setPreWarmVisible(visible: boolean, position?: THREE.Vector3): void {
    const slot = this.slots[0];
    if (!slot) return;
    slot.mesh.visible = visible;
    if (visible && position) {
      slot.mesh.position.copy(position);
      slot.mesh.scale.setScalar(0.5);
      const pU = slot.material.uniforms['uProgress'];
      const oU = slot.material.uniforms['uOpacity'];
      if (pU) pU.value = 0.35;
      if (oU) oU.value = 0.9;
    } else if (!visible && !slot.active) {
      const oU = slot.material.uniforms['uOpacity'];
      if (oU) oU.value = 0;
    }
  }

  public step(vfxDt: number, camera: THREE.Camera): void {
    for (const slot of this.slots) {
      if (!slot.active) continue;

      slot.age += vfxDt;
      const t = Math.min(slot.age / Math.max(slot.duration, 1e-4), 1);
      if (t >= 1) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }

      const scale = THREE.MathUtils.lerp(slot.baseScale, slot.endScale, 1 - (1 - t) * (1 - t));
      slot.mesh.scale.setScalar(scale);
      if (slot.billboard) {
        slot.mesh.quaternion.copy(camera.quaternion);
      }

      const pU = slot.material.uniforms['uProgress'];
      const oU = slot.material.uniforms['uOpacity'];
      if (pU) pU.value = t;
      if (oU) oU.value = 1 - t * t;
    }
  }

  public dispose(): void {
    for (const slot of this.slots) {
      slot.mesh.removeFromParent();
      slot.material.dispose();
    }
    this.quadGeom.dispose();
  }
}
