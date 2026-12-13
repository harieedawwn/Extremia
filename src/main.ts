import * as THREE from 'three';
import { COMBAT_ANIMATION_CLIPS, CombatPoseEvaluator } from './animation/index.ts';
import { CombatAudioEngine } from './audio/index.ts';
import { FixedLoop, GameStateManager } from './core/index.ts';
import { PcKeyboardController } from './input/index.ts';
import { HybridCelRenderer, createCelMrtMaterial } from './render/index.ts';
import { FpsHud, initPwaUpdatePrompt, installPreloadErrorGuard } from './ui/index.ts';
import './ui/styles.css';
import { createProceduralVfxDataTexture } from './vfx/index.ts';

function buildBootTestCube(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BootCelTestCube';

  // Rule 01: Use toNonIndexed() + computeVertexNormals() (never dFdx/dFdy) for crisp flat cel shading
  const bodyGeom = new THREE.BoxGeometry(1.4, 1.4, 1.4).toNonIndexed();
  bodyGeom.computeVertexNormals();
  const bodyMat = createCelMrtMaterial({
    baseColor: 0xd4d9e2,
    shadowColor: 0x7c8596,
    highlightColor: 0xf4f7fb,
    objectId: 1,
  });
  const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
  group.add(bodyMesh);

  // Detached single colored accent band showcasing Architecture B objectId outline separation
  const accentGeom = new THREE.BoxGeometry(1.56, 0.24, 1.56).toNonIndexed();
  accentGeom.computeVertexNormals();
  const accentMat = createCelMrtMaterial({
    baseColor: 0xff6b3d,
    shadowColor: 0xb53c1b,
    highlightColor: 0xff9d7a,
    objectId: 2,
  });
  const accentMesh = new THREE.Mesh(accentGeom, accentMat);
  accentMesh.position.y = 0.08;
  group.add(accentMesh);

  // Detached floating crown block matching Extremia's subtle-gap low-poly aesthetic
  const capGeom = new THREE.BoxGeometry(0.62, 0.26, 0.62).toNonIndexed();
  capGeom.computeVertexNormals();
  const capMat = createCelMrtMaterial({
    baseColor: 0xcbd1dc,
    shadowColor: 0x747d8e,
    highlightColor: 0xf0f4fa,
    objectId: 3,
  });
  const capMesh = new THREE.Mesh(capGeom, capMat);
  capMesh.position.y = 0.94;
  group.add(capMesh);

  return group;
}

function bootstrap(): void {
  // 1. Install stale-chunk reload guard before anything else
  installPreloadErrorGuard();

  const canvas = document.getElementById('game-canvas');
  const hudRoot = document.getElementById('hud-root');
  if (!(canvas instanceof HTMLCanvasElement) || !(hudRoot instanceof HTMLElement)) {
    throw new Error('Missing #game-canvas or #hud-root mount elements.');
  }

  // 2. Initialize PWA Smart-Reload prompt & Capacitor OTA notifyAppReady()
  initPwaUpdatePrompt(hudRoot);

  // 3. Initialize foundational subsystems
  const stateManager = new GameStateManager('BOOT');
  const audioEngine = new CombatAudioEngine();
  audioEngine.attachUnlockListener();

  const keyboard = new PcKeyboardController();
  keyboard.attach();

  const poseEvaluator = new CombatPoseEvaluator();
  for (const clip of COMBAT_ANIMATION_CLIPS) {
    poseEvaluator.registerClip(clip);
  }

  // Expose deterministic Playwright frame-seek debug hook (Rule 02)
  window.__animDebug = {
    seekFrame: (clipId: string, frame: number) => poseEvaluator.seekFrame(clipId, frame),
    listClipIds: () => poseEvaluator.listClipIds(),
  };

  // Generate 256x256 procedural VFX DataTexture at boot (0 external textures)
  const proceduralVfxTex = createProceduralVfxDataTexture();

  // 4. Initialize Hybrid Architecture B MRT Cel Renderer
  const celRenderer = new HybridCelRenderer({
    canvas,
    lowResHeight: 360,
    outlineColor: 0x090a0e,
    backgroundColor: 0x0f1117,
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / Math.max(window.innerHeight, 1), 0.1, 60);
  camera.position.set(0, 1.35, 4.4);
  camera.lookAt(0, 0.12, 0);

  const testCube = buildBootTestCube();
  scene.add(testCube);

  const handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    celRenderer.resize(w, h);
  };
  handleResize();
  window.addEventListener('resize', handleResize);

  // 5. Mandatory 2 genuine renderer.render() pre-warm passes before starting loop
  celRenderer.preWarm(scene, camera);

  // 6. Start fixed 60 Hz THREE.Timer loop with alpha pose interpolation
  const fpsHud = new FpsHud(hudRoot);
  const prevQuat = new THREE.Quaternion();
  const currQuat = new THREE.Quaternion();
  const stepEuler = new THREE.Euler();
  let simYaw = 0;
  let simPitch = 0.28;
  let simTime = 0;

  const loop = new FixedLoop({
    onFixedUpdate(fixedDt) {
      prevQuat.copy(currQuat);
      simTime += fixedDt;
      simYaw += fixedDt * 1.15;
      simPitch = 0.28 + Math.sin(simTime * 1.4) * 0.16;
      stepEuler.set(simPitch, simYaw, 0.12, 'YXZ');
      currQuat.setFromEuler(stepEuler);
      keyboard.tickBuffer();
    },
    onRender(alpha, frameDt, metrics) {
      testCube.quaternion.slerpQuaternions(prevQuat, currQuat, alpha);
      testCube.position.y = Math.sin(simTime * 2.2) * 0.08;

      celRenderer.updateAdaptiveDpr(metrics.frameTimeMs, frameDt);
      celRenderer.render(scene, camera);
      fpsHud.update(metrics, celRenderer.getStatus());
    },
  });

  stateManager.setPhase('BOOT');
  loop.start();

  window.addEventListener('beforeunload', () => {
    loop.dispose();
    keyboard.detach();
    audioEngine.dispose();
    proceduralVfxTex.dispose();
    celRenderer.dispose();
    fpsHud.dispose();
  });
}

bootstrap();
