import * as THREE from 'three';
import type { FighterInstance } from '../fighters/index.ts';

export type ElementType = 'fire' | 'frost' | 'void' | 'neutral';

export interface AuraTarget {
  id: 'p1' | 'p2';
  position: THREE.Vector3;
  element: ElementType;
  active: boolean;
}

const MAX_PARTICLES = 256;
const MAX_RINGS = 16;
const MAX_SLASHES = 10;
const MAX_CRACKS = 8;
const MAX_PILLARS = 4;
const MAX_AFTERIMAGES = 12;

// ---------------------------------------------------------------------------
// 1. Instanced Particle / Spark / Shard / Lightning Shader (1 Draw Call)
//    Zero `discard`, Premultiplied Alpha CustomBlending, allowOverride = false
// ---------------------------------------------------------------------------
const PARTICLE_VERT = /* glsl */ `
in vec4 aColor;
in vec4 aParams; // x: mode (0=spark, 1=shard, 2=lightning, 3=dust), y: progress, z: seed, w: opacity

out vec2 vUv;
out vec4 vColor;
out vec4 vParams;

void main() {
  vUv = uv;
  vColor = aColor;
  vParams = aParams;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const PARTICLE_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uNoiseTex;

in vec2 vUv;
in vec4 vColor;
in vec4 vParams;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

void main() {
  float mode = vParams.x;
  float progress = vParams.y;
  float seed = vParams.z;
  float opacity = vParams.w;

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  vec4 n = texture(uNoiseTex, vUv * 1.3 + vec2(seed, progress * 0.8));

  float alpha = 0.0;
  vec3 rgb = vColor.rgb;
  float outAlpha = 0.0;

  if (mode < 0.5) {
    // 0: Ember / Spark streak (pointed diamond glow)
    float diamond = abs(p.x) * 1.45 + abs(p.y) * 0.72;
    float core = smoothstep(0.85, 0.12, diamond + (n.r - 0.5) * 0.25);
    alpha = core * opacity;
    rgb = mix(vColor.rgb, vec3(1.0, 0.96, 0.84), core * 0.65) * 1.45;
    outAlpha = alpha * 0.65;
  } else if (mode < 1.5) {
    // 1: Ice / Guard Shatter crystal shard (crisp faceted cel diamond)
    float facet = max(abs(p.x) * 1.35 + abs(p.y) * 0.65, abs(p.y) * 0.95);
    float mask = smoothstep(0.92, 0.72, facet);
    float spec = step(0.55, n.b) * 0.45;
    alpha = mask * opacity;
    rgb = (vColor.rgb + vec3(spec)) * 1.25;
    outAlpha = alpha * 0.92;
  } else if (mode < 2.5) {
    // 2: Black Flash / Void Jagged Lightning (Premultiplied ink-black core + overbright crimson rim)
    float jag = (n.g - 0.5) * 0.55 + (n.r - 0.5) * 0.25;
    float boltDist = abs(p.x + jag * (1.0 - abs(p.y) * 0.6));
    float endTaper = smoothstep(1.0, 0.15, abs(p.y));
    float rimMask = smoothstep(0.46 * endTaper, 0.12 * endTaper, boltDist) * endTaper;
    float coreMask = smoothstep(0.18 * endTaper, 0.04 * endTaper, boltDist) * endTaper;
    float finalRim = rimMask * opacity;
    float finalCore = coreMask * opacity;
    // Ink-black core has high alpha & near-zero RGB; crimson rim is additive (low alpha, bright RGB)
    rgb = mix(vColor.rgb * 1.9, vec3(0.02, 0.01, 0.03), finalCore) * finalRim;
    outAlpha = clamp(finalCore * 0.94 + finalRim * 0.12, 0.0, 1.0);
    alpha = finalRim;
  } else {
    // 3: Soft cel ground dust puff
    float puff = smoothstep(0.95, 0.22, r + (n.r - 0.5) * 0.35);
    float cel = step(0.32, puff) * 0.75 + step(0.65, puff) * 0.25;
    alpha = cel * opacity * 0.7;
    rgb = vColor.rgb * alpha;
    outAlpha = alpha;
  }

  // Premultiplied output (mode 2 & 3 already premultiplied)
  vec3 premulRgb = (mode < 1.5) ? (rgb * alpha) : rgb;
  gColor = vec4(premulRgb, clamp(outAlpha, 0.0, 1.0));
  float vfxId = step(0.16, alpha) * 0.98;
  gMeta = vec4(0.5, 0.5, vfxId, 0.0);
}
`;

// ---------------------------------------------------------------------------
// 2. Shockwave Ring / Burst / Black Flash Core Shader (Zero discard)
// ---------------------------------------------------------------------------
const RING_VERT = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RING_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uNoiseTex;
uniform vec3 uCoreColor;
uniform vec3 uRimColor;
uniform float uProgress;
uniform float uOpacity;
uniform float uSeed;
uniform float uStyle; // 0=impact burst, 1=ring wave, 2=black flash core, 3=parry star, 4=aura ring

in vec2 vUv;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float steppedProg = floor(uProgress * 15.0) / 15.0;
  vec4 n = texture(uNoiseTex, vUv * 1.5 + vec2(uSeed, steppedProg * 0.7));

  vec3 premulRgb = vec3(0.0);
  float outAlpha = 0.0;
  float vis = 0.0;

  if (uStyle < 0.5) {
    // 0: Stylized anime hit burst
    float ringC = mix(0.18, 0.85, uProgress);
    float ringW = mix(0.26, 0.08, uProgress);
    float ringMask = smoothstep(ringW, ringW * 0.2, abs(r - ringC));
    float jag = mix(0.75, 1.28, n.r * 0.6 + n.g * 0.4);
    float core = smoothstep(0.54 * (1.0 - uProgress * 0.72), 0.05, r * jag);
    float intensity = clamp((ringMask * 0.9 + core * 1.15) * (1.0 - uProgress) * uOpacity, 0.0, 1.0);
    vec3 col = mix(uRimColor, uCoreColor, clamp(core + n.a * 0.25, 0.0, 1.0));
    premulRgb = col * intensity * 1.4;
    outAlpha = intensity;
    vis = intensity;
  } else if (uStyle < 1.5) {
    // 1: Crisp expanding shockwave / frost / evasive ring
    float ringC = mix(0.2, 0.88, uProgress);
    float ringW = mix(0.18, 0.05, uProgress);
    float jag = (n.g - 0.5) * 0.09;
    float ringMask = smoothstep(ringW, ringW * 0.15, abs(r - ringC + jag));
    float innerGlow = smoothstep(ringC, ringC - 0.22, r) * (1.0 - uProgress) * 0.28;
    float intensity = clamp((ringMask + innerGlow) * (1.0 - uProgress * 0.85) * uOpacity, 0.0, 1.0);
    vec3 col = mix(uRimColor, uCoreColor, ringMask * 0.7);
    premulRgb = col * intensity * 1.45;
    outAlpha = intensity * 0.72;
    vis = intensity;
  } else if (uStyle < 2.5) {
    // 2: Signature Vex BLACK FLASH (Premultiplied ink-black center + blazing crimson corona)
    float jag = mix(0.72, 1.32, n.g * 0.7 + n.r * 0.3);
    float star = min(abs(p.x) + abs(p.y) * 0.28, abs(p.y) + abs(p.x) * 0.28);
    float crossFlare = smoothstep(0.45 * (1.0 - uProgress * 0.5), 0.02, star) * (1.0 - r * 0.7);
    float rimMask = smoothstep(0.86, 0.22, r * jag) * (1.0 - uProgress * 0.75);
    float blackCore = smoothstep(0.44 * (1.0 - uProgress * 0.45), 0.14, r * jag);
    float ringPulse = smoothstep(0.12, 0.02, abs(r - mix(0.28, 0.92, uProgress)));
    float intensity = clamp((rimMask + crossFlare + ringPulse) * uOpacity, 0.0, 1.0);
    vec3 rimRgb = mix(uRimColor, uCoreColor, clamp(crossFlare + ringPulse, 0.0, 1.0)) * 2.1;
    // Ink-black core masks background (high alpha, near-0 RGB); crimson corona is pure additive!
    premulRgb = mix(rimRgb * intensity, vec3(0.02, 0.005, 0.02), blackCore * uOpacity);
    outAlpha = clamp(blackCore * uOpacity * 0.95 + intensity * 0.1, 0.0, 1.0);
    vis = max(intensity, blackCore * uOpacity);
  } else if (uStyle < 3.5) {
    // 3: 4-Frame Perfect Parry bright cross star + crisp ring
    float crossX = smoothstep(0.16, 0.01, abs(p.y)) * smoothstep(0.95, 0.05, abs(p.x));
    float crossY = smoothstep(0.16, 0.01, abs(p.x)) * smoothstep(0.95, 0.05, abs(p.y));
    float ring = smoothstep(0.14, 0.02, abs(r - mix(0.22, 0.85, uProgress)));
    float intensity = clamp((crossX + crossY + ring * 0.9) * (1.0 - uProgress * 0.8) * uOpacity, 0.0, 1.0);
    vec3 col = mix(uRimColor, uCoreColor, clamp(crossX + crossY, 0.0, 1.0));
    premulRgb = col * intensity * 1.8;
    outAlpha = intensity * 0.55;
    vis = intensity;
  } else {
    // 4: Continuous Awakening / Domain Aura Ring (uProgress used as elapsed time)
    float pulse = 0.5 + 0.5 * sin(uProgress * 7.5 + uSeed);
    float ringDist = abs(r - (0.72 + pulse * 0.06));
    float ring = smoothstep(0.18, 0.03, ringDist + (n.g - 0.5) * 0.14);
    float inner = smoothstep(0.74, 0.18, r) * (0.22 + 0.18 * n.r);
    float intensity = clamp((ring * 0.95 + inner) * uOpacity, 0.0, 1.0);
    vec3 col = mix(uRimColor, uCoreColor, ring * 0.65);
    premulRgb = col * intensity * 1.4;
    outAlpha = intensity * 0.5;
    vis = intensity;
  }

  gColor = vec4(premulRgb, clamp(outAlpha, 0.0, 1.0));
  float vfxId = step(0.18, vis) * 0.98;
  gMeta = vec4(0.5, 0.5, vfxId, 0.0);
}
`;

// ---------------------------------------------------------------------------
// 3. Curved Slash Arc Shader (Zero discard, stepped cel-noise scroll)
// ---------------------------------------------------------------------------
const SLASH_VERT = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SLASH_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uNoiseTex;
uniform vec3 uCoreColor;
uniform vec3 uRimColor;
uniform float uProgress;
uniform float uOpacity;
uniform float uDarkCore;

in vec2 vUv;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

void main() {
  // vUv.x = along arc (0..1), vUv.y = across ribbon width (0..1)
  float sweepHead = clamp(uProgress * 1.55, 0.0, 1.25);
  float sweepTail = clamp(uProgress * 1.55 - 0.68, -0.1, 1.0);
  float alongMask = smoothstep(sweepTail, sweepTail + 0.18, vUv.x) *
                    smoothstep(sweepHead + 0.08, sweepHead - 0.06, vUv.x);

  float widthDist = abs(vUv.y * 2.0 - 1.0);
  vec4 n = texture(uNoiseTex, vec2(vUv.x * 1.8 - uProgress * 1.2, vUv.y * 1.1));
  float edgeMask = smoothstep(0.95, 0.18, widthDist + (n.r - 0.5) * 0.35);
  float coreBand = smoothstep(0.45, 0.06, widthDist);

  float intensity = clamp(alongMask * edgeMask * (1.0 - uProgress * 0.75) * uOpacity, 0.0, 1.0);
  vec3 col = mix(uRimColor, uCoreColor, coreBand * 0.85) * 1.65;

  float darkMask = coreBand * alongMask * uDarkCore * uOpacity;
  vec3 premulRgb = mix(col * intensity, vec3(0.02, 0.01, 0.03), darkMask * 0.85);
  float outAlpha = clamp(darkMask * 0.9 + intensity * 0.45, 0.0, 1.0);

  gColor = vec4(premulRgb, outAlpha);
  float vfxId = step(0.16, intensity) * 0.98;
  gMeta = vec4(0.5, 0.5, vfxId, 0.0);
}
`;

// ---------------------------------------------------------------------------
// 4. Pooled Ground Crack Quad Shader (polygonOffset: -4, ZERO DecalGeometry)
// ---------------------------------------------------------------------------
const CRACK_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uNoiseTex;
uniform vec3 uCrackColor;
uniform vec3 uGlowColor;
uniform float uProgress;
uniform float uOpacity;

in vec2 vUv;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  vec4 n = texture(uNoiseTex, vUv * 2.1);

  // Voronoi border SDF (G channel) yields crisp radial fracture cracks
  float crackLine = smoothstep(0.24, 0.06, n.g);
  float radialFade = smoothstep(0.96, 0.25, r);
  float glowFade = (1.0 - smoothstep(0.0, 0.45, uProgress));
  float fadeOut = 1.0 - smoothstep(0.65, 1.0, uProgress);

  float alpha = crackLine * radialFade * fadeOut * uOpacity;
  vec3 col = mix(uCrackColor, uGlowColor * 1.5, glowFade * 0.75);

  gColor = vec4(col * alpha, alpha * 0.92);
  float vfxId = step(0.18, alpha) * 0.98;
  gMeta = vec4(0.5, 0.5, vfxId, 0.0);
}
`;

// ---------------------------------------------------------------------------
// 5. Elemental Pillar / Flame Cone & Afterimage Silhouette Shaders
// ---------------------------------------------------------------------------
const PILLAR_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uNoiseTex;
uniform vec3 uCoreColor;
uniform vec3 uRimColor;
uniform float uProgress;
uniform float uOpacity;
uniform float uMode; // 0=flame cone (15Hz stepped), 1=ice crystal pillar, 2=silhouette afterimage

in vec2 vUv;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

void main() {
  float stepped = floor(uProgress * 15.0) / 15.0;
  vec4 n = texture(uNoiseTex, vec2(vUv.x * 2.0, vUv.y * 1.4 - stepped * 1.6));

  if (uMode < 0.5) {
    // Rising cel-flame cone (Kai)
    float heightFade = smoothstep(1.0, 0.15, vUv.y) * smoothstep(0.0, 0.12, vUv.y);
    float flame = step(0.28, n.r * 0.7 + heightFade * 0.65);
    float inner = step(0.62, n.r * 0.5 + heightFade * 0.6);
    float alpha = flame * (1.0 - uProgress * 0.85) * uOpacity;
    vec3 col = mix(uRimColor, uCoreColor, inner) * 1.5;
    gColor = vec4(col * alpha, alpha * 0.65);
    gMeta = vec4(0.5, 0.5, step(0.18, alpha) * 0.98, 0.0);
  } else if (uMode < 1.5) {
    // Ice crystal pillar (Sora)
    float band = step(0.45, n.b) * 0.35 + 0.65;
    float alpha = (1.0 - smoothstep(0.7, 1.0, uProgress)) * uOpacity;
    vec3 col = mix(uRimColor, uCoreColor, band) * 1.25;
    gColor = vec4(col * alpha, alpha * 0.92);
    gMeta = vec4(0.5, 0.5, step(0.18, alpha) * 0.98, 0.0);
  } else {
    // Translucent elemental afterimage silhouette
    float alpha = (1.0 - uProgress) * uOpacity * 0.72;
    vec3 col = mix(uRimColor, uCoreColor, 0.35 + n.a * 0.25) * 1.3;
    gColor = vec4(col * alpha, alpha * 0.55);
    gMeta = vec4(0.5, 0.5, step(0.16, alpha) * 0.98, 0.0);
  }
}
`;

interface ParticleSlot {
  active: boolean;
  age: number;
  duration: number;
  mode: number;
  seed: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  drag: number;
  scaleX: number;
  scaleY: number;
  endScaleMult: number;
  color: THREE.Color;
  billboard: boolean;
  yaw: number;
  roll: number;
  spinRate: number;
}

interface RingSlot {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  duration: number;
  baseScale: number;
  endScale: number;
  billboard: boolean;
}

interface SlashSlot {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  duration: number;
  baseScale: number;
  endScale: number;
  spinSpeed: number;
}

interface CrackSlot {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  duration: number;
}

interface PillarSlot {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  duration: number;
  targetScaleY: number;
  baseRadius: number;
  isIce: boolean;
}

interface AfterimageSlot {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  active: boolean;
  age: number;
  duration: number;
}

interface ElementPalette {
  core: number;
  rim: number;
  darkCore: boolean;
}

const ELEMENT_PALETTES: Record<ElementType, ElementPalette> = {
  fire: { core: 0xfff3c4, rim: 0xff6a1a, darkCore: false },
  frost: { core: 0xe6fbff, rim: 0x6ce0ff, darkCore: false },
  void: { core: 0xff2846, rim: 0xa80b2a, darkCore: true },
  neutral: { core: 0xfff4de, rim: 0xff8c4a, darkCore: false },
};

function createCurvedSlashGeometry(): THREE.BufferGeometry {
  // 14 segments x 2 tris = 28 tris per side (56 tris with inner/outer curve)
  const segments = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const arcSpan = Math.PI * 1.15;
  const startAngle = -arcSpan * 0.5;
  const innerR = 0.62;
  const outerR = 1.25;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ang = startAngle + t * arcSpan;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const taper = Math.sin(t * Math.PI);
    const rIn = THREE.MathUtils.lerp(outerR - 0.1, innerR, taper);

    positions.push(s * rIn, 0, c * rIn);
    uvs.push(t, 0);

    positions.push(s * outerR, 0, c * outerR);
    uvs.push(t, 1);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createVfxMaterial(
  vertexShader: string,
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>,
  polygonOffset = false,
): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquation: THREE.AddEquation,
    polygonOffset,
    polygonOffsetFactor: polygonOffset ? -4 : 0,
    polygonOffsetUnits: polygonOffset ? -4 : 0,
    uniforms,
  });
  // Rule 01: allowOverride = false keeps elemental VFX blazing over monochrome Impact Frames
  mat.allowOverride = false;
  return mat;
}

/**
 * Full JJK-Style Pooled Elemental VFX System (Milestone 4):
 * - 100% procedural using the booted 256x256 RGBA8 DataTexture (0 external textures)
 * - Zero `discard`, Premultiplied Alpha CustomBlending, `allowOverride = false`
 * - Zero `UnrealBloomPass`, zero `DecalGeometry`, zero GC in hot paths
 */
export class ElementalVfxSystem {
  private readonly scene: THREE.Scene;

  // 1. Instanced Particles (sparks, ice shards, jagged lightning, ground dust)
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleMat: THREE.ShaderMaterial;
  private readonly particleGeom: THREE.PlaneGeometry;
  private readonly particleColors: Float32Array;
  private readonly particleParams: Float32Array;
  private readonly particleColorAttr: THREE.InstancedBufferAttribute;
  private readonly particleParamAttr: THREE.InstancedBufferAttribute;
  private readonly particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // 2. Shockwave Rings / Hit Bursts / Black Flash / Parry Flash
  private readonly rings: RingSlot[] = [];
  private ringCursor = 0;

  // 3. Curved Slash Arcs
  private readonly slashGeom: THREE.BufferGeometry;
  private readonly slashes: SlashSlot[] = [];
  private slashCursor = 0;

  // 4. Pooled Ground Cracks (polygonOffset: -4)
  private readonly cracks: CrackSlot[] = [];
  private crackCursor = 0;

  // 5. Elemental Pillars (Kai Flame Cone / Sora Ice Crystal Pillar)
  private readonly coneGeom: THREE.BufferGeometry;
  private readonly iceGeom: THREE.BufferGeometry;
  private readonly pillars: PillarSlot[] = [];
  private pillarCursor = 0;

  // 6. Pooled Silhouette Afterimages
  private readonly afterimageGeom: THREE.CapsuleGeometry;
  private readonly afterimageHeadGeom: THREE.SphereGeometry;
  private readonly afterimages: AfterimageSlot[] = [];
  private afterimageCursor = 0;

  // 7. Persistent Awakening Auras (P1 & P2)
  private readonly auraRings: Map<'p1' | 'p2', { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }> =
    new Map();
  private auraClock = 0;
  private auraParticleAccum = 0;

  private readonly quadGeom: THREE.PlaneGeometry;
  private readonly dummyObj = new THREE.Object3D();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchEuler = new THREE.Euler();
  private readonly scratchPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, noiseTexture: THREE.DataTexture) {
    this.scene = scene;
    this.quadGeom = new THREE.PlaneGeometry(1, 1);

    // --- 1. Instanced Particles ---
    this.particleGeom = new THREE.PlaneGeometry(1, 1);
    this.particleColors = new Float32Array(MAX_PARTICLES * 4);
    this.particleParams = new Float32Array(MAX_PARTICLES * 4);
    this.particleColorAttr = new THREE.InstancedBufferAttribute(this.particleColors, 4);
    this.particleColorAttr.setUsage(THREE.DynamicDrawUsage);
    this.particleParamAttr = new THREE.InstancedBufferAttribute(this.particleParams, 4);
    this.particleParamAttr.setUsage(THREE.DynamicDrawUsage);

    this.particleGeom.setAttribute('aColor', this.particleColorAttr);
    this.particleGeom.setAttribute('aParams', this.particleParamAttr);

    this.particleMat = createVfxMaterial(PARTICLE_VERT, PARTICLE_FRAG, {
      uNoiseTex: { value: noiseTexture },
    });

    this.particleMesh = new THREE.InstancedMesh(this.particleGeom, this.particleMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    this.scene.add(this.particleMesh);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        age: 0,
        duration: 0.3,
        mode: 0,
        seed: (i * 0.37) % 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        gravity: 0,
        drag: 3,
        scaleX: 0.2,
        scaleY: 0.4,
        endScaleMult: 0.4,
        color: new THREE.Color(0xffffff),
        billboard: true,
        yaw: 0,
        roll: 0,
        spinRate: 0,
      });
    }

    // --- 2. Shockwave Rings / Bursts / Black Flash / Parry ---
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = createVfxMaterial(RING_VERT, RING_FRAG, {
        uNoiseTex: { value: noiseTexture },
        uCoreColor: { value: new THREE.Color(0xfff1cc) },
        uRimColor: { value: new THREE.Color(0xff6b3d) },
        uProgress: { value: 0 },
        uOpacity: { value: 0 },
        uSeed: { value: i * 0.19 },
        uStyle: { value: 0 },
      });
      const mesh = new THREE.Mesh(this.quadGeom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.rings.push({
        mesh,
        material: mat,
        active: false,
        age: 0,
        duration: 0.25,
        baseScale: 0.8,
        endScale: 2.2,
        billboard: true,
      });
    }

    // --- 3. Curved Slash Arcs ---
    this.slashGeom = createCurvedSlashGeometry();
    for (let i = 0; i < MAX_SLASHES; i++) {
      const mat = createVfxMaterial(SLASH_VERT, SLASH_FRAG, {
        uNoiseTex: { value: noiseTexture },
        uCoreColor: { value: new THREE.Color(0xfff2cc) },
        uRimColor: { value: new THREE.Color(0xff6b22) },
        uProgress: { value: 0 },
        uOpacity: { value: 0 },
        uDarkCore: { value: 0 },
      });
      const mesh = new THREE.Mesh(this.slashGeom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.slashes.push({
        mesh,
        material: mat,
        active: false,
        age: 0,
        duration: 0.2,
        baseScale: 1.0,
        endScale: 1.5,
        spinSpeed: 4,
      });
    }

    // --- 4. Ground Cracks (polygonOffset: -4) ---
    for (let i = 0; i < MAX_CRACKS; i++) {
      const mat = createVfxMaterial(
        RING_VERT,
        CRACK_FRAG,
        {
          uNoiseTex: { value: noiseTexture },
          uCrackColor: { value: new THREE.Color(0x14161e) },
          uGlowColor: { value: new THREE.Color(0xff5522) },
          uProgress: { value: 0 },
          uOpacity: { value: 0 },
        },
        true,
      );
      const mesh = new THREE.Mesh(this.quadGeom, mat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.cracks.push({
        mesh,
        material: mat,
        active: false,
        age: 0,
        duration: 1.4,
      });
    }

    // --- 5. Elemental Pillars (Flame Cone + toNonIndexed Ice Crystal) ---
    this.coneGeom = new THREE.ConeGeometry(0.85, 2.4, 10, 1, true);
    this.coneGeom.translate(0, 1.2, 0);
    const rawIce = new THREE.ConeGeometry(0.65, 2.2, 5, 1, false);
    rawIce.translate(0, 1.1, 0);
    this.iceGeom = rawIce.toNonIndexed();
    rawIce.dispose();

    for (let i = 0; i < MAX_PILLARS; i++) {
      const mat = createVfxMaterial(RING_VERT, PILLAR_FRAG, {
        uNoiseTex: { value: noiseTexture },
        uCoreColor: { value: new THREE.Color(0xfff1b8) },
        uRimColor: { value: new THREE.Color(0xff5e14) },
        uProgress: { value: 0 },
        uOpacity: { value: 0 },
        uMode: { value: 0 },
      });
      const mesh = new THREE.Mesh(this.coneGeom, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.pillars.push({
        mesh,
        material: mat,
        active: false,
        age: 0,
        duration: 0.42,
        targetScaleY: 1.35,
        baseRadius: 1.0,
        isIce: false,
      });
    }

    // --- 6. Silhouette Afterimages ---
    this.afterimageGeom = new THREE.CapsuleGeometry(0.26, 0.95, 4, 8);
    this.afterimageHeadGeom = new THREE.SphereGeometry(0.16, 8, 6);
    for (let i = 0; i < MAX_AFTERIMAGES; i++) {
      const mat = createVfxMaterial(RING_VERT, PILLAR_FRAG, {
        uNoiseTex: { value: noiseTexture },
        uCoreColor: { value: new THREE.Color(0xfff2cc) },
        uRimColor: { value: new THREE.Color(0xff6b22) },
        uProgress: { value: 0 },
        uOpacity: { value: 0 },
        uMode: { value: 2 },
      });
      const group = new THREE.Group();
      const body = new THREE.Mesh(this.afterimageGeom, mat);
      body.position.y = 0.88;
      const head = new THREE.Mesh(this.afterimageHeadGeom, mat);
      head.position.y = 1.62;
      group.add(body, head);
      group.visible = false;
      this.scene.add(group);
      this.afterimages.push({
        group,
        material: mat,
        active: false,
        age: 0,
        duration: 0.26,
      });
    }

    // --- 7. Awakening Auras (P1 & P2) ---
    for (const id of ['p1', 'p2'] as const) {
      const mat = createVfxMaterial(RING_VERT, RING_FRAG, {
        uNoiseTex: { value: noiseTexture },
        uCoreColor: { value: new THREE.Color(0xfff1cc) },
        uRimColor: { value: new THREE.Color(0xff6b22) },
        uProgress: { value: 0 },
        uOpacity: { value: 0 },
        uSeed: { value: id === 'p1' ? 0.13 : 0.71 },
        uStyle: { value: 4 },
      });
      const mesh = new THREE.Mesh(this.quadGeom, mat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.scale.setScalar(2.6);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.auraRings.set(id, { mesh, mat });
    }
  }

  public static fighterIdToElement(fighterId: string): ElementType {
    if (fighterId === 'kai') return 'fire';
    if (fighterId === 'sora') return 'frost';
    if (fighterId === 'vex') return 'void';
    return 'neutral';
  }

  /**
   * Mandatory 2-pass startup Pre-Warm helper: activates one sample of each shader
   * pipeline behind the loading screen so Android WebView never stutters on first cast.
   */
  public setPreWarmVisible(visible: boolean, position?: THREE.Vector3): void {
    const pos = position ?? this.scratchPos.set(0, 1.2, 0);

    const r0 = this.rings[0];
    if (r0) {
      r0.mesh.visible = visible;
      if (visible) {
        r0.mesh.position.copy(pos);
        r0.mesh.scale.setScalar(0.6);
        r0.material.uniforms['uProgress']!.value = 0.35;
        r0.material.uniforms['uOpacity']!.value = 0.9;
      } else if (!r0.active) {
        r0.material.uniforms['uOpacity']!.value = 0;
      }
    }

    const s0 = this.slashes[0];
    if (s0) {
      s0.mesh.visible = visible;
      if (visible) {
        s0.mesh.position.copy(pos);
        s0.material.uniforms['uProgress']!.value = 0.35;
        s0.material.uniforms['uOpacity']!.value = 0.9;
      } else if (!s0.active) {
        s0.material.uniforms['uOpacity']!.value = 0;
      }
    }

    const c0 = this.cracks[0];
    if (c0) {
      c0.mesh.visible = visible;
      if (visible) {
        c0.mesh.position.set(pos.x, 0.03, pos.z);
        c0.material.uniforms['uProgress']!.value = 0.25;
        c0.material.uniforms['uOpacity']!.value = 0.9;
      } else if (!c0.active) {
        c0.material.uniforms['uOpacity']!.value = 0;
      }
    }

    const p0 = this.pillars[0];
    if (p0) {
      p0.mesh.visible = visible;
      if (visible) {
        p0.mesh.position.set(pos.x, 0, pos.z);
        p0.material.uniforms['uProgress']!.value = 0.3;
        p0.material.uniforms['uOpacity']!.value = 0.9;
      } else if (!p0.active) {
        p0.material.uniforms['uOpacity']!.value = 0;
      }
    }

    const a0 = this.afterimages[0];
    if (a0) {
      a0.group.visible = visible;
      if (visible) {
        a0.group.position.set(pos.x, 0, pos.z);
        a0.material.uniforms['uProgress']!.value = 0.3;
        a0.material.uniforms['uOpacity']!.value = 0.7;
      } else if (!a0.active) {
        a0.material.uniforms['uOpacity']!.value = 0;
      }
    }

    if (visible) {
      this.dummyObj.position.copy(pos);
      this.dummyObj.scale.set(0.3, 0.3, 0.3);
      this.dummyObj.updateMatrix();
      this.particleMesh.setMatrixAt(0, this.dummyObj.matrix);
      this.particleColors[0] = 1;
      this.particleColors[1] = 0.5;
      this.particleColors[2] = 0.2;
      this.particleColors[3] = 1;
      this.particleParams[0] = 0;
      this.particleParams[1] = 0.3;
      this.particleParams[2] = 0.2;
      this.particleParams[3] = 0.9;
      this.particleMesh.count = 1;
      this.particleMesh.instanceMatrix.needsUpdate = true;
      this.particleColorAttr.needsUpdate = true;
      this.particleParamAttr.needsUpdate = true;
    } else {
      this.particleMesh.count = 0;
    }
  }

  // -------------------------------------------------------------------------
  // Public High-Level Combat VFX Spawners
  // -------------------------------------------------------------------------

  public spawnHitSpark(
    worldPos: THREE.Vector3,
    isHeavy = false,
    element: ElementType = 'neutral',
  ): void {
    const pal = ELEMENT_PALETTES[element];
    this.spawnRing({
      pos: worldPos,
      style: 0,
      core: pal.core,
      rim: pal.rim,
      baseScale: isHeavy ? 1.05 : 0.72,
      endScale: isHeavy ? 2.75 : 1.85,
      duration: isHeavy ? 0.28 : 0.19,
      billboard: true,
    });

    const count = isHeavy ? 14 : 8;
    const mode = element === 'frost' ? 1 : element === 'void' ? 2 : 0;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = (isHeavy ? 5.5 : 3.6) * (0.65 + Math.random() * 0.7);
      this.spawnParticle({
        pos: worldPos,
        velX: Math.cos(ang) * spd,
        velY: (Math.random() - 0.25) * spd * 0.9 + 1.2,
        velZ: Math.sin(ang) * spd,
        mode,
        color: i % 2 === 0 ? pal.rim : pal.core,
        scaleX: mode === 2 ? 0.22 : 0.14,
        scaleY: mode === 2 ? 0.85 : isHeavy ? 0.52 : 0.34,
        duration: isHeavy ? 0.32 : 0.22,
        gravity: mode === 1 ? 9.5 : 4.5,
        drag: 4.5,
      });
    }
  }

  public spawnBlackFlash(worldPos: THREE.Vector3): void {
    // 1. Signature ink-black core + blazing crimson corona burst
    this.spawnRing({
      pos: worldPos,
      style: 2,
      core: 0xff3b58,
      rim: 0xd90429,
      baseScale: 1.35,
      endScale: 4.4,
      duration: 0.42,
      billboard: true,
    });

    // 2. Secondary expanding crimson shockwave ring
    this.spawnRing({
      pos: worldPos,
      style: 1,
      core: 0xff8095,
      rim: 0xd90429,
      baseScale: 0.9,
      endScale: 4.8,
      duration: 0.36,
      billboard: true,
    });

    // 3. 20 jagged black-and-crimson lightning bolts radiating outward
    for (let i = 0; i < 20; i++) {
      const theta = (i / 20) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const phi = (Math.random() - 0.5) * Math.PI * 0.7;
      const spd = 4.5 + Math.random() * 6.5;
      this.spawnParticle({
        pos: worldPos,
        velX: Math.cos(theta) * Math.cos(phi) * spd,
        velY: Math.sin(phi) * spd * 0.85,
        velZ: Math.sin(theta) * Math.cos(phi) * spd,
        mode: 2,
        color: i % 3 === 0 ? 0xff4d6d : 0xd90429,
        scaleX: 0.28 + Math.random() * 0.14,
        scaleY: 1.15 + Math.random() * 0.75,
        duration: 0.28 + Math.random() * 0.16,
        gravity: 0,
        drag: 5.0,
        roll: Math.random() * Math.PI * 2,
        spinRate: (Math.random() - 0.5) * 6,
      });
    }
  }

  public spawnParryFlash(worldPos: THREE.Vector3): void {
    this.spawnRing({
      pos: worldPos,
      style: 3,
      core: 0xffffff,
      rim: 0x7df9ff,
      baseScale: 0.95,
      endScale: 3.1,
      duration: 0.28,
      billboard: true,
    });
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      this.spawnParticle({
        pos: worldPos,
        velX: Math.cos(ang) * 5.2,
        velY: Math.sin(ang) * 4.0 + 0.8,
        velZ: Math.sin(ang) * 5.2,
        mode: 0,
        color: i % 2 === 0 ? 0xffffff : 0x7df9ff,
        scaleX: 0.13,
        scaleY: 0.55,
        duration: 0.24,
        gravity: 2,
        drag: 5,
      });
    }
  }

  public spawnGuardShatter(worldPos: THREE.Vector3): void {
    this.spawnRing({
      pos: worldPos,
      style: 1,
      core: 0xffffff,
      rim: 0xffb703,
      baseScale: 0.85,
      endScale: 3.4,
      duration: 0.34,
      billboard: true,
    });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 3.5 + Math.random() * 4.5;
      this.spawnParticle({
        pos: worldPos,
        velX: Math.cos(ang) * spd,
        velY: 2.0 + Math.random() * 3.8,
        velZ: Math.sin(ang) * spd,
        mode: 1,
        color: i % 2 === 0 ? 0xffd166 : 0xe0f7ff,
        scaleX: 0.24,
        scaleY: 0.34,
        duration: 0.45 + Math.random() * 0.2,
        gravity: 11,
        drag: 2.2,
        spinRate: (Math.random() - 0.5) * 12,
      });
    }
  }

  public spawnEvasiveBurst(worldPos: THREE.Vector3): void {
    const pos = this.scratchPos.set(worldPos.x, 1.05, worldPos.z);
    this.spawnRing({
      pos,
      style: 1,
      core: 0xffffff,
      rim: 0x90e0ef,
      baseScale: 0.8,
      endScale: 3.8,
      duration: 0.32,
      billboard: false,
      horizontal: true,
    });
    this.spawnDustBurst(worldPos, 10);
  }

  public spawnDashRing(
    worldPos: THREE.Vector3,
    yawRad: number,
    element: ElementType = 'neutral',
  ): void {
    const pal = ELEMENT_PALETTES[element];
    const slot = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    if (!slot) return;

    slot.active = true;
    slot.age = 0;
    slot.duration = 0.24;
    slot.baseScale = 0.78;
    slot.endScale = 2.25;
    slot.billboard = false;

    slot.mesh.position.set(worldPos.x, Math.max(0.9, worldPos.y), worldPos.z);
    slot.mesh.rotation.set(0, yawRad, 0);
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;

    slot.material.uniforms['uStyle']!.value = 1;
    (slot.material.uniforms['uRimColor']!.value as THREE.Color).set(pal.rim);
    (slot.material.uniforms['uCoreColor']!.value as THREE.Color).set(pal.core);

    this.spawnDustBurst(worldPos, 6);
  }

  public spawnSlashArc(
    worldPos: THREE.Vector3,
    yawRad: number,
    element: ElementType,
    tiltRad = 0.25,
    scale = 1.35,
  ): void {
    const slot = this.slashes[this.slashCursor];
    this.slashCursor = (this.slashCursor + 1) % this.slashes.length;
    if (!slot) return;

    const pal = ELEMENT_PALETTES[element];
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.22;
    slot.baseScale = scale * 0.85;
    slot.endScale = scale * 1.25;
    slot.spinSpeed = 5.5;

    slot.mesh.position.set(worldPos.x, Math.max(1.15, worldPos.y), worldPos.z);
    slot.mesh.rotation.set(tiltRad, yawRad, (Math.random() - 0.5) * 0.35);
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;

    (slot.material.uniforms['uCoreColor']!.value as THREE.Color).set(pal.core);
    (slot.material.uniforms['uRimColor']!.value as THREE.Color).set(pal.rim);
    slot.material.uniforms['uDarkCore']!.value = pal.darkCore ? 1.0 : 0.0;
  }

  public spawnGroundCrack(worldPos: THREE.Vector3, element: ElementType = 'neutral'): void {
    const slot = this.cracks[this.crackCursor];
    this.crackCursor = (this.crackCursor + 1) % this.cracks.length;
    if (!slot) return;

    const pal = ELEMENT_PALETTES[element];
    slot.active = true;
    slot.age = 0;
    slot.duration = 1.5;

    slot.mesh.position.set(worldPos.x, 0.03, worldPos.z);
    slot.mesh.rotation.set(-Math.PI * 0.5, 0, Math.random() * Math.PI * 2);
    slot.mesh.scale.setScalar(2.8);
    slot.mesh.visible = true;

    (slot.material.uniforms['uGlowColor']!.value as THREE.Color).set(pal.rim);
    this.spawnDustBurst(worldPos, 10);
  }

  public spawnElementalPillar(worldPos: THREE.Vector3, element: 'fire' | 'frost'): void {
    const slot = this.pillars[this.pillarCursor];
    this.pillarCursor = (this.pillarCursor + 1) % this.pillars.length;
    if (!slot) return;

    const isIce = element === 'frost';
    slot.active = true;
    slot.age = 0;
    slot.duration = isIce ? 0.52 : 0.44;
    slot.targetScaleY = isIce ? 1.45 : 1.7;
    slot.baseRadius = isIce ? 1.05 : 1.15;
    slot.isIce = isIce;

    slot.mesh.geometry = isIce ? this.iceGeom : this.coneGeom;
    slot.mesh.position.set(worldPos.x, 0.02, worldPos.z);
    slot.mesh.rotation.set(0, Math.random() * Math.PI * 2, 0);
    slot.mesh.scale.set(slot.baseRadius, 0.05, slot.baseRadius);
    slot.mesh.visible = true;

    const pal = ELEMENT_PALETTES[element];
    (slot.material.uniforms['uCoreColor']!.value as THREE.Color).set(pal.core);
    (slot.material.uniforms['uRimColor']!.value as THREE.Color).set(pal.rim);
    slot.material.uniforms['uMode']!.value = isIce ? 1 : 0;

    // Burst rising embers or ice crystals around pillar
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      this.spawnParticle({
        pos: this.scratchPos.set(worldPos.x + Math.cos(ang) * 0.5, 0.35, worldPos.z + Math.sin(ang) * 0.5),
        velX: Math.cos(ang) * 2.2,
        velY: 4.5 + Math.random() * 3.5,
        velZ: Math.sin(ang) * 2.2,
        mode: isIce ? 1 : 0,
        color: i % 2 === 0 ? pal.rim : pal.core,
        scaleX: isIce ? 0.22 : 0.16,
        scaleY: isIce ? 0.42 : 0.55,
        duration: 0.42,
        gravity: isIce ? 8.5 : -1.5,
        drag: 2.5,
      });
    }
  }

  public spawnAfterimage(
    worldPos: THREE.Vector3,
    yawRad: number,
    element: ElementType,
  ): void {
    const slot = this.afterimages[this.afterimageCursor];
    this.afterimageCursor = (this.afterimageCursor + 1) % this.afterimages.length;
    if (!slot) return;

    const pal = ELEMENT_PALETTES[element];
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.28;
    slot.group.position.set(worldPos.x, worldPos.y, worldPos.z);
    slot.group.rotation.set(0, yawRad, 0);
    slot.group.visible = true;

    (slot.material.uniforms['uCoreColor']!.value as THREE.Color).set(pal.core);
    (slot.material.uniforms['uRimColor']!.value as THREE.Color).set(pal.rim);
  }

  public spawnGravityPullStreaks(
    attackerPos: THREE.Vector3,
    targetPos: THREE.Vector3,
  ): void {
    for (let i = 0; i < 14; i++) {
      const t = 0.2 + Math.random() * 0.85;
      const sx = THREE.MathUtils.lerp(attackerPos.x, targetPos.x, t) + (Math.random() - 0.5) * 1.4;
      const sy = 0.6 + Math.random() * 1.3;
      const sz = THREE.MathUtils.lerp(attackerPos.z, targetPos.z, t) + (Math.random() - 0.5) * 1.4;
      const dx = attackerPos.x - sx;
      const dy = 1.15 - sy;
      const dz = attackerPos.z - sz;
      this.spawnParticle({
        pos: this.scratchPos.set(sx, sy, sz),
        velX: dx * 3.4,
        velY: dy * 2.5,
        velZ: dz * 3.4,
        mode: 2,
        color: i % 2 === 0 ? 0xff2846 : 0x7b1fa2,
        scaleX: 0.16,
        scaleY: 0.72,
        duration: 0.28,
        gravity: 0,
        drag: 1.5,
      });
    }
  }

  public spawnDustBurst(worldPos: THREE.Vector3, count = 8): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.8 + Math.random() * 2.4;
      this.spawnParticle({
        pos: this.scratchPos.set(worldPos.x, 0.16, worldPos.z),
        velX: Math.cos(ang) * spd,
        velY: 0.6 + Math.random() * 1.1,
        velZ: Math.sin(ang) * spd,
        mode: 3,
        color: 0xd8d3c8,
        scaleX: 0.34,
        scaleY: 0.34,
        duration: 0.35 + Math.random() * 0.15,
        gravity: 1.5,
        drag: 4.5,
      });
    }
  }

  /**
   * Dispatches any Milestone 3 animation clip VFX event ID to its full elemental JJK effect.
   */
  public triggerClipVfxEvent(
    eventId: string,
    owner: FighterInstance,
    ownerPos: THREE.Vector3,
    ownerYaw: number,
    targetPos: THREE.Vector3,
    payload?: Record<string, unknown>,
  ): void {
    const element = ElementalVfxSystem.fighterIdToElement(owner.spec.id);
    const fwdX = Math.sin(ownerYaw);
    const fwdZ = Math.cos(ownerYaw);
    const frontPos = this.scratchPos.set(ownerPos.x + fwdX * 0.85, 1.15, ownerPos.z + fwdZ * 0.85);

    switch (eventId) {
      // --- KAI (Fire/Speed) ---
      case 'ember_trail':
        this.spawnDashRing(ownerPos, ownerYaw, 'fire');
        this.spawnAfterimage(ownerPos, ownerYaw, 'fire');
        this.spawnSlashArc(frontPos, ownerYaw, 'fire', 0.18, 1.3);
        break;
      case 'flare_arc':
        this.spawnSlashArc(frontPos, ownerYaw, 'fire', -0.45, 1.65);
        this.spawnHitSpark(frontPos, false, 'fire');
        break;
      case 'flame_pillar':
        this.spawnElementalPillar(
          this.scratchPos.set(ownerPos.x + fwdX * 0.7, 0, ownerPos.z + fwdZ * 0.7),
          'fire',
        );
        this.spawnRing({
          pos: this.scratchPos.set(ownerPos.x, 0.18, ownerPos.z),
          style: 1,
          core: 0xfff3c4,
          rim: 0xff6a1a,
          baseScale: 0.8,
          endScale: 3.4,
          duration: 0.36,
          billboard: false,
          horizontal: true,
        });
        break;
      case 'ember_vanish':
      case 'ember_appear':
        this.spawnAfterimage(ownerPos, ownerYaw, 'fire');
        this.spawnDashRing(ownerPos, ownerYaw, 'fire');
        this.spawnHitSpark(this.scratchPos.set(ownerPos.x, 1.1, ownerPos.z), false, 'fire');
        break;

      // --- SORA (Frost/Blink) ---
      case 'frost_blink':
      case 'frost_shatter':
      case 'frost_appear':
        this.spawnAfterimage(ownerPos, ownerYaw, 'frost');
        this.spawnDashRing(ownerPos, ownerYaw, 'frost');
        this.spawnHitSpark(this.scratchPos.set(ownerPos.x, 1.15, ownerPos.z), false, 'frost');
        break;
      case 'ice_lance_form':
        this.spawnSlashArc(frontPos, ownerYaw, 'frost', 0.08, 1.5);
        this.spawnHitSpark(frontPos, false, 'frost');
        break;
      case 'frost_ring':
        this.spawnRing({
          pos: this.scratchPos.set(ownerPos.x, 1.05, ownerPos.z),
          style: 1,
          core: 0xf0fcff,
          rim: 0x70e4ff,
          baseScale: 0.9,
          endScale: 3.3,
          duration: 0.3,
          billboard: false,
          horizontal: true,
        });
        this.spawnSlashArc(this.scratchPos.set(ownerPos.x, 1.1, ownerPos.z), ownerYaw, 'frost', 0.05, 1.75);
        break;
      case 'ice_pillar_form':
        this.spawnElementalPillar(
          this.scratchPos.set(ownerPos.x + fwdX * 0.9, 0, ownerPos.z + fwdZ * 0.9),
          'frost',
        );
        break;
      case 'ice_pillar_slam':
        this.spawnGroundCrack(
          this.scratchPos.set(ownerPos.x + fwdX * 0.9, 0.03, ownerPos.z + fwdZ * 0.9),
          'frost',
        );
        this.spawnRing({
          pos: this.scratchPos.set(ownerPos.x + fwdX * 0.9, 0.15, ownerPos.z + fwdZ * 0.9),
          style: 1,
          core: 0xffffff,
          rim: 0x6ce0ff,
          baseScale: 0.9,
          endScale: 3.8,
          duration: 0.36,
          billboard: false,
          horizontal: true,
        });
        break;

      // --- VEX (Void/Black Flash) ---
      case 'void_trail':
        this.spawnAfterimage(ownerPos, ownerYaw, 'void');
        this.spawnSlashArc(frontPos, ownerYaw, 'void', 0.22, 1.55);
        break;
      case 'void_charge':
        this.spawnRing({
          pos: frontPos,
          style: 1,
          core: 0xff2846,
          rim: 0x3b0818,
          baseScale: 1.9,
          endScale: 0.35,
          duration: 0.26,
          billboard: true,
        });
        break;
      case 'black_flash':
        this.spawnBlackFlash(frontPos);
        break;
      case 'void_shockwave':
        this.spawnRing({
          pos: this.scratchPos.set(ownerPos.x + fwdX * 0.7, 0.16, ownerPos.z + fwdZ * 0.7),
          style: 1,
          core: 0xff3b58,
          rim: 0x5c0a1e,
          baseScale: 0.8,
          endScale: 4.5,
          duration: 0.4,
          billboard: false,
          horizontal: true,
        });
        this.spawnHitSpark(frontPos, true, 'void');
        break;
      case 'void_tether':
      case 'void_pull':
        this.spawnGravityPullStreaks(ownerPos, targetPos);
        break;
      case 'crimson_lightning':
        this.spawnAfterimage(ownerPos, ownerYaw, 'void');
        this.spawnHitSpark(this.scratchPos.set(ownerPos.x, 1.15, ownerPos.z), true, 'void');
        this.spawnSlashArc(frontPos, ownerYaw, 'void', -0.3, 1.5);
        break;

      // --- Universal & Awakening ---
      case 'dash_burst':
        this.spawnDashRing(ownerPos, ownerYaw, element);
        break;
      case 'evasive_burst':
        this.spawnEvasiveBurst(ownerPos);
        break;
      case 'guard_shatter':
        this.spawnGuardShatter(this.scratchPos.set(ownerPos.x, 1.25, ownerPos.z));
        break;
      case 'parry_flash':
        this.spawnParryFlash(
          this.scratchPos.set(ownerPos.x + fwdX * 0.45, 1.32, ownerPos.z + fwdZ * 0.45),
        );
        break;
      case 'heavy_charge':
        this.spawnRing({
          pos: frontPos,
          style: 1,
          core: 0xfff0cc,
          rim: ELEMENT_PALETTES[element].rim,
          baseScale: 1.4,
          endScale: 0.4,
          duration: 0.22,
          billboard: true,
        });
        break;
      case 'ground_crack':
        this.spawnGroundCrack(
          this.scratchPos.set(ownerPos.x + fwdX * 0.85, 0.03, ownerPos.z + fwdZ * 0.85),
          element,
        );
        break;
      case 'land_dust':
        this.spawnDustBurst(ownerPos, 9);
        break;
      case 'awakening_gather':
      case 'domain_sign': {
        const el = (payload?.['element'] as ElementType | undefined) ?? element;
        const pal = ELEMENT_PALETTES[el];
        this.spawnRing({
          pos: this.scratchPos.set(ownerPos.x, 1.1, ownerPos.z),
          style: 1,
          core: pal.core,
          rim: pal.rim,
          baseScale: 2.6,
          endScale: 0.5,
          duration: 0.35,
          billboard: false,
          horizontal: true,
        });
        break;
      }
      case 'awakening_burst': {
        const el = (payload?.['element'] as ElementType | undefined) ?? element;
        const pal = ELEMENT_PALETTES[el];
        this.spawnRing({
          pos: this.scratchPos.set(ownerPos.x, 0.2, ownerPos.z),
          style: 1,
          core: pal.core,
          rim: pal.rim,
          baseScale: 0.9,
          endScale: 5.5,
          duration: 0.48,
          billboard: false,
          horizontal: true,
        });
        if (el === 'void') {
          this.spawnBlackFlash(this.scratchPos.set(ownerPos.x, 1.3, ownerPos.z));
        } else {
          this.spawnHitSpark(this.scratchPos.set(ownerPos.x, 1.3, ownerPos.z), true, el);
        }
        break;
      }
      default:
        break;
    }
  }

  public updateAuras(targets: readonly AuraTarget[], vfxDt: number): void {
    this.auraClock += vfxDt;
    this.auraParticleAccum += vfxDt;
    const emitParticles = this.auraParticleAccum >= 0.07;
    if (emitParticles) {
      this.auraParticleAccum = 0;
    }

    for (const t of targets) {
      const entry = this.auraRings.get(t.id);
      if (!entry) continue;
      entry.mesh.visible = t.active;
      if (!t.active) continue;

      const pal = ELEMENT_PALETTES[t.element];
      entry.mesh.position.set(t.position.x, 0.05, t.position.z);
      entry.mesh.rotation.z = this.auraClock * (t.element === 'frost' ? 1.4 : -2.1);
      (entry.mat.uniforms['uCoreColor']!.value as THREE.Color).set(pal.core);
      (entry.mat.uniforms['uRimColor']!.value as THREE.Color).set(pal.rim);
      entry.mat.uniforms['uProgress']!.value = this.auraClock;
      entry.mat.uniforms['uOpacity']!.value = 0.88;

      if (emitParticles) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.45 + Math.random() * 0.55;
        this.spawnParticle({
          pos: this.scratchPos.set(
            t.position.x + Math.cos(ang) * rad,
            0.2 + Math.random() * 0.5,
            t.position.z + Math.sin(ang) * rad,
          ),
          velX: Math.cos(ang) * 0.35,
          velY: t.element === 'frost' ? 1.4 : 2.6,
          velZ: Math.sin(ang) * 0.35,
          mode: t.element === 'frost' ? 1 : t.element === 'void' ? 2 : 0,
          color: Math.random() > 0.4 ? pal.rim : pal.core,
          scaleX: t.element === 'void' ? 0.16 : 0.11,
          scaleY: t.element === 'void' ? 0.55 : 0.32,
          duration: 0.42,
          gravity: 0,
          drag: 1.2,
        });
      }
    }
  }

  public step(vfxDt: number, camera: THREE.Camera): void {
    // 1. Step Rings
    for (const slot of this.rings) {
      if (!slot.active) continue;
      slot.age += vfxDt;
      const t = Math.min(slot.age / Math.max(slot.duration, 1e-4), 1);
      if (t >= 1) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }
      const easeOut = 1 - (1 - t) * (1 - t);
      slot.mesh.scale.setScalar(THREE.MathUtils.lerp(slot.baseScale, slot.endScale, easeOut));
      if (slot.billboard) {
        slot.mesh.quaternion.copy(camera.quaternion);
      }
      slot.material.uniforms['uProgress']!.value = t;
      slot.material.uniforms['uOpacity']!.value = 1 - t * t;
    }

    // 2. Step Slash Arcs
    for (const slot of this.slashes) {
      if (!slot.active) continue;
      slot.age += vfxDt;
      const t = Math.min(slot.age / Math.max(slot.duration, 1e-4), 1);
      if (t >= 1) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }
      slot.mesh.rotation.y += slot.spinSpeed * vfxDt;
      slot.mesh.scale.setScalar(THREE.MathUtils.lerp(slot.baseScale, slot.endScale, t));
      slot.material.uniforms['uProgress']!.value = t;
      slot.material.uniforms['uOpacity']!.value = 1 - t * t;
    }

    // 3. Step Ground Cracks
    for (const slot of this.cracks) {
      if (!slot.active) continue;
      slot.age += vfxDt;
      const t = Math.min(slot.age / Math.max(slot.duration, 1e-4), 1);
      if (t >= 1) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }
      slot.material.uniforms['uProgress']!.value = t;
      slot.material.uniforms['uOpacity']!.value = 0.95;
    }

    // 4. Step Elemental Pillars (easeOutBack pop-up for ice/flame)
    for (const slot of this.pillars) {
      if (!slot.active) continue;
      slot.age += vfxDt;
      const t = Math.min(slot.age / Math.max(slot.duration, 1e-4), 1);
      if (t >= 1) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }
      const popT = Math.min(t / 0.25, 1);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const easeOutBack = 1 + c3 * Math.pow(popT - 1, 3) + c1 * Math.pow(popT - 1, 2);
      const sy = Math.max(0.05, slot.targetScaleY * easeOutBack);
      const rad = slot.baseRadius * (slot.isIce ? 1.0 : 1.0 + t * 0.35);
      slot.mesh.scale.set(rad, sy, rad);
      slot.mesh.rotation.y += (slot.isIce ? 0.5 : 4.5) * vfxDt;
      slot.material.uniforms['uProgress']!.value = t;
      slot.material.uniforms['uOpacity']!.value = 1 - t * t;
    }

    // 5. Step Afterimages
    for (const slot of this.afterimages) {
      if (!slot.active) continue;
      slot.age += vfxDt;
      const t = Math.min(slot.age / Math.max(slot.duration, 1e-4), 1);
      if (t >= 1) {
        slot.active = false;
        slot.group.visible = false;
        continue;
      }
      slot.material.uniforms['uProgress']!.value = t;
      slot.material.uniforms['uOpacity']!.value = 1 - t;
    }

    // 6. Step Instanced Particles (0 GC, compact active count)
    let activeCount = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p || !p.active) continue;

      p.age += vfxDt;
      const t = Math.min(p.age / Math.max(p.duration, 1e-4), 1);
      if (t >= 1) {
        p.active = false;
        continue;
      }

      p.vel.y -= p.gravity * vfxDt;
      const damp = Math.max(0, 1 - p.drag * vfxDt);
      p.vel.multiplyScalar(damp);
      p.pos.addScaledVector(p.vel, vfxDt);
      p.roll += p.spinRate * vfxDt;

      const sMult = THREE.MathUtils.lerp(1, p.endScaleMult, t);
      this.dummyObj.position.copy(p.pos);
      if (p.billboard) {
        this.dummyObj.quaternion.copy(camera.quaternion);
        if (Math.abs(p.roll) > 1e-3) {
          this.scratchEuler.set(0, 0, p.roll);
          this.scratchQuat.setFromEuler(this.scratchEuler);
          this.dummyObj.quaternion.multiply(this.scratchQuat);
        }
      } else {
        this.dummyObj.rotation.set(0, p.yaw, p.roll);
      }
      this.dummyObj.scale.set(p.scaleX * sMult, p.scaleY * sMult, 1);
      this.dummyObj.updateMatrix();

      this.particleMesh.setMatrixAt(activeCount, this.dummyObj.matrix);
      const cOff = activeCount * 4;
      this.particleColors[cOff] = p.color.r;
      this.particleColors[cOff + 1] = p.color.g;
      this.particleColors[cOff + 2] = p.color.b;
      this.particleColors[cOff + 3] = 1;

      this.particleParams[cOff] = p.mode;
      this.particleParams[cOff + 1] = t;
      this.particleParams[cOff + 2] = p.seed;
      this.particleParams[cOff + 3] = 1 - t * t;
      activeCount++;
    }

    this.particleMesh.count = activeCount;
    if (activeCount > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      this.particleColorAttr.needsUpdate = true;
      this.particleParamAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.particleMesh.removeFromParent();
    this.particleGeom.dispose();
    this.particleMat.dispose();

    for (const r of this.rings) {
      r.mesh.removeFromParent();
      r.material.dispose();
    }
    for (const s of this.slashes) {
      s.mesh.removeFromParent();
      s.material.dispose();
    }
    for (const c of this.cracks) {
      c.mesh.removeFromParent();
      c.material.dispose();
    }
    for (const p of this.pillars) {
      p.mesh.removeFromParent();
      p.material.dispose();
    }
    for (const a of this.afterimages) {
      a.group.removeFromParent();
      a.material.dispose();
    }
    for (const a of this.auraRings.values()) {
      a.mesh.removeFromParent();
      a.mat.dispose();
    }

    this.quadGeom.dispose();
    this.slashGeom.dispose();
    this.coneGeom.dispose();
    this.iceGeom.dispose();
    this.afterimageGeom.dispose();
    this.afterimageHeadGeom.dispose();
  }

  private spawnRing(opts: {
    pos: THREE.Vector3;
    style: number;
    core: number;
    rim: number;
    baseScale: number;
    endScale: number;
    duration: number;
    billboard: boolean;
    horizontal?: boolean;
  }): void {
    const slot = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    if (!slot) return;

    slot.active = true;
    slot.age = 0;
    slot.duration = opts.duration;
    slot.baseScale = opts.baseScale;
    slot.endScale = opts.endScale;
    slot.billboard = opts.billboard;

    slot.mesh.position.copy(opts.pos);
    if (opts.horizontal) {
      slot.mesh.rotation.set(-Math.PI * 0.5, 0, Math.random() * Math.PI * 2);
    }
    slot.mesh.scale.setScalar(opts.baseScale);
    slot.mesh.visible = true;

    slot.material.uniforms['uStyle']!.value = opts.style;
    (slot.material.uniforms['uCoreColor']!.value as THREE.Color).set(opts.core);
    (slot.material.uniforms['uRimColor']!.value as THREE.Color).set(opts.rim);
  }

  private spawnParticle(opts: {
    pos: THREE.Vector3;
    velX: number;
    velY: number;
    velZ: number;
    mode: number;
    color: number;
    scaleX: number;
    scaleY: number;
    duration: number;
    gravity: number;
    drag: number;
    roll?: number;
    spinRate?: number;
  }): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    if (!p) return;

    p.active = true;
    p.age = 0;
    p.duration = opts.duration;
    p.mode = opts.mode;
    p.pos.copy(opts.pos);
    p.vel.set(opts.velX, opts.velY, opts.velZ);
    p.gravity = opts.gravity;
    p.drag = opts.drag;
    p.scaleX = opts.scaleX;
    p.scaleY = opts.scaleY;
    p.endScaleMult = opts.mode === 3 ? 1.8 : 0.35;
    p.color.setHex(opts.color);
    p.billboard = true;
    p.roll = opts.roll ?? (Math.random() - 0.5) * 1.4;
    p.spinRate = opts.spinRate ?? 0;
  }
}
