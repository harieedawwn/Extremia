import * as THREE from 'three';

export interface CelMaterialOptions {
  baseColor: THREE.ColorRepresentation;
  shadowColor?: THREE.ColorRepresentation;
  highlightColor?: THREE.ColorRepresentation;
  lightDirection?: THREE.Vector3;
  objectId?: number;
  creaseMask?: number;
  emissive?: number;
}

const CEL_MRT_VERTEX_SHADER = /* glsl */ `
out vec3 vViewNormal;
out vec3 vWorldNormal;

void main() {
  vViewNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CEL_MRT_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform vec3 uBaseColor;
uniform vec3 uShadowColor;
uniform vec3 uHighlightColor;
uniform vec3 uLightDir;
uniform float uObjectId;
uniform float uCreaseMask;
uniform float uEmissive;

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
  float ndotl = dot(worldN, normalize(uLightDir));

  // Crisp 3-band anime cel shading with zero dFdx/dFdy flat-normal dependency
  vec3 shaded = uShadowColor;
  if (ndotl > 0.58) {
    shaded = uHighlightColor;
  } else if (ndotl > 0.08) {
    shaded = uBaseColor;
  }

  gColor = vec4(linearToSrgb(shaded), clamp(uEmissive, 0.0, 1.0));
  gMeta = vec4(encodeOctahedral(viewN), clamp(uObjectId, 0.0, 1.0), clamp(uCreaseMask, 0.0, 1.0));
}
`;

/**
 * Single-pass WebGL2 MRT cel-shading material outputting:
 * - location 0 (gColor): 3-band hard cel color + emissive mask
 * - location 1 (gMeta):  2-channel octahedral view normal + 8-bit objectId + 8-bit crease mask
 */
export function createCelMrtMaterial(options: CelMaterialOptions): THREE.ShaderMaterial {
  const base = new THREE.Color(options.baseColor);
  const shadow = options.shadowColor
    ? new THREE.Color(options.shadowColor)
    : base.clone().multiplyScalar(0.58);
  const highlight = options.highlightColor
    ? new THREE.Color(options.highlightColor)
    : base.clone().lerp(new THREE.Color(0xffffff), 0.24);
  const lightDir = (options.lightDirection ?? new THREE.Vector3(0.55, 0.82, 0.45)).clone().normalize();

  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: CEL_MRT_VERTEX_SHADER,
    fragmentShader: CEL_MRT_FRAGMENT_SHADER,
    uniforms: {
      uBaseColor: { value: base },
      uShadowColor: { value: shadow },
      uHighlightColor: { value: highlight },
      uLightDir: { value: lightDir },
      uObjectId: { value: (options.objectId ?? 1) / 255 },
      uCreaseMask: { value: options.creaseMask ?? 0 },
      uEmissive: { value: options.emissive ?? 0 },
    },
  });
}
