import * as THREE from 'three';
import { COMBAT_ANIMATION_CLIPS } from './animation/index.ts';
import { createPlayableArena, type PlayableArenaInstance } from './arenas/index.ts';
import { CombatAudioEngine } from './audio/index.ts';
import {
  OrbitCameraController,
  SandboxCombatController,
  type CombatMode,
  type TrainingSettings,
} from './combat/index.ts';
import {
  FixedLoop,
  GameStateManager,
  type ArenaId,
  type BotDifficulty,
  type FighterId,
  type MatchFormat,
} from './core/index.ts';
import {
  FighterFactory,
  preloadAllFighterHairs,
  type FighterInstance,
  type SandboxFighterId,
} from './fighters/index.ts';
import { PcKeyboardController } from './input/index.ts';
import { HybridCelRenderer } from './render/index.ts';
import {
  ClipInspector,
  CombatHud,
  FpsHud,
  LoadingOverlay,
  SandboxSwitcher,
  initPwaUpdatePrompt,
  installPreloadErrorGuard,
} from './ui/index.ts';
import './ui/styles.css';
import {
  CombatJuiceController,
  ElementalVfxSystem,
  createProceduralVfxDataTexture,
} from './vfx/index.ts';

function parseFighterId(raw: string | null, fallback: FighterId): FighterId {
  if (raw === 'kai' || raw === 'sora' || raw === 'vex') {
    return raw;
  }
  return fallback;
}

function parseSandboxP2Id(raw: string | null, fallback: SandboxFighterId): SandboxFighterId {
  if (raw === 'dummy' || raw === 'kai' || raw === 'sora' || raw === 'vex') {
    return raw;
  }
  return fallback;
}

function parseArenaId(raw: string | null, fallback: ArenaId): ArenaId {
  if (raw === 'city' || raw === 'plains') {
    return raw;
  }
  return fallback;
}

function parseMode(raw: string | null, fallback: CombatMode): CombatMode {
  if (raw === 'training' || raw === 'vs_bot') {
    return raw;
  }
  return fallback;
}

function parseDifficulty(raw: string | null, fallback: BotDifficulty): BotDifficulty {
  if (raw === 'easy' || raw === 'normal' || raw === 'hard') {
    return raw;
  }
  return fallback;
}

function parseFormat(raw: string | null, fallback: MatchFormat): MatchFormat {
  if (raw === 'bo3' || raw === 'bo1') {
    return raw;
  }
  return fallback;
}

async function bootstrap(): Promise<void> {
  // 1. Install stale-chunk reload guard before anything else
  installPreloadErrorGuard();

  const canvas = document.getElementById('game-canvas');
  const hudRoot = document.getElementById('hud-root');
  if (!(canvas instanceof HTMLCanvasElement) || !(hudRoot instanceof HTMLElement)) {
    throw new Error('Missing #game-canvas or #hud-root mount elements.');
  }

  // 2. Minimal 100% English zero-emoji loading overlay shown during boot, GLB load & Pre-Warm
  const loadingOverlay = new LoadingOverlay(hudRoot);
  initPwaUpdatePrompt(hudRoot);

  // Read optional initial URL params for deterministic showcase/QA
  const params = new URLSearchParams(window.location.search);
  let activeMode: CombatMode = parseMode(params.get('mode'), 'training');
  let activeDifficulty: BotDifficulty = parseDifficulty(params.get('difficulty'), 'normal');
  let activeFormat: MatchFormat = parseFormat(params.get('format'), 'bo3');
  let activeP1Id: FighterId = parseFighterId(params.get('p1Fighter'), 'kai');
  let activeP2Id: SandboxFighterId = parseSandboxP2Id(
    params.get('p2Fighter'),
    activeMode === 'vs_bot' ? 'vex' : 'dummy',
  );
  let activeArenaId: ArenaId = parseArenaId(params.get('arena'), 'city');

  // 3. Initialize core managers, audio, input, and procedural 256x256 VFX DataTexture
  const stateManager = new GameStateManager('BOOT');
  const audioEngine = new CombatAudioEngine();
  audioEngine.attachUnlockListener();

  const keyboard = new PcKeyboardController();
  keyboard.attach();

  loadingOverlay.setStatus('BAKING PROCEDURAL VFX...');
  const proceduralVfxTex = createProceduralVfxDataTexture();

  // 4. Preload normalized GLB hair assets in parallel (cached for instant live swaps)
  loadingOverlay.setStatus('LOADING FIGHTER HAIRS...');
  await preloadAllFighterHairs();

  // 5. Initialize Hybrid Resolution Architecture B Renderer
  loadingOverlay.setStatus('BUILDING ARENA & FIGHTERS...');
  let arena: PlayableArenaInstance = createPlayableArena(activeArenaId);

  const celRenderer = new HybridCelRenderer({
    canvas,
    lowResHeight: 360,
    arenaMaxHeight: 720,
    outlineColor: 0x0b0d14,
    backgroundColor: arena.backgroundColor,
  });

  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    140,
  );

  const fighterScene = new THREE.Scene();
  const fighterFactory = new FighterFactory();

  let p1Fighter: FighterInstance = await fighterFactory.spawn({
    slotId: 'p1',
    fighterId: activeP1Id,
    objectIdBase: 10,
  });
  let p2Fighter: FighterInstance = await fighterFactory.spawn({
    slotId: 'p2',
    fighterId: activeP2Id,
    objectIdBase: 40,
  });
  fighterScene.add(p1Fighter.root, p2Fighter.root);

  const vfxSystem = new ElementalVfxSystem(fighterScene, proceduralVfxTex);
  const juice = new CombatJuiceController();
  const cameraController = new OrbitCameraController({
    camera,
    domElement: canvas,
    baseFovDeg: 50,
    distance: 5.2,
  });
  cameraController.attach();

  let sandbox: SandboxCombatController;
  let switcher: SandboxSwitcher;

  const combatHud = new CombatHud(hudRoot, {
    onRematch: () => {
      sandbox.rematch();
    },
    onSwitchMode: () => {
      const nextMode: CombatMode = activeMode === 'vs_bot' ? 'training' : 'vs_bot';
      applyModeChange(nextMode);
    },
  });
  const fpsHud = new FpsHud(hudRoot);

  sandbox = new SandboxCombatController({
    p1: p1Fighter,
    p2: p2Fighter,
    arena,
    keyboard,
    cameraController,
    juice,
    vfx: vfxSystem,
    audio: audioEngine,
    onDamage: (ev) => combatHud.spawnDamageNumber(ev),
  });
  sandbox.setBotDifficulty(activeDifficulty);
  sandbox.setMatchFormat(activeFormat);
  sandbox.setMode(activeMode);

  const handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    celRenderer.resize(w, h);
  };
  handleResize();
  window.addEventListener('resize', handleResize);

  // Position camera cleanly before mandatory 2-pass startup Pre-Warm
  const initialJuice = juice.step(0);
  cameraController.update({
    dt: 1 / 60,
    playerPos: sandbox.getP1Position(),
    targetPos: sandbox.getP2Position(),
    lockedOn: false,
    colliders: arena.colliders,
    juice: initialJuice,
  });

  // 6. Mandatory 2 genuine renderer.render() Pre-Warm passes behind loading overlay (Rule 01)
  loadingOverlay.setStatus('PRE-WARMING SHADERS...');
  vfxSystem.setPreWarmVisible(true, new THREE.Vector3(0, 1.3, 0));
  celRenderer.preWarm({
    arenaScene: arena.arenaScene,
    occluderScene: arena.occluderScene,
    fighterScene,
    camera,
    vfxNoiseTexture: proceduralVfxTex,
    elapsedTimeSec: 0,
  });
  vfxSystem.setPreWarmVisible(false);

  let elapsedSec = 0;
  let lastJuiceState = initialJuice;

  const renderSingleFrame = (): void => {
    arena.update?.(elapsedSec);
    celRenderer.render({
      arenaScene: arena.arenaScene,
      occluderScene: arena.occluderScene,
      fighterScene,
      camera,
      impactFramePhase: lastJuiceState.impactFramePhase,
      speedLineIntensity: lastJuiceState.speedLineIntensity,
      vfxNoiseTexture: proceduralVfxTex,
      elapsedTimeSec: elapsedSec,
    });
  };

  // 7. Live Mode / Bot / Training / Roster / Arena Switcher (zero page reload)
  let swapInFlight = false;

  const syncSwitcherState = (): void => {
    const hudState = sandbox.getHudState();
    switcher.setState({
      mode: activeMode,
      botDifficulty: activeDifficulty,
      matchFormat: activeFormat,
      training: hudState.training,
      p1: activeP1Id,
      p2: activeP2Id,
      arena: activeArenaId,
    });
  };

  const swapP2Fighter = (nextId: SandboxFighterId): void => {
    if (swapInFlight || nextId === activeP2Id) return;
    swapInFlight = true;
    switcher.setBusy(true);
    void fighterFactory
      .spawn({ slotId: 'p2', fighterId: nextId, objectIdBase: 40 })
      .then((nextP2) => {
        fighterScene.remove(p2Fighter.root);
        p2Fighter.dispose();
        p2Fighter = nextP2;
        activeP2Id = nextId;
        fighterScene.add(p2Fighter.root);
        sandbox.swapP2(p2Fighter);
        syncSwitcherState();
        combatHud.update(sandbox.getHudState(), camera, 0);
        renderSingleFrame();
      })
      .finally(() => {
        swapInFlight = false;
        switcher.setBusy(false);
      });
  };

  const applyModeChange = (nextMode: CombatMode): void => {
    activeMode = nextMode;
    sandbox.setMode(nextMode);
    stateManager.setPhase(nextMode === 'training' ? 'TRAINING' : 'IN_MATCH');
    // Auto-select a real fighter opponent when entering VS Bot from Training Dummy
    if (nextMode === 'vs_bot' && activeP2Id === 'dummy') {
      swapP2Fighter(activeP1Id === 'vex' ? 'kai' : 'vex');
    }
    syncSwitcherState();
  };

  switcher = new SandboxSwitcher(
    hudRoot,
    {
      mode: activeMode,
      botDifficulty: activeDifficulty,
      matchFormat: activeFormat,
      training: sandbox.getHudState().training,
      p1: activeP1Id,
      p2: activeP2Id,
      arena: activeArenaId,
    },
    {
      onSelectMode: (nextMode) => {
        if (nextMode === activeMode) return;
        applyModeChange(nextMode);
      },
      onSelectDifficulty: (diff) => {
        activeDifficulty = diff;
        sandbox.setBotDifficulty(diff);
        syncSwitcherState();
      },
      onSelectFormat: (format) => {
        activeFormat = format;
        sandbox.setMatchFormat(format);
        syncSwitcherState();
      },
      onRematch: () => {
        sandbox.rematch();
      },
      onUpdateTraining: (partial: Partial<TrainingSettings>) => {
        sandbox.setTrainingSettings(partial);
        syncSwitcherState();
      },
      onSelectP1: (nextId) => {
        if (swapInFlight || nextId === activeP1Id) return;
        swapInFlight = true;
        switcher.setBusy(true);
        void fighterFactory
          .spawn({ slotId: 'p1', fighterId: nextId, objectIdBase: 10 })
          .then((nextP1) => {
            fighterScene.remove(p1Fighter.root);
            p1Fighter.dispose();
            p1Fighter = nextP1;
            activeP1Id = nextId;
            fighterScene.add(p1Fighter.root);
            sandbox.swapP1(p1Fighter);
            syncSwitcherState();
            combatHud.update(sandbox.getHudState(), camera, 0);
            renderSingleFrame();
          })
          .finally(() => {
            swapInFlight = false;
            switcher.setBusy(false);
          });
      },
      onSelectP2: (nextId) => {
        swapP2Fighter(nextId);
      },
      onSelectArena: (nextArenaId) => {
        if (swapInFlight || nextArenaId === activeArenaId) return;
        arena.dispose();
        arena = createPlayableArena(nextArenaId);
        activeArenaId = nextArenaId;
        celRenderer.setBackgroundColor(arena.backgroundColor);
        sandbox.swapArena(arena);
        syncSwitcherState();
        combatHud.update(sandbox.getHudState(), camera, 0);
        renderSingleFrame();
      },
    },
  );

  // 8. Expose deterministic animation & combat debug hook (Rule 02)
  window.__animDebug = {
    seekFrame: (clipId: string, frame: number) => {
      const ok = sandbox.debugSeekFrame(clipId, frame);
      if (ok) {
        combatHud.update(sandbox.getHudState(), camera, 0);
        renderSingleFrame();
      }
      return ok;
    },
    resumeLive: () => {
      sandbox.debugResumeLive();
    },
    listClipIds: () => sandbox.p1Evaluator.listClipIds(),
    playClip: (clipId: string) => sandbox.debugPlayClip(clipId),
    getP1Position: () => ({ x: sandbox.getP1Position().x, z: sandbox.getP1Position().z }),
    setCameraOrbit: (forwardYawRad: number, pitchRad: number, distance?: number) => {
      cameraController.setOrbit(forwardYawRad, pitchRad, distance);
      cameraController.update({
        dt: 1 / 60,
        playerPos: sandbox.getP1Position(),
        targetPos: sandbox.getP2Position(),
        lockedOn: false,
        colliders: arena.colliders,
        juice: lastJuiceState,
      });
      renderSingleFrame();
    },
    setP1Position: (x: number, z: number) => {
      sandbox.getP1Position().set(x, 0, z);
      sandbox.applyVisualTransforms(1);
      cameraController.update({
        dt: 1 / 60,
        playerPos: sandbox.getP1Position(),
        targetPos: sandbox.getP2Position(),
        lockedOn: sandbox.isLockedOn(),
        colliders: arena.colliders,
        juice: lastJuiceState,
      });
      renderSingleFrame();
    },
  };

  // 8b. Compact Clip Inspector: scrub any registered clip frame-by-frame or play it live
  const clipInspector = new ClipInspector(
    hudRoot,
    COMBAT_ANIMATION_CLIPS.map((c) => ({ id: c.id, category: c.category, totalFrames: c.totalFrames })),
    {
      onSeek: (clipId, frame) => {
        window.__animDebug?.seekFrame(clipId, frame);
      },
      onPlay: (clipId) => {
        sandbox.debugPlayClip(clipId);
      },
      onLive: () => {
        sandbox.debugResumeLive();
      },
    },
  );

  // Optional URL query debug bridge (?p1=x,z&seek=Clip:Frame&cam=yaw,pitch,dist)
  const p1Param = params.get('p1');
  if (p1Param) {
    const [pxStr, pzStr] = p1Param.split(',');
    const px = Number(pxStr);
    const pz = Number(pzStr);
    if (Number.isFinite(px) && Number.isFinite(pz)) {
      window.__animDebug.setP1Position?.(px, pz);
    }
  }
  const seekParam = params.get('seek');
  if (seekParam) {
    const [clipId, frameStr] = seekParam.split(':');
    const frame = Number(frameStr ?? '0');
    if (clipId && Number.isFinite(frame)) {
      window.__animDebug.seekFrame(clipId, frame);
    }
  }
  const camParam = params.get('cam');
  if (camParam) {
    const [yawStr, pitchStr, distStr] = camParam.split(',');
    const yaw = Number(yawStr);
    const pitch = Number(pitchStr);
    const dist = distStr !== undefined ? Number(distStr) : undefined;
    if (Number.isFinite(yaw) && Number.isFinite(pitch)) {
      window.__animDebug.setCameraOrbit?.(
        yaw,
        pitch,
        dist !== undefined && Number.isFinite(dist) ? dist : undefined,
      );
    }
  }

  // 9. Start fixed 60 Hz THREE.Timer simulation loop with alpha interpolation
  let lastVfxDtScale = 1;

  const loop = new FixedLoop({
    onFixedUpdate(fixedDt) {
      const hitstopStep = sandbox.stepFixed(fixedDt);
      lastVfxDtScale = hitstopStep.active ? 0.25 : 1;
    },
    onRender(alpha, frameDt, metrics) {
      elapsedSec += frameDt;
      sandbox.applyVisualTransforms(alpha);

      lastJuiceState = juice.step(frameDt);
      const orbitDelta = keyboard.getCameraOrbitDelta();
      cameraController.update({
        dt: frameDt,
        playerPos: sandbox.getP1Position(),
        targetPos: sandbox.getP2Position(),
        lockedOn: sandbox.isLockedOn(),
        colliders: arena.colliders,
        juice: lastJuiceState,
        orbitKeyDeltaX: orbitDelta.x,
        orbitKeyDeltaY: orbitDelta.y,
      });

      const vfxDt = frameDt * lastVfxDtScale;
      vfxSystem.updateAuras(sandbox.getAuraTargets(), vfxDt);
      vfxSystem.step(vfxDt, camera);

      celRenderer.updateAdaptiveDpr(metrics.frameTimeMs, frameDt);
      renderSingleFrame();

      fpsHud.update(metrics, celRenderer.getStatus());
      combatHud.update(sandbox.getHudState(), camera, frameDt);
    },
  });

  stateManager.setPhase(activeMode === 'training' ? 'TRAINING' : 'IN_MATCH');
  loadingOverlay.hide();
  loop.start();

  window.addEventListener('beforeunload', () => {
    loop.dispose();
    keyboard.detach();
    cameraController.detach();
    audioEngine.dispose();
    vfxSystem.dispose();
    proceduralVfxTex.dispose();
    p1Fighter.dispose();
    p2Fighter.dispose();
    fighterFactory.dispose();
    arena.dispose();
    celRenderer.dispose();
    switcher.dispose();
    clipInspector.dispose();
    combatHud.dispose();
    fpsHud.dispose();
    loadingOverlay.dispose();
  });
}

void bootstrap();
