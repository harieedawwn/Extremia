import * as THREE from 'three';
import type { ImpactFramePhase } from '../vfx/combat-juice-controller.ts';
import {
  createMonochromeMrtOverrideMaterial,
  createOccluderDepthMaterial,
} from './cel-material.ts';

export interface HybridCelRendererConfig {
  canvas: HTMLCanvasElement;
  lowResHeight?: number;
  arenaMaxHeight?: number;
  outlineColor?: THREE.ColorRepresentation;
  backgroundColor?: THREE.ColorRepresentation;
}

export interface AdaptiveDprStatus {
  currentDpr: number;
  targetLowResWidth: number;
  targetLowResHeight: number;
  arenaWidth: number;
  arenaHeight: number;
  isMobileTier: boolean;
}

export type RenderResolutionMode = 'auto' | '360p' | '270p';

export interface HybridRenderFrameParams {
  arenaScene: THREE.Scene;
  occluderScene: THREE.Scene;
  fighterScene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  impactFramePhase?: ImpactFramePhase;
  speedLineIntensity?: number;
  vfxNoiseTexture?: THREE.Texture | null;
  elapsedTimeSec?: number;
}

const FULLSCREEN_VERTEX_SHADER = /* glsl */ `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const RESOLVE_OUTLINE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D uColorTex;
uniform sampler2D uMetaTex;
uniform sampler2D uDepthTex;
uniform vec2 uLowResSize;
uniform vec3 uOutlineColor;
uniform float uCameraNear;
uniform float uCameraFar;

in vec2 vUv;
out vec4 fragColor;

vec3 decodeOctahedral(vec2 enc) {
  vec2 f = enc * 2.0 - 1.0;
  vec3 n = vec3(f.xy, 1.0 - abs(f.x) - abs(f.y));
  float t = clamp(-n.z, 0.0, 1.0);
  n.x += n.x >= 0.0 ? -t : t;
  n.y += n.y >= 0.0 ? -t : t;
  return normalize(n);
}

float linearizeDepth(float depthSample) {
  float zNdc = depthSample * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) /
         max(uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear), 1e-4);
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
  ivec2 maxCoord = ivec2(uLowResSize) - ivec2(1);
  ivec2 texel = clamp(ivec2(floor(vUv * uLowResSize)), ivec2(0), maxCoord);

  vec4 cCenter = texelFetch(uColorTex, texel, 0);
  vec4 mCenter = texelFetch(uMetaTex, texel, 0);
  float dCenterRaw = texelFetch(uDepthTex, texel, 0).r;

  ivec2 tL = clamp(texel + ivec2(-1, 0), ivec2(0), maxCoord);
  ivec2 tR = clamp(texel + ivec2(1, 0), ivec2(0), maxCoord);
  ivec2 tD = clamp(texel + ivec2(0, -1), ivec2(0), maxCoord);
  ivec2 tU = clamp(texel + ivec2(0, 1), ivec2(0), maxCoord);

  vec4 mL = texelFetch(uMetaTex, tL, 0);
  vec4 mR = texelFetch(uMetaTex, tR, 0);
  vec4 mD = texelFetch(uMetaTex, tD, 0);
  vec4 mU = texelFetch(uMetaTex, tU, 0);

  float dL = texelFetch(uDepthTex, tL, 0).r;
  float dR = texelFetch(uDepthTex, tR, 0).r;
  float dD = texelFetch(uDepthTex, tD, 0).r;
  float dU = texelFetch(uDepthTex, tU, 0).r;

  float idC = mCenter.b;
  bool isTransparentVfx = idC >= 0.94;
  bool hasOpaqueMesh = idC > 0.001 && !isTransparentVfx;
  bool isEmissiveVfx = cCenter.a > 0.5;
  vec3 outlineSrgb = linearToSrgb(uOutlineColor);

  if (isTransparentVfx) {
    // Transparent / additive / premultiplied combat VFX: preserve exact premultiplied alpha
    fragColor = vec4(cCenter.rgb, clamp(cCenter.a, 0.0, 1.0));
    return;
  }

  if (hasOpaqueMesh) {
    if (isEmissiveVfx) {
      // Pure glowing combat VFX skips ink outline overwrite
      fragColor = vec4(cCenter.rgb, 1.0);
      return;
    }

    vec3 nC = decodeOctahedral(mCenter.rg);
    float dC = linearizeDepth(dCenterRaw);
    float grazingBoost = mix(2.2, 1.0, clamp(abs(nC.z), 0.0, 1.0));
    float depthThreshold = (0.16 + dC * 0.04) * grazingBoost;

    float outline = mCenter.a > 0.5 ? 1.0 : 0.0;

    // Check 4 neighbors: only trigger interior/part-id outlines against other opaque fighter/debris pixels
    vec4 neighbors[4] = vec4[4](mL, mR, mD, mU);
    float nDepths[4] = float[4](dL, dR, dD, dU);
    for (int i = 0; i < 4; i++) {
      float nId = neighbors[i].b;
      if (nId > 0.001 && nId < 0.94) {
        float nLinD = linearizeDepth(nDepths[i]);
        // Draw separating ink line on the closer pixel when objectId differs
        if (abs(idC - nId) > 0.002 && dC <= nLinD + 0.04) {
          outline = 1.0;
        }
        float nDot = dot(nC, decodeOctahedral(neighbors[i].rg));
        if (nDot < 0.36) {
          outline = 1.0;
        }
        if (abs(dC - nLinD) > depthThreshold && dC < nLinD) {
          outline = 1.0;
        }
      }
    }

    vec3 finalRgb = mix(cCenter.rgb, outlineSrgb, outline);
    fragColor = vec4(finalRgb, 1.0);
    return;
  }

  // Empty/background pixel: draw 1px outer silhouette ink border ONLY if a neighbor is an opaque fighter/debris
  // AND this pixel is NOT an occluding pillar/floor sitting in front of that mesh!
  bool drawOuterInk = false;
  float eps = 0.00025;
  if (mL.b > 0.001 && mL.b < 0.94 && dCenterRaw >= dL - eps) drawOuterInk = true;
  if (mR.b > 0.001 && mR.b < 0.94 && dCenterRaw >= dR - eps) drawOuterInk = true;
  if (mD.b > 0.001 && mD.b < 0.94 && dCenterRaw >= dD - eps) drawOuterInk = true;
  if (mU.b > 0.001 && mU.b < 0.94 && dCenterRaw >= dU - eps) drawOuterInk = true;

  if (drawOuterInk) {
    fragColor = vec4(outlineSrgb, 1.0);
    return;
  }

  // Transparent VFX pixel with low alpha below vfxId threshold (still preserve additive glow)
  if (max(cCenter.r, max(cCenter.g, cCenter.b)) > 0.004 || cCenter.a > 0.004) {
    fragColor = vec4(cCenter.rgb, clamp(cCenter.a, 0.0, 1.0));
    return;
  }

  // Fully transparent: clean 720p arena shows through with zero background shimmer
  fragColor = vec4(0.0, 0.0, 0.0, 0.0);
}
`;

const COMPOSITE_SHARP_BILINEAR_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D uArenaTex;
uniform sampler2D uResolvedLowResTex;
uniform sampler2D uVfxNoiseTex;
uniform vec2 uLowResSize;
uniform float uSpeedLineIntensity;
uniform float uTime;
uniform int uImpactPhase;
uniform int uHasVfxNoise;
uniform int uUseDirectFallback;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec4 arena = texture(uArenaTex, vUv);

  vec3 arenaRgb = arena.rgb;
  if (uImpactPhase == 2) {
    // True B&W High-Contrast Manga Impact Frame: stark white background + radial black spikes
    vec2 centered = vUv * 2.0 - 1.0;
    float radius = length(centered);
    vec2 dir = centered / max(radius, 1e-4);
    float spikeMask = 0.0;
    if (uHasVfxNoise == 1) {
      // Seam-free circular UV lookup (zero atan discontinuity) for sharp radial manga spikes
      vec2 radialUvA = dir * 0.42 + vec2(0.5) + vec2(uTime * 0.25, -uTime * 0.19);
      vec2 radialUvB = dir * 0.24 + vec2(0.5) + vec2(-uTime * 0.17, uTime * 0.31);
      float streakA = texture(uVfxNoiseTex, radialUvA).a;
      float streakB = texture(uVfxNoiseTex, radialUvB).g;
      float spikeReach = smoothstep(0.28, 1.02, radius + (streakA - 0.48) * 0.65);
      spikeMask = step(0.52, streakA * 0.72 + (1.0 - streakB) * 0.28) * step(0.45, spikeReach);
    }
    if (uUseDirectFallback == 0) {
      arenaRgb = mix(vec3(0.98, 0.98, 0.99), vec3(0.02, 0.02, 0.03), spikeMask);
    } else {
      // Preserve crimson/emissive VFX rendered directly into arenaTex while pushing arena to stark B&W
      float maxC = max(arenaRgb.r, max(arenaRgb.g, arenaRgb.b));
      float minC = min(arenaRgb.r, min(arenaRgb.g, arenaRgb.b));
      float sat = maxC - minC;
      if (sat < 0.22) {
        float lum = dot(arenaRgb, vec3(0.299, 0.587, 0.114));
        vec3 bw = lum < 0.12 ? vec3(0.02) : mix(vec3(0.98), vec3(0.02), spikeMask);
        arenaRgb = bw;
      }
    }
  }

  vec3 color = arenaRgb;
  if (uUseDirectFallback == 0) {
    // Exact 1-tap fwidth() Sharp-Bilinear upscale (zero half-texel shift)
    vec2 q = vUv * uLowResSize - 0.5;
    vec2 qi = floor(q);
    vec2 qf = q - qi;
    vec2 fw = max(fwidth(q), vec2(1e-4));
    vec2 smoothF = clamp((qf - 0.5) / fw + 0.5, 0.0, 1.0);
    vec2 sharpUv = (qi + 0.5 + smoothF) / uLowResSize;

    vec4 fg = texture(uResolvedLowResTex, sharpUv);
    // Premultiplied alpha composite: crisp low-res fighters/VFX over 720p cel arena (or B&W impact bg)
    color = fg.rgb + arenaRgb * (1.0 - fg.a);
  }

  // Seam-free circular-lookup anime speed-lines on dash / heavy impact
  if (uSpeedLineIntensity > 0.01 && uHasVfxNoise == 1 && uImpactPhase == 0) {
    vec2 centered = vUv * 2.0 - 1.0;
    float radius = length(centered);
    vec2 dir = centered / max(radius, 1e-4);
    // Seam-free circular UV lookup (no atan discontinuity)
    vec2 circularUv = dir * 0.35 + vec2(0.5) + vec2(uTime * 1.4, -uTime * 0.9);
    float streak = texture(uVfxNoiseTex, circularUv).a;
    float radialMask = smoothstep(0.48, 1.08, radius);
    float line = step(0.62, streak) * radialMask * uSpeedLineIntensity * 0.55;
    color = mix(color, vec3(1.0), line);
  }

  // Zero-FBO Impact Frame 0: crisp full-screen color inversion
  if (uImpactPhase == 1) {
    color = vec3(1.0) - color;
  }

  fragColor = vec4(color, 1.0);
}
`;

const STEP_DOWN_MS = 15.5;
const STEP_DOWN_HOLD_SEC = 1.5;
const STEP_UP_MS = 11.0;
const STEP_UP_HOLD_SEC = 4.0;

/**
 * Full Hybrid Resolution Architecture B Renderer (Rule 01):
 * - Pass 1: Clean 720p cel-shaded 3D arena rendered into arenaTarget (depthBuffer: true).
 * - Pass 2: Low-res (270p-360p) Occluder Depth Pre-Pass (colorWrite: false) into mrtTarget.
 * - Pass 3: Low-res Single-Pass WebGL2 MRT (gColor + gMeta + DepthTexture, 96 bpp tile-safe) for fighters & VFX.
 * - Pass 4a: 5-tap texelFetch 1px ink outline resolve into resolvedLowResTarget (LinearFilter).
 * - Pass 4b: 1-tap fwidth() Sharp-Bilinear composite onto depth:false, stencil:false default backbuffer
 *            with Zero-FBO Impact Frame and circular-lookup speed-line support.
 */
export class HybridCelRenderer {
  public readonly renderer: THREE.WebGLRenderer;

  private readonly arenaTarget: THREE.WebGLRenderTarget;
  private readonly mrtTarget: THREE.WebGLRenderTarget;
  private readonly resolvedLowResTarget: THREE.WebGLRenderTarget;

  private readonly occluderDepthMaterial: THREE.ShaderMaterial;
  private readonly monochromeOverrideMaterial: THREE.ShaderMaterial;

  private readonly fullscreenCamera: THREE.OrthographicCamera;
  private readonly fullscreenTriGeom: THREE.BufferGeometry;

  private readonly resolveScene: THREE.Scene;
  private readonly resolveMaterial: THREE.ShaderMaterial;

  private readonly compositeScene: THREE.Scene;
  private readonly compositeMaterial: THREE.ShaderMaterial;

  private lowResHeight: number;
  private resolutionMode: RenderResolutionMode = 'auto';
  private useDirectFighterFallback = false;
  private readonly arenaMaxHeight: number;
  private readonly backgroundColor: THREE.Color;
  private readonly isMobileTier: boolean;
  private readonly maxDpr: number;
  private readonly minDpr: number;

  private currentDpr: number;
  private highFrameAccumSec = 0;
  private lowFrameAccumSec = 0;
  private cssWidth = 1;
  private cssHeight = 1;

  constructor(config: HybridCelRendererConfig) {
    this.isMobileTier =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.lowResHeight = config.lowResHeight ?? (this.isMobileTier ? 270 : 360);
    this.arenaMaxHeight = config.arenaMaxHeight ?? 720;
    this.backgroundColor = new THREE.Color(config.backgroundColor ?? 0x6c88ab);

    this.maxDpr = this.isMobileTier ? 1.5 : 2.0;
    this.minDpr = 0.75;
    this.currentDpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);

    // Rule 01: depth: false, stencil: false on default backbuffer
    this.renderer = new THREE.WebGLRenderer({
      canvas: config.canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;

    if (!this.renderer.capabilities.isWebGL2) {
      this.useDirectFighterFallback = true;
    }

    this.arenaTarget = new THREE.WebGLRenderTarget(1280, this.arenaMaxHeight, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
    });

    const depthTexture = new THREE.DepthTexture(640, this.lowResHeight, THREE.UnsignedIntType);
    depthTexture.format = THREE.DepthFormat;
    depthTexture.minFilter = THREE.NearestFilter;
    depthTexture.magFilter = THREE.NearestFilter;

    this.mrtTarget = new THREE.WebGLRenderTarget(640, this.lowResHeight, {
      count: 2,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture,
    });

    const colorAttachment = this.mrtTarget.textures[0];
    const metaAttachment = this.mrtTarget.textures[1];
    if (!colorAttachment || !metaAttachment) {
      throw new Error('Failed to allocate WebGL2 MRT attachments (count: 2).');
    }

    this.resolvedLowResTarget = new THREE.WebGLRenderTarget(640, this.lowResHeight, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.occluderDepthMaterial = createOccluderDepthMaterial();
    this.monochromeOverrideMaterial = createMonochromeMrtOverrideMaterial();

    this.fullscreenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.fullscreenTriGeom = new THREE.BufferGeometry();
    this.fullscreenTriGeom.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.fullscreenTriGeom.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2),
    );

    this.resolveMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERTEX_SHADER,
      fragmentShader: RESOLVE_OUTLINE_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uColorTex: { value: colorAttachment },
        uMetaTex: { value: metaAttachment },
        uDepthTex: { value: this.mrtTarget.depthTexture },
        uLowResSize: { value: new THREE.Vector2(640, this.lowResHeight) },
        uOutlineColor: { value: new THREE.Color(config.outlineColor ?? 0x0b0d14) },
        uCameraNear: { value: 0.1 },
        uCameraFar: { value: 120 },
      },
    });

    const resolveMesh = new THREE.Mesh(this.fullscreenTriGeom, this.resolveMaterial);
    resolveMesh.frustumCulled = false;
    this.resolveScene = new THREE.Scene();
    this.resolveScene.add(resolveMesh);

    this.compositeMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERTEX_SHADER,
      fragmentShader: COMPOSITE_SHARP_BILINEAR_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uArenaTex: { value: this.arenaTarget.texture },
        uResolvedLowResTex: { value: this.resolvedLowResTarget.texture },
        uVfxNoiseTex: { value: null },
        uLowResSize: { value: new THREE.Vector2(640, this.lowResHeight) },
        uSpeedLineIntensity: { value: 0 },
        uTime: { value: 0 },
        uImpactPhase: { value: 0 },
        uHasVfxNoise: { value: 0 },
        uUseDirectFallback: { value: 0 },
      },
    });

    const compositeMesh = new THREE.Mesh(this.fullscreenTriGeom, this.compositeMaterial);
    compositeMesh.frustumCulled = false;
    this.compositeScene = new THREE.Scene();
    this.compositeScene.add(compositeMesh);
  }

  public resize(width: number, height: number): void {
    this.cssWidth = Math.max(1, Math.floor(width));
    this.cssHeight = Math.max(1, Math.floor(height));

    const effectiveDpr = this.computeEffectiveDpr();
    this.renderer.setPixelRatio(effectiveDpr);
    this.renderer.setSize(this.cssWidth, this.cssHeight, false);

    const aspect = this.cssWidth / this.cssHeight;

    // 720p clean arena target (capped at arenaMaxHeight)
    const arenaH = Math.min(Math.max(1, Math.round(this.cssHeight * effectiveDpr)), this.arenaMaxHeight);
    const arenaW = Math.max(1, Math.round(arenaH * aspect));
    this.arenaTarget.setSize(arenaW, arenaH);

    // 270p-360p low-res crisp fighter/VFX MRT & outline resolve target
    const lowH = this.lowResHeight;
    const lowW = Math.max(1, Math.round(lowH * aspect));
    this.mrtTarget.setSize(lowW, lowH);
    this.resolvedLowResTarget.setSize(lowW, lowH);

    const resolveSizeUniform = this.resolveMaterial.uniforms['uLowResSize'];
    if (resolveSizeUniform) {
      (resolveSizeUniform.value as THREE.Vector2).set(lowW, lowH);
    }
    const compositeSizeUniform = this.compositeMaterial.uniforms['uLowResSize'];
    if (compositeSizeUniform) {
      (compositeSizeUniform.value as THREE.Vector2).set(lowW, lowH);
    }
  }

  public setBackgroundColor(color: THREE.ColorRepresentation): void {
    this.backgroundColor.set(color);
  }

  public setResolutionMode(mode: RenderResolutionMode): void {
    this.resolutionMode = mode;
    if (mode === '270p') {
      this.lowResHeight = 270;
    } else if (mode === '360p') {
      this.lowResHeight = 360;
    } else {
      this.lowResHeight = this.isMobileTier ? 270 : 360;
    }
    this.resize(this.cssWidth, this.cssHeight);
  }

  public getResolutionMode(): RenderResolutionMode {
    return this.resolutionMode;
  }

  public setForceDirectFallback(force: boolean): void {
    this.useDirectFighterFallback = force;
  }

  public isUsingDirectFallback(): boolean {
    return this.useDirectFighterFallback;
  }

  /**
   * Executes 2 genuine renderer.render() passes behind the loading overlay so all
   * Architecture B MRT, occluder, monochrome override, and VFX shaders compile before frame 1.
   * Also verifies MRT FBO completeness + resolved pixel output on Android WebGL2 GPUs,
   * automatically falling back to direct fighter rendering into arenaTarget if MRT fails.
   */
  public preWarm(params: HybridRenderFrameParams): void {
    this.render({
      ...params,
      impactFramePhase: 'MONOCHROME_FRAME_1_2',
      speedLineIntensity: 0.5,
    });
    this.render({
      ...params,
      impactFramePhase: 'NONE',
      speedLineIntensity: 0,
    });

    if (!this.useDirectFighterFallback) {
      const mrtHealthy = this.verifyMrtHealth();
      if (!mrtHealthy) {
        console.warn('[Extremia] MRT pipeline failed WebGL2 health check; enabling direct fighter fallback.');
        this.useDirectFighterFallback = true;
        this.render({
          ...params,
          impactFramePhase: 'NONE',
          speedLineIntensity: 0,
        });
      }
    }
  }

  private verifyMrtHealth(): boolean {
    const gl = this.renderer.getContext();
    if (!this.renderer.capabilities.isWebGL2) {
      return false;
    }

    // 1. Check MRT FBO completeness
    this.renderer.setRenderTarget(this.mrtTarget);
    const mrtStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (mrtStatus !== gl.FRAMEBUFFER_COMPLETE) {
      this.renderer.setRenderTarget(null);
      return false;
    }

    // 2. Check Resolve FBO completeness and verify fighters/VFX produced non-zero alpha pixels
    this.renderer.setRenderTarget(this.resolvedLowResTarget);
    const resolveStatus = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (resolveStatus !== gl.FRAMEBUFFER_COMPLETE) {
      this.renderer.setRenderTarget(null);
      return false;
    }

    const w = this.resolvedLowResTarget.width;
    const h = this.resolvedLowResTarget.height;
    const sampleW = Math.min(32, w);
    const sampleH = Math.min(32, h);
    const startX = Math.max(0, Math.floor((w - sampleW) * 0.5));
    const startY = Math.max(0, Math.floor((h - sampleH) * 0.5));
    const pixels = new Uint8Array(sampleW * sampleH * 4);
    try {
      gl.readPixels(startX, startY, sampleW, sampleH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } catch {
      this.renderer.setRenderTarget(null);
      return false;
    }
    this.renderer.setRenderTarget(null);

    let nonZeroAlphaCount = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if ((pixels[i] ?? 0) > 10) {
        nonZeroAlphaCount++;
      }
    }
    return nonZeroAlphaCount > 0;
  }

  public render(params: HybridRenderFrameParams): void {
    const {
      arenaScene,
      occluderScene,
      fighterScene,
      camera,
      impactFramePhase = 'NONE',
      speedLineIntensity = 0,
      vfxNoiseTexture = null,
      elapsedTimeSec = 0,
    } = params;

    const nearUniform = this.resolveMaterial.uniforms['uCameraNear'];
    const farUniform = this.resolveMaterial.uniforms['uCameraFar'];
    if (nearUniform) nearUniform.value = camera.near;
    if (farUniform) farUniform.value = camera.far;

    // Pass 1: Clean 720p stylized cel-shaded 3D arena
    this.renderer.setRenderTarget(this.arenaTarget);
    this.renderer.setClearColor(this.backgroundColor, 1);
    this.renderer.clear(true, true, false);
    this.renderer.render(arenaScene, camera);

    if (this.useDirectFighterFallback) {
      // Fallback Path (Android GPUs where MRT + DepthTexture is unsupported/blank):
      // Render cel-shaded fighters & VFX directly into arenaTarget using arena's existing depth buffer.
      const prevFighterOverride = fighterScene.overrideMaterial;
      if (impactFramePhase === 'MONOCHROME_FRAME_1_2') {
        fighterScene.overrideMaterial = this.monochromeOverrideMaterial;
      }
      this.renderer.render(fighterScene, camera);
      fighterScene.overrideMaterial = prevFighterOverride;
    } else {
      // Pass 2: Low-Res Occluder Depth Pre-Pass (depth-only GLSL3 MRT shader, colorWrite: false)
      this.renderer.setRenderTarget(this.mrtTarget);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, true, false);
      const prevOccOverride = occluderScene.overrideMaterial;
      occluderScene.overrideMaterial = this.occluderDepthMaterial;
      this.renderer.render(occluderScene, camera);
      occluderScene.overrideMaterial = prevOccOverride;

      // Pass 3: Low-Res Fighters & Combat VFX Single-Pass WebGL2 MRT
      const prevFighterOverride = fighterScene.overrideMaterial;
      if (impactFramePhase === 'MONOCHROME_FRAME_1_2') {
        fighterScene.overrideMaterial = this.monochromeOverrideMaterial;
      }
      this.renderer.render(fighterScene, camera);
      fighterScene.overrideMaterial = prevFighterOverride;

      // Pass 4a: Low-Res 5-tap texelFetch 1px ink outline resolve
      this.renderer.setRenderTarget(this.resolvedLowResTarget);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, false, false);
      this.renderer.render(this.resolveScene, this.fullscreenCamera);
    }

    // Pass 4b: 1-tap fwidth() Sharp-Bilinear composite onto depth:false backbuffer
    const speedUniform = this.compositeMaterial.uniforms['uSpeedLineIntensity'];
    const timeUniform = this.compositeMaterial.uniforms['uTime'];
    const impactUniform = this.compositeMaterial.uniforms['uImpactPhase'];
    const noiseUniform = this.compositeMaterial.uniforms['uVfxNoiseTex'];
    const hasNoiseUniform = this.compositeMaterial.uniforms['uHasVfxNoise'];
    const fallbackUniform = this.compositeMaterial.uniforms['uUseDirectFallback'];

    if (speedUniform) speedUniform.value = speedLineIntensity;
    if (timeUniform) timeUniform.value = elapsedTimeSec;
    if (impactUniform) {
      impactUniform.value =
        impactFramePhase === 'INVERT_FRAME_0'
          ? 1
          : impactFramePhase === 'MONOCHROME_FRAME_1_2'
            ? 2
            : 0;
    }
    if (noiseUniform) noiseUniform.value = vfxNoiseTexture;
    if (hasNoiseUniform) hasNoiseUniform.value = vfxNoiseTexture ? 1 : 0;
    if (fallbackUniform) fallbackUniform.value = this.useDirectFighterFallback ? 1 : 0;

    this.renderer.setRenderTarget(null);
    this.renderer.clear(true, false, false);
    this.renderer.render(this.compositeScene, this.fullscreenCamera);
  }

  public updateAdaptiveDpr(frameTimeMs: number, dtSec: number): void {
    if (frameTimeMs > STEP_DOWN_MS) {
      this.highFrameAccumSec += dtSec;
      this.lowFrameAccumSec = 0;
      if (this.highFrameAccumSec >= STEP_DOWN_HOLD_SEC && this.currentDpr > this.minDpr) {
        this.currentDpr = Math.max(this.minDpr, Number((this.currentDpr - 0.15).toFixed(2)));
        this.highFrameAccumSec = 0;
        this.resize(this.cssWidth, this.cssHeight);
      }
    } else if (frameTimeMs < STEP_UP_MS) {
      this.lowFrameAccumSec += dtSec;
      this.highFrameAccumSec = 0;
      const targetMax = Math.min(window.devicePixelRatio || 1, this.maxDpr);
      if (this.lowFrameAccumSec >= STEP_UP_HOLD_SEC && this.currentDpr < targetMax) {
        this.currentDpr = Math.min(targetMax, Number((this.currentDpr + 0.1).toFixed(2)));
        this.lowFrameAccumSec = 0;
        this.resize(this.cssWidth, this.cssHeight);
      }
    } else {
      this.highFrameAccumSec = 0;
      this.lowFrameAccumSec = 0;
    }
  }

  public getStatus(): AdaptiveDprStatus {
    return {
      currentDpr: this.computeEffectiveDpr(),
      targetLowResWidth: this.mrtTarget.width,
      targetLowResHeight: this.mrtTarget.height,
      arenaWidth: this.arenaTarget.width,
      arenaHeight: this.arenaTarget.height,
      isMobileTier: this.isMobileTier,
    };
  }

  public dispose(): void {
    this.arenaTarget.dispose();
    this.mrtTarget.depthTexture?.dispose();
    this.mrtTarget.dispose();
    this.resolvedLowResTarget.dispose();
    this.occluderDepthMaterial.dispose();
    this.monochromeOverrideMaterial.dispose();
    this.fullscreenTriGeom.dispose();
    this.resolveMaterial.dispose();
    this.compositeMaterial.dispose();
    this.renderer.dispose();
  }

  private computeEffectiveDpr(): number {
    let dpr = Math.min(this.currentDpr, this.maxDpr);
    if (this.isMobileTier && this.cssHeight * dpr > 720) {
      dpr = 720 / this.cssHeight;
    }
    return Math.max(0.5, dpr);
  }
}
