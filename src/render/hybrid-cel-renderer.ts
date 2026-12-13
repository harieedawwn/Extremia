import * as THREE from 'three';

export interface HybridCelRendererConfig {
  canvas: HTMLCanvasElement;
  lowResHeight?: number;
  outlineColor?: THREE.ColorRepresentation;
  backgroundColor?: THREE.ColorRepresentation;
}

export interface AdaptiveDprStatus {
  currentDpr: number;
  targetLowResWidth: number;
  targetLowResHeight: number;
  isMobileTier: boolean;
}

const RESOLVE_VERTEX_SHADER = /* glsl */ `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const RESOLVE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D uColorTex;
uniform sampler2D uMetaTex;
uniform sampler2D uDepthTex;
uniform vec2 uLowResSize;
uniform vec3 uOutlineColor;
uniform vec3 uBgColor;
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

  // 5-tap texelFetch outline detection (objectId + normal + grazing-protected depth)
  ivec2 tL = clamp(texel + ivec2(-1, 0), ivec2(0), maxCoord);
  ivec2 tR = clamp(texel + ivec2(1, 0), ivec2(0), maxCoord);
  ivec2 tD = clamp(texel + ivec2(0, -1), ivec2(0), maxCoord);
  ivec2 tU = clamp(texel + ivec2(0, 1), ivec2(0), maxCoord);

  vec4 mL = texelFetch(uMetaTex, tL, 0);
  vec4 mR = texelFetch(uMetaTex, tR, 0);
  vec4 mD = texelFetch(uMetaTex, tD, 0);
  vec4 mU = texelFetch(uMetaTex, tU, 0);

  float idC = mCenter.b;
  float idDiff = max(
    max(abs(idC - mL.b), abs(idC - mR.b)),
    max(abs(idC - mD.b), abs(idC - mU.b))
  );

  bool hasForeground = dCenterRaw < 0.9999;
  bool neighborForeground =
    texelFetch(uDepthTex, tL, 0).r < 0.9999 ||
    texelFetch(uDepthTex, tR, 0).r < 0.9999 ||
    texelFetch(uDepthTex, tD, 0).r < 0.9999 ||
    texelFetch(uDepthTex, tU, 0).r < 0.9999;

  float outline = 0.0;

  if (hasForeground) {
    vec3 nC = decodeOctahedral(mCenter.rg);
    float minDot = min(
      min(dot(nC, decodeOctahedral(mL.rg)), dot(nC, decodeOctahedral(mR.rg))),
      min(dot(nC, decodeOctahedral(mD.rg)), dot(nC, decodeOctahedral(mU.rg)))
    );

    float dC = linearizeDepth(dCenterRaw);
    float dMaxDiff = max(
      max(abs(dC - linearizeDepth(texelFetch(uDepthTex, tL, 0).r)), abs(dC - linearizeDepth(texelFetch(uDepthTex, tR, 0).r))),
      max(abs(dC - linearizeDepth(texelFetch(uDepthTex, tD, 0).r)), abs(dC - linearizeDepth(texelFetch(uDepthTex, tU, 0).r)))
    );

    // Grazing-angle protection prevents flat planes from turning black at shallow view angles
    float grazingBoost = mix(2.2, 1.0, clamp(abs(nC.z), 0.0, 1.0));
    float depthThreshold = (0.18 + dC * 0.045) * grazingBoost;

    if (idDiff > 0.002 || minDot < 0.72 || dMaxDiff > depthThreshold || mCenter.a > 0.5) {
      outline = 1.0;
    }
  } else if (neighborForeground && idDiff > 0.002) {
    // 1px outer silhouette ink border on the background side
    outline = 1.0;
  }

  vec3 baseRgb = hasForeground ? cCenter.rgb : linearToSrgb(uBgColor);
  vec3 finalRgb = mix(baseRgb, linearToSrgb(uOutlineColor), outline);

  fragColor = vec4(finalRgb, 1.0);
}
`;

const STEP_DOWN_MS = 15.5;
const STEP_DOWN_HOLD_SEC = 1.5;
const STEP_UP_MS = 11.0;
const STEP_UP_HOLD_SEC = 4.0;

/**
 * Hybrid Resolution Architecture B Renderer (Milestone 0 foundation):
 * - Single-Pass WebGL2 MRT (gColor + gMeta + DepthTexture) at 270p-360p for crisp fighters/VFX.
 * - 5-tap texelFetch 1px ink outline resolve onto a depth:false, stencil:false default backbuffer.
 * - Adaptive DPR with hysteresis (mobile <= 1.5 / 720p cap, PC <= 2.0).
 * - Mandatory 2-pass preWarm() before first gameplay frame.
 */
export class HybridCelRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  private readonly mrtTarget: THREE.WebGLRenderTarget;
  private readonly resolveScene: THREE.Scene;
  private readonly resolveCamera: THREE.OrthographicCamera;
  private readonly resolveMaterial: THREE.ShaderMaterial;
  private readonly resolveMesh: THREE.Mesh;

  private readonly lowResHeight: number;
  private readonly isMobileTier: boolean;
  private readonly maxDpr: number;
  private readonly minDpr: number;
  private currentDpr: number;
  private highFrameAccumSec = 0;
  private lowFrameAccumSec = 0;
  private cssWidth = 1;
  private cssHeight = 1;

  constructor(config: HybridCelRendererConfig) {
    this.lowResHeight = config.lowResHeight ?? 360;
    this.isMobileTier =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    this.maxDpr = this.isMobileTier ? 1.5 : 2.0;
    this.minDpr = 0.75;
    this.currentDpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);

    // Rule 01: depth: false, stencil: false on default backbuffer (all 3D renders via offscreen MRT)
    this.renderer = new THREE.WebGLRenderer({
      canvas: config.canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.autoClear = false;
    this.renderer.setClearColor(new THREE.Color(config.backgroundColor ?? 0x0f1117), 1);

    const depthTexture = new THREE.DepthTexture(640, this.lowResHeight, THREE.UnsignedIntType);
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

    this.resolveScene = new THREE.Scene();
    this.resolveCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const triGeom = new THREE.BufferGeometry();
    triGeom.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    triGeom.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

    this.resolveMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: RESOLVE_VERTEX_SHADER,
      fragmentShader: RESOLVE_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uColorTex: { value: colorAttachment },
        uMetaTex: { value: metaAttachment },
        uDepthTex: { value: this.mrtTarget.depthTexture },
        uLowResSize: { value: new THREE.Vector2(640, this.lowResHeight) },
        uOutlineColor: { value: new THREE.Color(config.outlineColor ?? 0x090a0e) },
        uBgColor: { value: new THREE.Color(config.backgroundColor ?? 0x0f1117) },
        uCameraNear: { value: 0.1 },
        uCameraFar: { value: 100 },
      },
    });

    this.resolveMesh = new THREE.Mesh(triGeom, this.resolveMaterial);
    this.resolveMesh.frustumCulled = false;
    this.resolveScene.add(this.resolveMesh);
  }

  public resize(width: number, height: number): void {
    this.cssWidth = Math.max(1, Math.floor(width));
    this.cssHeight = Math.max(1, Math.floor(height));

    const effectiveDpr = this.computeEffectiveDpr();
    this.renderer.setPixelRatio(effectiveDpr);
    this.renderer.setSize(this.cssWidth, this.cssHeight, false);

    const aspect = this.cssWidth / this.cssHeight;
    const lowH = this.lowResHeight;
    const lowW = Math.max(1, Math.round(lowH * aspect));

    this.mrtTarget.setSize(lowW, lowH);
    const lowResUniform = this.resolveMaterial.uniforms['uLowResSize'];
    if (lowResUniform) {
      (lowResUniform.value as THREE.Vector2).set(lowW, lowH);
    }
  }

  /**
   * Executes 2 genuine renderer.render() passes behind the loading state so
   * WebGL2 MRT shaders and GPU pipelines compile before gameplay begins.
   */
  public preWarm(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    for (let pass = 0; pass < 2; pass++) {
      this.render(scene, camera);
    }
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const nearUniform = this.resolveMaterial.uniforms['uCameraNear'];
    const farUniform = this.resolveMaterial.uniforms['uCameraFar'];
    if (nearUniform) {
      nearUniform.value = camera.near;
    }
    if (farUniform) {
      farUniform.value = camera.far;
    }

    // Pass 1: Low-res Architecture B WebGL2 MRT render (gColor + gMeta + DepthTexture)
    this.renderer.setRenderTarget(this.mrtTarget);
    this.renderer.clear(true, true, false);
    this.renderer.render(scene, camera);

    // Pass 2: 5-tap texelFetch outline resolve & upscale to default backbuffer
    this.renderer.setRenderTarget(null);
    this.renderer.clear(true, false, false);
    this.renderer.render(this.resolveScene, this.resolveCamera);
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
      isMobileTier: this.isMobileTier,
    };
  }

  public dispose(): void {
    this.mrtTarget.depthTexture?.dispose();
    this.mrtTarget.dispose();
    this.resolveMesh.geometry.dispose();
    this.resolveMaterial.dispose();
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
