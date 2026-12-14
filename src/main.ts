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
import {
  attachFullscreenResizeSync,
  isFullscreenActive,
  requestGameFullscreen,
  toggleGameFullscreen,
} from './platform/fullscreen.ts';
import { initAndroidOtaUpdater } from './platform/ota-updater.ts';
import { HybridCelRenderer } from './render/index.ts';
import {
  ClipInspector,
  CombatHud,
  FpsHud,
  LoadingOverlay,
  MenuScreens,
  SandboxSwitcher,
  TouchControls,
  detectCoarseTouchDevice,
  initPwaUpdatePrompt,
  installPreloadErrorGuard,
  loadSavedSettings,
  type GameSettings,
  type SelectScreenState,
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

  // 2. Minimal 100% English zero-emoji loading overlay, PWA Smart-Reload & native Android OTA
  const loadingOverlay = new LoadingOverlay(hudRoot);
  const pwaPrompt = initPwaUpdatePrompt(hudRoot);
  const otaUpdater = initAndroidOtaUpdater(hudRoot);

  // Read optional initial URL params for deterministic showcase/QA
  const params = new URLSearchParams(window.location.search);
  const debugFromUrl = params.get('debug') === '1';
  const touchFromUrl = params.get('touch');
  const autoStart = params.get('autostart') === '1' || params.has('seek');

  let activeMode: CombatMode = parseMode(params.get('mode'), 'vs_bot');
  let activeDifficulty: BotDifficulty = parseDifficulty(params.get('difficulty'), 'normal');
  let activeFormat: MatchFormat = parseFormat(params.get('format'), 'bo3');
  let activeP1Id: FighterId = parseFighterId(params.get('p1Fighter'), 'kai');
  let activeP2Id: SandboxFighterId = parseSandboxP2Id(
    params.get('p2Fighter'),
    activeMode === 'vs_bot' ? 'vex' : 'dummy',
  );
  let activeArenaId: ArenaId = parseArenaId(params.get('arena'), 'city');

  let settings: GameSettings = loadSavedSettings(debugFromUrl);
  if (touchFromUrl === '1' || touchFromUrl === 'on') {
    settings = { ...settings, touchControlsMode: 'on' };
  } else if (touchFromUrl === '0' || touchFromUrl === 'off') {
    settings = { ...settings, touchControlsMode: 'off' };
  }

  // 3. Initialize core managers, audio, input, and procedural 256x256 VFX DataTexture
  const stateManager = new GameStateManager('BOOT');
  const audioEngine = new CombatAudioEngine();
  audioEngine.attachUnlockListener();
  audioEngine.setMasterVolume(settings.masterVolume);

  const keyboard = new PcKeyboardController();
  keyboard.attach();
  keyboard.setEnabled(autoStart);

  // Decode the cinematic combat SFX (Web Audio decodeAudioData) behind the loading screen
  loadingOverlay.setStatus('DECODING COMBAT AUDIO...');
  await audioEngine.preloadSfx();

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
    arenaMaxHeight: 720,
    outlineColor: 0x0b0d14,
    backgroundColor: arena.backgroundColor,
  });
  celRenderer.setResolutionMode(settings.resolutionMode);
  if (params.get('fallback') === '1') {
    celRenderer.setForceDirectFallback(true);
  }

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
  let menuScreens: MenuScreens;
  let touchControls: TouchControls;

  const isInActiveMatch = (): boolean => {
    const phase = stateManager.getState().phase;
    return phase === 'IN_MATCH' || phase === 'TRAINING';
  };

  const enterPause = (): void => {
    if (!isInActiveMatch()) return;
    stateManager.setPhase('PAUSED');
    keyboard.setEnabled(false);
    touchControls.setCombatVisible(false);
    menuScreens.showPause();
  };

  const resumeFromPause = (): void => {
    if (stateManager.getState().phase !== 'PAUSED') return;
    menuScreens.hideAll();
    stateManager.setPhase(activeMode === 'training' ? 'TRAINING' : 'IN_MATCH');
    keyboard.setEnabled(true);
    touchControls.setCombatVisible(true);
  };

  const returnToMainMenu = (): void => {
    stateManager.setPhase('MAIN_MENU');
    keyboard.setEnabled(false);
    touchControls.setCombatVisible(false);
    combatHud.setVisible(false);
    sandbox.setMode('training');
    sandbox.rematch();
    menuScreens.showTitle();
  };

  const handleToggleFullscreen = (): void => {
    void toggleGameFullscreen().then((active) => {
      combatHud.setFullscreenActive(active);
      handleResize();
    });
  };

  const handleRequestMobileFullscreen = (): void => {
    if (!detectCoarseTouchDevice() || isFullscreenActive()) return;
    void requestGameFullscreen().then((active) => {
      combatHud.setFullscreenActive(active);
      handleResize();
    });
  };

  const combatHud = new CombatHud(hudRoot, {
    onRematch: () => {
      sandbox.rematch();
    },
    onSwitchMode: () => {
      returnToMainMenu();
    },
    onPause: () => {
      audioEngine.playUiClick();
      enterPause();
    },
    onToggleFullscreen: () => {
      audioEngine.playUiClick();
      handleToggleFullscreen();
    },
    onSetDummyMode: (mode) => {
      sandbox.setTrainingSettings({ dummyMode: mode });
      syncSwitcherState();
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
  sandbox.setMode(autoStart ? activeMode : 'training');

  const handleResize = (): void => {
    const w = window.visualViewport?.width ?? window.innerWidth;
    const h = Math.max(window.visualViewport?.height ?? window.innerHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    celRenderer.resize(w, h);
  };
  handleResize();
  window.addEventListener('resize', handleResize);
  const detachFullscreenSync = attachFullscreenResizeSync((active) => {
    combatHud.setFullscreenActive(active);
    handleResize();
  });

  // On mobile/coarse-pointer devices, touching the gameplay canvas also enters fullscreen safely
  const handleCanvasTouchFullscreen = (): void => {
    handleRequestMobileFullscreen();
  };
  canvas.addEventListener('pointerdown', handleCanvasTouchFullscreen, { passive: true });

  // Position camera cleanly before mandatory 2-pass startup Pre-Warm
  const initialJuice = juice.step(0);
  if (autoStart) {
    cameraController.update({
      dt: 1 / 60,
      playerPos: sandbox.getP1Position(),
      targetPos: sandbox.getP2Position(),
      lockedOn: false,
      colliders: arena.colliders,
      juice: initialJuice,
    });
  } else {
    cameraController.updateTitleOrbit(0, sandbox.getP1Position(), sandbox.getP2Position());
  }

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

  // 7. Live Fighter / Arena Swap Helpers (zero page reload)
  let p1SwapInFlight = false;
  let pendingP1Id: FighterId | null = null;
  let p2SwapInFlight = false;
  let pendingP2Id: SandboxFighterId | null = null;

  const updateSwitcherBusy = (): void => {
    switcher.setBusy(p1SwapInFlight || p2SwapInFlight);
  };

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
    menuScreens.updateSelectState({
      mode: activeMode,
      p1: pendingP1Id ?? activeP1Id,
      p2: pendingP2Id ?? activeP2Id,
      arena: activeArenaId,
      matchFormat: activeFormat,
      botDifficulty: activeDifficulty,
    });
  };

  const swapP1Fighter = (nextId: FighterId): void => {
    if (p1SwapInFlight) {
      pendingP1Id = nextId === activeP1Id ? null : nextId;
      return;
    }
    if (nextId === activeP1Id) return;
    p1SwapInFlight = true;
    updateSwitcherBusy();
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
        p1SwapInFlight = false;
        updateSwitcherBusy();
        const queued = pendingP1Id;
        pendingP1Id = null;
        if (queued && queued !== activeP1Id) {
          swapP1Fighter(queued);
        }
      });
  };

  const swapP2Fighter = (nextId: SandboxFighterId): void => {
    if (p2SwapInFlight) {
      pendingP2Id = nextId === activeP2Id ? null : nextId;
      return;
    }
    if (nextId === activeP2Id) return;
    p2SwapInFlight = true;
    updateSwitcherBusy();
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
        p2SwapInFlight = false;
        updateSwitcherBusy();
        const queued = pendingP2Id;
        pendingP2Id = null;
        if (queued && queued !== activeP2Id) {
          swapP2Fighter(queued);
        }
      });
  };

  const swapArena = (nextArenaId: ArenaId): void => {
    if (nextArenaId === activeArenaId) return;
    arena.dispose();
    arena = createPlayableArena(nextArenaId);
    activeArenaId = nextArenaId;
    celRenderer.setBackgroundColor(arena.backgroundColor);
    sandbox.swapArena(arena);
    syncSwitcherState();
    combatHud.update(sandbox.getHudState(), camera, 0);
    renderSingleFrame();
  };

  const applyModeChange = (nextMode: CombatMode): void => {
    activeMode = nextMode;
    sandbox.setMode(nextMode);
    if (isInActiveMatch()) {
      stateManager.setPhase(nextMode === 'training' ? 'TRAINING' : 'IN_MATCH');
    }
    if (nextMode === 'vs_bot' && activeP2Id === 'dummy') {
      swapP2Fighter(activeP1Id === 'vex' ? 'kai' : 'vex');
    }
    syncSwitcherState();
  };

  const startMatchFromSelect = (sel: SelectScreenState): void => {
    activeMode = sel.mode;
    activeDifficulty = sel.botDifficulty;
    activeFormat = sel.matchFormat;
    const targetP2: SandboxFighterId =
      activeMode === 'vs_bot' && sel.p2 === 'dummy'
        ? sel.p1 === 'vex'
          ? 'kai'
          : 'vex'
        : sel.p2;
    if (sel.p1 !== activeP1Id) {
      swapP1Fighter(sel.p1);
    }
    if (targetP2 !== activeP2Id) {
      swapP2Fighter(targetP2);
    }
    if (sel.arena !== activeArenaId) {
      swapArena(sel.arena);
    }
    sandbox.setBotDifficulty(activeDifficulty);
    sandbox.setMatchFormat(activeFormat);
    sandbox.setMode(activeMode);
    if (activeMode === 'training') {
      sandbox.setTrainingSettings({ dummyMode: 'stand' });
    }
    sandbox.rematch();

    menuScreens.hideAll();
    combatHud.setVisible(true);
    stateManager.setPhase(activeMode === 'training' ? 'TRAINING' : 'IN_MATCH');
    keyboard.setEnabled(true);
    touchControls.setCombatVisible(true);
    syncSwitcherState();
  };

  // Developer overlays (hidden by default; shown only with ?debug=1 or Settings -> Debug Overlay)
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
      onSelectP1: (nextId) => swapP1Fighter(nextId),
      onSelectP2: (nextId) => swapP2Fighter(nextId),
      onSelectArena: (nextArenaId) => swapArena(nextArenaId),
    },
  );

  // Mobile SVG Touch Controls
  touchControls = new TouchControls(hudRoot, {
    onMoveVector: (x, z) => keyboard.setVirtualMove(x, z),
    onAction: (action) => keyboard.pushVirtualAction(action),
    onBlockHold: (held) => keyboard.setVirtualBlock(held),
  });

  // Production Title / Select / Settings / Controls / Pause Menus
  const applySettings = (next: GameSettings): void => {
    settings = { ...next };
    audioEngine.setMasterVolume(settings.masterVolume);
    celRenderer.setResolutionMode(settings.resolutionMode);
    touchControls.setMode(settings.touchControlsMode);
    combatHud.setTouchMode(touchControls.isActive());

    const showDebug = settings.debugOverlay;
    switcher.setVisible(showDebug);
    clipInspector.setVisible(showDebug);
    fpsHud.setVisible(showDebug);
    combatHud.setDebugVisible(showDebug);
  };

  menuScreens = new MenuScreens(
    hudRoot,
    {
      mode: activeMode,
      p1: activeP1Id,
      p2: activeP2Id,
      arena: activeArenaId,
      matchFormat: activeFormat,
      botDifficulty: activeDifficulty,
    },
    settings,
    {
      onPlaySound: (kind) => {
        if (kind === 'confirm') audioEngine.playUiConfirm();
        else audioEngine.playUiClick();
      },
      onToggleFullscreen: () => handleToggleFullscreen(),
      onRequestMobileFullscreen: () => handleRequestMobileFullscreen(),
      onSelectMode: (mode) => {
        activeMode = mode;
        syncSwitcherState();
      },
      onSelectP1: (id) => swapP1Fighter(id),
      onSelectP2: (id) => swapP2Fighter(id),
      onSelectArena: (id) => swapArena(id),
      onSelectFormat: (format) => {
        activeFormat = format;
        sandbox.setMatchFormat(format);
        syncSwitcherState();
      },
      onSelectDifficulty: (diff) => {
        activeDifficulty = diff;
        sandbox.setBotDifficulty(diff);
        syncSwitcherState();
      },
      onStartFight: (sel) => startMatchFromSelect(sel),
      onSettingsChange: (next) => applySettings(next),
      onPreviewSfx: (kind) => audioEngine.previewSfx(kind),
      onResume: () => resumeFromPause(),
      onRestart: () => {
        menuScreens.hideAll();
        sandbox.rematch();
        stateManager.setPhase(activeMode === 'training' ? 'TRAINING' : 'IN_MATCH');
        keyboard.setEnabled(true);
        touchControls.setCombatVisible(true);
      },
      onMainMenu: () => returnToMainMenu(),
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
    getCombatDebug: () => sandbox.getCombatDebug(),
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

  // 8b. Compact Clip Inspector (hidden by default; shown when Debug Overlay is ON)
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

  // Apply initial settings (sets debug visibility, touch mode, resolution, volume)
  applySettings(settings);

  // Global Escape key toggles Pause Menu during active combat
  const handleGlobalEsc = (e: KeyboardEvent): void => {
    if (e.code !== 'Escape' || e.repeat) return;
    const phase = stateManager.getState().phase;
    if (phase === 'IN_MATCH' || phase === 'TRAINING') {
      e.preventDefault();
      audioEngine.playUiClick();
      enterPause();
    } else if (phase === 'PAUSED') {
      e.preventDefault();
      audioEngine.playUiClick();
      resumeFromPause();
    }
  };
  window.addEventListener('keydown', handleGlobalEsc);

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
      const phase = stateManager.getState().phase;
      if (phase === 'MAIN_MENU' || phase === 'CHARACTER_SELECT') {
        sandbox.stepShowcaseIdle();
        lastVfxDtScale = 1;
        return;
      }
      if (phase === 'PAUSED') {
        return;
      }
      const hitstopStep = sandbox.stepFixed(fixedDt);
      lastVfxDtScale = hitstopStep.active ? 0.25 : 1;
    },
    onRender(alpha, frameDt, metrics) {
      const phase = stateManager.getState().phase;
      if (phase !== 'PAUSED') {
        elapsedSec += frameDt;
      }

      if (phase === 'MAIN_MENU' || phase === 'CHARACTER_SELECT') {
        sandbox.applyVisualTransforms(1);
        cameraController.updateTitleOrbit(frameDt, sandbox.getP1Position(), sandbox.getP2Position());
        vfxSystem.updateAuras(sandbox.getAuraTargets(), frameDt);
        vfxSystem.step(frameDt, camera);
      } else if (phase !== 'PAUSED') {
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
      }

      celRenderer.updateAdaptiveDpr(metrics.frameTimeMs, frameDt);
      renderSingleFrame();

      if (settings.debugOverlay) {
        fpsHud.update(metrics, celRenderer.getStatus());
      }
      if (phase === 'IN_MATCH' || phase === 'TRAINING') {
        const hudState = sandbox.getHudState();
        combatHud.update(hudState, camera, frameDt);
        touchControls.update(hudState);
      }
    },
  });

  if (autoStart) {
    stateManager.setPhase(activeMode === 'training' ? 'TRAINING' : 'IN_MATCH');
    menuScreens.hideAll();
    combatHud.setVisible(true);
    touchControls.setCombatVisible(true);
  } else {
    stateManager.setPhase('MAIN_MENU');
    combatHud.setVisible(false);
    touchControls.setCombatVisible(false);
    menuScreens.showTitle();
  }

  loadingOverlay.hide();
  loop.start();

  window.addEventListener('beforeunload', () => {
    window.removeEventListener('keydown', handleGlobalEsc);
    window.removeEventListener('resize', handleResize);
    canvas.removeEventListener('pointerdown', handleCanvasTouchFullscreen);
    detachFullscreenSync();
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
    menuScreens.dispose();
    touchControls.dispose();
    switcher.dispose();
    clipInspector.dispose();
    combatHud.dispose();
    fpsHud.dispose();
    pwaPrompt.dispose();
    otaUpdater.dispose();
    loadingOverlay.dispose();
  });
}

void bootstrap();
