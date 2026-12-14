import * as THREE from 'three';

export interface CelMaterialOptions {
  baseColor: THREE.ColorRepresentation;
  shadowColor?: THREE.ColorRepresentation;
  highlightColor?: THREE.ColorRepresentation;
  accentColor?: THREE.ColorRepresentation;
  lightDirection?: THREE.Vector3;
  objectId?: number;
  creaseMask?: number;
  emissive?: number;
  useRigAttributes?: boolean;
  twoBand?: boolean;
  doubleSide?: boolean;
}

const CEL_MRT_VERTEX_SHADER = /* glsl */ `
#ifdef USE_RIG_ATTRIBUTES
in vec3 aBaseColor;
in float aPartId;
in float aAccentMask;
out vec3 vBaseColor;
out float vPartId;
out float vAccentMask;
#endif

out vec3 vViewNormal;
out vec3 vWorldNormal;

#include <skinning_pars_vertex>

void main() {
  vec3 objectNormal = vec3(normal);
  vec3 transformed = vec3(position);

  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>

  vViewNormal = normalize(normalMatrix * objectNormal);
  vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);

  #ifdef USE_RIG_ATTRIBUTES
  vBaseColor = aBaseColor;
  vPartId = aPartId;
  vAccentMask = aAccentMask;
  #endif

  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
}
`;

const CEL_MRT_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

uniform vec3 uBaseColor;
uniform vec3 uShadowColor;
uniform vec3 uHighlightColor;
uniform vec3 uAccentColor;
uniform vec3 uLightDir;
uniform float uObjectIdBase;
uniform float uCreaseMask;
uniform float uEmissive;
uniform float uHitFlash;

#ifdef USE_RIG_ATTRIBUTES
in vec3 vBaseColor;
in float vPartId;
in float vAccentMask;
#endif

in vec3 vViewNormal;
in vec3 vWorldNormal;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

vec2 encodeOctahedral(vec3 n) {
  n /= (abs(n.x) + abs(n.y) + abs(n.z) + 1e-6);
  vec2 oct = n.xy;
  if (n.z < 0.0) {
    oct = (1.0 - abs(oct.yx)) * vec2(oct.x >= 0.0 ? 1.0 : -1.0, oct.y >= 0.0 ? 1.0 : -1.0);
  }
  return oct * 0.5 + 0.5;
}

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = max(c, vec3(0.0));
  return mix(
    clamped * 12.92,
    1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), clamped)
  );
}

void main() {
  vec3 worldN = normalize(vWorldNormal);
  vec3 viewN = normalize(vViewNormal);
  if (!gl_FrontFacing) {
    worldN = -worldN;
    viewN = -viewN;
  }
  float ndotl = dot(worldN, normalize(uLightDir));

  #ifdef USE_RIG_ATTRIBUTES
  vec3 baseCol = mix(vBaseColor, uAccentColor, clamp(vAccentMask, 0.0, 1.0));
  vec3 shadowCol = baseCol * vec3(0.56, 0.58, 0.67);
  vec3 highlightCol = mix(baseCol, vec3(1.0), 0.24);
  float objId = (uObjectIdBase + vPartId) / 255.0;
  #else
  vec3 baseCol = uBaseColor;
  vec3 shadowCol = uShadowColor;
  vec3 highlightCol = uHighlightColor;
  float objId = uObjectIdBase / 255.0;
  #endif

  #ifdef USE_TWO_BAND_TOON
  // Crisp 2-band anime toon shading for normalized GLB hair meshes
  vec3 shaded = ndotl > 0.04 ? baseCol : shadowCol;
  #else
  // Crisp 3-band anime cel shading (zero dFdx/dFdy flat-normal dependency)
  vec3 shaded = shadowCol;
  if (ndotl > 0.56) {
    shaded = highlightCol;
  } else if (ndotl > 0.06) {
    shaded = baseCol;
  }

  // Subtle quantized anime rim pop on grazing silhouettes
  float rim = 1.0 - max(dot(viewN, vec3(0.0, 0.0, 1.0)), 0.0);
  if (rim > 0.72 && ndotl > -0.15) {
    shaded = mix(shaded, highlightCol, 0.35);
  }
  #endif

  // Hitstun flash tint
  shaded = mix(shaded, vec3(1.0, 0.96, 0.92), clamp(uHitFlash, 0.0, 1.0));

  gColor = vec4(linearToSrgb(shaded), clamp(uEmissive, 0.0, 1.0));
  gMeta = vec4(encodeOctahedral(viewN), clamp(objId, 0.0, 1.0), clamp(uCreaseMask, 0.0, 1.0));
}
`;

/**
 * Single-pass WebGL2 MRT cel-shading material supporting both static meshes and SkinnedMesh rigs:
 * - location 0 (gColor): 2-band or 3-band hard cel color + emissive mask
 * - location 1 (gMeta):  2-channel octahedral view normal + 8-bit objectId + 8-bit crease mask
 */
export function createCelMrtMaterial(options: CelMaterialOptions): THREE.ShaderMaterial {
  const base = new THREE.Color(options.baseColor);
  const shadow = options.shadowColor
    ? new THREE.Color(options.shadowColor)
    : base.clone().multiplyScalar(0.62);
  const highlight = options.highlightColor
    ? new THREE.Color(options.highlightColor)
    : base.clone().lerp(new THREE.Color(0xffffff), 0.24);
  const accent = new THREE.Color(options.accentColor ?? 0xf0704a);
  const lightDir = (options.lightDirection ?? new THREE.Vector3(0.52, 0.84, 0.48))
    .clone()
    .normalize();

  const defines: Record<string, string> = {};
  if (options.useRigAttributes) {
    defines['USE_RIG_ATTRIBUTES'] = '';
  }
  if (options.twoBand) {
    defines['USE_TWO_BAND_TOON'] = '';
  }

  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: CEL_MRT_VERTEX_SHADER,
    fragmentShader: CEL_MRT_FRAGMENT_SHADER,
    defines,
    side: options.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uBaseColor: { value: base },
      uShadowColor: { value: shadow },
      uHighlightColor: { value: highlight },
      uAccentColor: { value: accent },
      uLightDir: { value: lightDir },
      uObjectIdBase: { value: options.objectId ?? 1 },
      uCreaseMask: { value: options.creaseMask ?? 0 },
      uEmissive: { value: options.emissive ?? 0 },
      uHitFlash: { value: 0 },
    },
  });
}

const ARENA_CEL_VERTEX_SHADER = /* glsl */ `
out vec3 vWorldNormal;
out vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const ARENA_CEL_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec3 uBaseColor;
uniform vec3 uShadowColor;
uniform vec3 uHighlightColor;
uniform vec3 uFogColor;
uniform vec3 uLightDir;
uniform float uBandStripeHeight;

in vec3 vWorldNormal;
in vec3 vWorldPos;
out vec4 fragColor;

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = max(c, vec3(0.0));
  return mix(
    clamped * 12.92,
    1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), clamped)
  );
}

void main() {
  vec3 n = normalize(vWorldNormal);
  float ndotl = dot(n, normalize(uLightDir));

  vec3 shaded = uShadowColor;
  if (ndotl > 0.55) {
    shaded = uHighlightColor;
  } else if (ndotl > 0.05) {
    shaded = uBaseColor;
  }

  // Clean stylized architectural trim band on pillars for spatial depth cues
  if (uBandStripeHeight > 0.0) {
    float band = step(abs(vWorldPos.y - uBandStripeHeight), 0.14);
    shaded = mix(shaded, uShadowColor * 0.62, band);
  }

  float dist = length(vWorldPos.xz);
  float fogT = smoothstep(26.0, 56.0, dist);
  vec3 finalLin = mix(shaded, uFogColor, fogT);
  fragColor = vec4(linearToSrgb(finalLin), 1.0);
}
`;

export interface ArenaCelMaterialOptions {
  baseColor: THREE.ColorRepresentation;
  shadowColor?: THREE.ColorRepresentation;
  highlightColor?: THREE.ColorRepresentation;
  fogColor?: THREE.ColorRepresentation;
  lightDirection?: THREE.Vector3;
  bandStripeHeight?: number;
}

/**
 * Clean 720p single-output cel-shaded material for arena structures & pillars.
 */
export function createArenaCelMaterial(options: ArenaCelMaterialOptions): THREE.ShaderMaterial {
  const base = new THREE.Color(options.baseColor);
  const shadow = options.shadowColor
    ? new THREE.Color(options.shadowColor)
    : base.clone().multiplyScalar(0.64);
  const highlight = options.highlightColor
    ? new THREE.Color(options.highlightColor)
    : base.clone().lerp(new THREE.Color(0xffffff), 0.18);
  const fogColor = new THREE.Color(options.fogColor ?? 0x9eb4cc);
  const lightDir = (options.lightDirection ?? new THREE.Vector3(0.52, 0.84, 0.48))
    .clone()
    .normalize();

  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: ARENA_CEL_VERTEX_SHADER,
    fragmentShader: ARENA_CEL_FRAGMENT_SHADER,
    uniforms: {
      uBaseColor: { value: base },
      uShadowColor: { value: shadow },
      uHighlightColor: { value: highlight },
      uFogColor: { value: fogColor },
      uLightDir: { value: lightDir },
      uBandStripeHeight: { value: options.bandStripeHeight ?? 0 },
    },
  });
}

const ARENA_FLOOR_VERTEX_SHADER = /* glsl */ `
out vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const ARENA_FLOOR_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec3 uTileA;
uniform vec3 uTileB;
uniform vec3 uGridLineColor;
uniform vec3 uRingAccentColor;
uniform vec3 uFogColor;
uniform float uBoundsRadius;

in vec3 vWorldPos;
out vec4 fragColor;

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = max(c, vec3(0.0));
  return mix(
    clamped * 12.92,
    1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), clamped)
  );
}

float gridFactor(vec2 coord, float thickness) {
  vec2 g = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(1e-4));
  float line = min(g.x, g.y);
  return 1.0 - clamp(line - thickness, 0.0, 1.0);
}

void main() {
  vec2 p = vWorldPos.xz;
  float r = length(p);

  // Subtle checkerboard cel tiles (4m pitch)
  vec2 tileIdx = floor(p / 4.0);
  float checker = mod(tileIdx.x + tileIdx.y, 2.0);
  vec3 col = mix(uTileA, uTileB, checker);

  // Crisp fwidth-antialiased minor (2m) and major (8m) grid lines
  float minorGrid = gridFactor(p / 2.0, 0.45) * 0.28;
  float majorGrid = gridFactor(p / 8.0, 0.85) * 0.55;
  col = mix(col, uGridLineColor, max(minorGrid, majorGrid));

  // Center combat circle & arena outer ring markers
  float centerRing = 1.0 - clamp((abs(r - 4.5) - 0.05) / max(fwidth(r), 1e-4), 0.0, 1.0);
  float outerRing = 1.0 - clamp((abs(r - uBoundsRadius) - 0.12) / max(fwidth(r), 1e-4), 0.0, 1.0);
  col = mix(col, uGridLineColor * 0.85, centerRing * 0.45);
  col = mix(col, uRingAccentColor, outerRing * 0.85);

  // Subtle darkened exterior beyond combat bounds
  float outsideMask = smoothstep(uBoundsRadius, uBoundsRadius + 1.5, r);
  col = mix(col, col * 0.76, outsideMask);

  // Smooth distance fade into stylized sky horizon
  float fogT = smoothstep(24.0, 52.0, r);
  col = mix(col, uFogColor, fogT);

  fragColor = vec4(linearToSrgb(col), 1.0);
}
`;

export interface ArenaFloorMaterialOptions {
  boundsRadius: number;
  tileA?: THREE.ColorRepresentation;
  tileB?: THREE.ColorRepresentation;
  gridLineColor?: THREE.ColorRepresentation;
  ringAccentColor?: THREE.ColorRepresentation;
  fogColor?: THREE.ColorRepresentation;
  gridOpacity?: number;
}

export function createArenaFloorMaterial(
  options: number | ArenaFloorMaterialOptions,
): THREE.ShaderMaterial {
  const cfg: ArenaFloorMaterialOptions =
    typeof options === 'number' ? { boundsRadius: options } : options;

  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: ARENA_FLOOR_VERTEX_SHADER,
    fragmentShader: ARENA_FLOOR_FRAGMENT_SHADER,
    uniforms: {
      uTileA: { value: new THREE.Color(cfg.tileA ?? 0x566173) },
      uTileB: { value: new THREE.Color(cfg.tileB ?? 0x4f5a6b) },
      uGridLineColor: { value: new THREE.Color(cfg.gridLineColor ?? 0x2f3745) },
      uRingAccentColor: { value: new THREE.Color(cfg.ringAccentColor ?? 0xf0704a) },
      uFogColor: { value: new THREE.Color(cfg.fogColor ?? 0x8fa7c2) },
      uBoundsRadius: { value: cfg.boundsRadius },
    },
  });
}

const SKY_DOME_VERTEX_SHADER = /* glsl */ `
out vec3 vDir;

void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_DOME_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec3 uZenithColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;

in vec3 vDir;
out vec4 fragColor;

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = max(c, vec3(0.0));
  return mix(
    clamped * 12.92,
    1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), clamped)
  );
}

void main() {
  float h = clamp(vDir.y, 0.0, 1.0);
  // Stylized cel-banded anime sky gradient
  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
  col = mix(col, uZenithColor, smoothstep(0.28, 0.78, h));
  fragColor = vec4(linearToSrgb(col), 1.0);
}
`;

export interface SkyDomeMaterialOptions {
  zenithColor?: THREE.ColorRepresentation;
  midColor?: THREE.ColorRepresentation;
  horizonColor?: THREE.ColorRepresentation;
}

export function createSkyDomeMaterial(
  options: SkyDomeMaterialOptions = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SKY_DOME_VERTEX_SHADER,
    fragmentShader: SKY_DOME_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      uZenithColor: { value: new THREE.Color(options.zenithColor ?? 0x3a5478) },
      uMidColor: { value: new THREE.Color(options.midColor ?? 0x6c88ab) },
      uHorizonColor: { value: new THREE.Color(options.horizonColor ?? 0x98afc9) },
    },
  });
}

const INSTANCED_GRASS_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
out float vHeightFactor;
out float vDist;

void main() {
  vec3 pos = position;
  vHeightFactor = clamp(pos.y / 0.45, 0.0, 1.0);

  vec4 instWorld = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float phase = instWorld.x * 0.45 + instWorld.z * 0.38;
  float sway = sin(uTime * 2.4 + phase) * 0.08 * vHeightFactor * vHeightFactor;
  pos.x += sway;
  pos.z += sway * 0.5;

  vec4 worldPos = modelMatrix * instanceMatrix * vec4(pos, 1.0);
  vDist = length(worldPos.xz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const INSTANCED_GRASS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec3 uBaseColor;
uniform vec3 uTipColor;
uniform vec3 uFogColor;

in float vHeightFactor;
in float vDist;
out vec4 fragColor;

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = max(c, vec3(0.0));
  return mix(
    clamped * 12.92,
    1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), clamped)
  );
}

void main() {
  vec3 col = mix(uBaseColor, uTipColor, step(0.45, vHeightFactor));
  float fogT = smoothstep(26.0, 56.0, vDist);
  col = mix(col, uFogColor, fogT);
  fragColor = vec4(linearToSrgb(col), 1.0);
}
`;

/**
 * Lightweight InstancedMesh vertex-shader sine sway grass material for Open Plains (Rule 01).
 */
export function createInstancedGrassMaterial(
  baseColor: THREE.ColorRepresentation = 0x568c4c,
  tipColor: THREE.ColorRepresentation = 0x7cb85e,
  fogColor: THREE.ColorRepresentation = 0xb8d7ef,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: INSTANCED_GRASS_VERTEX_SHADER,
    fragmentShader: INSTANCED_GRASS_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseColor) },
      uTipColor: { value: new THREE.Color(tipColor) },
      uFogColor: { value: new THREE.Color(fogColor) },
    },
  });
}

const OCCLUDER_DEPTH_VERTEX_SHADER = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const OCCLUDER_DEPTH_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

void main() {
  gColor = vec4(0.0);
  gMeta = vec4(0.0);
}
`;

/**
 * Depth-only GLSL3 MRT-compatible material for the Low-Res Occluder Depth Pre-Pass (Architecture B):
 * Writes arena pillar/floor depth into mrtTarget without modifying gColor or gMeta,
 * while matching MRT draw-buffer outputs for strict Android Adreno/Mali WebGL2 drivers.
 */
export function createOccluderDepthMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: OCCLUDER_DEPTH_VERTEX_SHADER,
    fragmentShader: OCCLUDER_DEPTH_FRAGMENT_SHADER,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
  });
}

const MONOCHROME_OVERRIDE_VERTEX_SHADER = /* glsl */ `
out vec3 vViewNormal;
#include <skinning_pars_vertex>

void main() {
  vec3 objectNormal = vec3(normal);
  vec3 transformed = vec3(position);
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vViewNormal = normalize(normalMatrix * objectNormal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
}
`;

const MONOCHROME_OVERRIDE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

in vec3 vViewNormal;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gMeta;

void main() {
  vec3 viewN = normalize(vViewNormal);
  float rim = 1.0 - max(dot(viewN, vec3(0.0, 0.0, 1.0)), 0.0);
  // Pitch-black silhouette with razor-thin stark white manga rim edge
  float edgeFlash = step(0.86, rim);
  gColor = vec4(vec3(mix(0.015, 0.98, edgeFlash)), 0.0);
  gMeta = vec4(0.5, 0.5, 0.88, 0.0);
}
`;

/**
 * Zero-FBO Impact Frame 1-2 stark pitch-black silhouette MRT override material (Rule 01).
 * VFX meshes with allowOverride = false preserve blazing crimson/elemental energy over the B&W frame.
 */
export function createMonochromeMrtOverrideMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: MONOCHROME_OVERRIDE_VERTEX_SHADER,
    fragmentShader: MONOCHROME_OVERRIDE_FRAGMENT_SHADER,
    uniforms: {
      uLightDir: { value: new THREE.Vector3(0.52, 0.84, 0.48).normalize() },
    },
  });
}
