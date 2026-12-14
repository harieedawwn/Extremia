import { FIGHTER_MOVESETS } from '../animation/index.ts';
import type { CombatMode } from '../combat/index.ts';
import type { ArenaId, BotDifficulty, FighterId, MatchFormat } from '../core/game-state.ts';
import {
  FIGHTER_ROSTER,
  MVP_FIGHTER_IDS,
  SANDBOX_P2_IDS,
  type SandboxFighterId,
} from '../fighters/roster.ts';
import type { RenderResolutionMode } from '../render/index.ts';
import type { SfxPreviewKind } from '../audio/audio-engine.ts';
import { SFX_PACK_LABELS, parseSfxPack, type SfxPackId } from '../audio/sfx-packs.ts';

export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface GameSettings {
  masterVolume: number;
  resolutionMode: RenderResolutionMode;
  touchControlsMode: TouchControlsMode;
  debugOverlay: boolean;
  sfxPack: SfxPackId;
}

export interface SelectScreenState {
  mode: CombatMode;
  p1: FighterId;
  p2: SandboxFighterId;
  arena: ArenaId;
  matchFormat: MatchFormat;
  botDifficulty: BotDifficulty;
}

export interface MenuScreensCallbacks {
  onPlaySound?: (kind: 'click' | 'confirm') => void;
  onToggleFullscreen?: () => void;
  onRequestMobileFullscreen?: () => void;
  onSelectP1: (id: FighterId) => void;
  onSelectP2: (id: SandboxFighterId) => void;
  onSelectArena: (id: ArenaId) => void;
  onSelectFormat: (format: MatchFormat) => void;
  onSelectDifficulty: (diff: BotDifficulty) => void;
  onStartFight: (state: SelectScreenState) => void;
  onSettingsChange: (settings: GameSettings) => void;
  onPreviewSfx?: (kind: SfxPreviewKind) => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

const SETTINGS_STORAGE_KEY = 'extremia_settings_v1';

export function loadSavedSettings(forceDebugFromUrl: boolean): GameSettings {
  const defaults: GameSettings = {
    masterVolume: 0.85,
    resolutionMode: 'auto',
    touchControlsMode: 'auto',
    debugOverlay: forceDebugFromUrl,
    sfxPack: 'a',
  };
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      masterVolume:
        typeof parsed.masterVolume === 'number' && Number.isFinite(parsed.masterVolume)
          ? Math.max(0, Math.min(1, parsed.masterVolume))
          : defaults.masterVolume,
      resolutionMode:
        parsed.resolutionMode === 'auto' ||
        parsed.resolutionMode === '360p' ||
        parsed.resolutionMode === '270p'
          ? parsed.resolutionMode
          : defaults.resolutionMode,
      touchControlsMode:
        parsed.touchControlsMode === 'auto' ||
        parsed.touchControlsMode === 'on' ||
        parsed.touchControlsMode === 'off'
          ? parsed.touchControlsMode
          : defaults.touchControlsMode,
      debugOverlay: forceDebugFromUrl || parsed.debugOverlay === true,
      sfxPack: parseSfxPack(parsed.sfxPack, defaults.sfxPack),
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function hexToCss(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/**
 * Production UI Manager (Milestone 5):
 * - Title Screen (rendered over live orbiting 3D arena)
 * - Fighter & Arena Select Screen (P1, Opponent, Arena, Format, Bot Difficulty)
 * - Settings Modal (Master Volume, Render Resolution, Touch Controls, Debug Overlay, Controls Guide)
 * - Controls Guide Modal (PC + Mobile Touch bindings)
 * - Pause Menu (Resume, Restart, Controls, Settings, Main Menu)
 * Strictly 100% simple English, zero emojis, GPU-only transform/opacity animations.
 */
export class MenuScreens {
  private readonly root: HTMLDivElement;
  private readonly callbacks: MenuScreensCallbacks;

  private readonly titleEl: HTMLDivElement;
  private readonly selectEl: HTMLDivElement;
  private readonly pauseEl: HTMLDivElement;
  private readonly settingsEl: HTMLDivElement;
  private readonly controlsEl: HTMLDivElement;

  private readonly selectTitleEl: HTMLDivElement;
  private readonly p1Cards = new Map<FighterId, HTMLButtonElement>();
  private readonly p2Cards = new Map<SandboxFighterId, HTMLButtonElement>();
  private readonly arenaCards = new Map<ArenaId, HTMLButtonElement>();
  private readonly formatRowEl: HTMLDivElement;
  private readonly diffRowEl: HTMLDivElement;
  private readonly formatBtns = new Map<MatchFormat, HTMLButtonElement>();
  private readonly diffBtns = new Map<BotDifficulty, HTMLButtonElement>();

  private readonly volumeSlider: HTMLInputElement;
  private readonly volumeValueEl: HTMLSpanElement;
  private readonly resBtns = new Map<RenderResolutionMode, HTMLButtonElement>();
  private readonly touchBtns = new Map<TouchControlsMode, HTMLButtonElement>();
  private readonly debugBtns = new Map<boolean, HTMLButtonElement>();
  private readonly sfxPackBtns = new Map<SfxPackId, HTMLButtonElement>();

  private selectState: SelectScreenState;
  private settings: GameSettings;
  private settingsReturnTarget: 'title' | 'pause' = 'title';
  private controlsReturnTarget: 'settings' | 'pause' = 'settings';

  constructor(
    container: HTMLElement,
    initialSelect: SelectScreenState,
    initialSettings: GameSettings,
    callbacks: MenuScreensCallbacks,
  ) {
    this.selectState = { ...initialSelect };
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'menu-layer';

    // 1. Title Screen
    this.titleEl = this.buildTitleScreen();

    // 2. Fighter & Arena Select Screen
    const selectBuilt = this.buildSelectScreen();
    this.selectEl = selectBuilt.el;
    this.selectTitleEl = selectBuilt.titleEl;
    this.formatRowEl = selectBuilt.formatRowEl;
    this.diffRowEl = selectBuilt.diffRowEl;

    // 3. Pause Menu
    this.pauseEl = this.buildPauseMenu();

    // 4. Settings Modal
    const settingsBuilt = this.buildSettingsModal();
    this.settingsEl = settingsBuilt.el;
    this.volumeSlider = settingsBuilt.volumeSlider;
    this.volumeValueEl = settingsBuilt.volumeValueEl;

    // 5. Controls Guide Modal
    this.controlsEl = this.buildControlsModal();

    this.root.append(
      this.titleEl,
      this.selectEl,
      this.pauseEl,
      this.settingsEl,
      this.controlsEl,
    );
    container.appendChild(this.root);

    this.syncSelectUi();
    this.syncSettingsUi();
    this.hideAll();
  }

  public showTitle(): void {
    this.hideAll();
    this.titleEl.classList.remove('ui-screen--hidden');
  }

  public showSelect(mode: CombatMode): void {
    this.selectState.mode = mode;
    if (mode === 'vs_bot' && this.selectState.p2 === 'dummy') {
      const nextOpponent: FighterId = this.selectState.p1 === 'vex' ? 'kai' : 'vex';
      this.selectState.p2 = nextOpponent;
      this.callbacks.onSelectP2(nextOpponent);
    } else if (mode === 'training') {
      // Allow keeping current opponent or dummy
    }
    this.syncSelectUi();
    this.hideAll();
    this.selectEl.classList.remove('ui-screen--hidden');
  }

  public showPause(): void {
    this.hideAll();
    this.pauseEl.classList.remove('ui-screen--hidden');
  }

  public showSettings(returnTo: 'title' | 'pause'): void {
    this.settingsReturnTarget = returnTo;
    this.syncSettingsUi();
    this.hideAll();
    this.settingsEl.classList.remove('ui-screen--hidden');
  }

  public showControls(returnTo: 'settings' | 'pause'): void {
    this.controlsReturnTarget = returnTo;
    this.hideAll();
    this.controlsEl.classList.remove('ui-screen--hidden');
  }

  public hideAll(): void {
    this.titleEl.classList.add('ui-screen--hidden');
    this.selectEl.classList.add('ui-screen--hidden');
    this.pauseEl.classList.add('ui-screen--hidden');
    this.settingsEl.classList.add('ui-screen--hidden');
    this.controlsEl.classList.add('ui-screen--hidden');
  }

  public updateSelectState(partial: Partial<SelectScreenState>): void {
    this.selectState = { ...this.selectState, ...partial };
    this.syncSelectUi();
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.syncSettingsUi();
  }

  public isModalOpen(): boolean {
    return (
      !this.titleEl.classList.contains('ui-screen--hidden') ||
      !this.selectEl.classList.contains('ui-screen--hidden') ||
      !this.pauseEl.classList.contains('ui-screen--hidden') ||
      !this.settingsEl.classList.contains('ui-screen--hidden') ||
      !this.controlsEl.classList.contains('ui-screen--hidden')
    );
  }

  public dispose(): void {
    this.root.remove();
  }

  private buildTitleScreen(): HTMLDivElement {
    const screen = document.createElement('div');
    screen.className = 'ui-screen title-screen ui-screen--hidden';
    screen.dataset['screen'] = 'title';

    const fsBtn = this.makeFullscreenButton('title-fs-btn');
    screen.appendChild(fsBtn);

    const panel = document.createElement('div');
    panel.className = 'title-panel';

    const badge = document.createElement('div');
    badge.className = 'title-badge';
    badge.textContent = '3D CEL-SHADED 1V1 ARENA FIGHTER';

    const logo = document.createElement('h1');
    logo.className = 'title-logo';
    logo.textContent = 'EXTREMIA';

    const slash = document.createElement('div');
    slash.className = 'title-slash';

    const nav = document.createElement('div');
    nav.className = 'title-nav';

    const vsBotBtn = this.makeMenuButton('VS BOT', 'menu-btn--primary', () => {
      this.callbacks.onRequestMobileFullscreen?.();
      this.callbacks.onPlaySound?.('confirm');
      this.showSelect('vs_bot');
    });
    vsBotBtn.dataset['menuAction'] = 'vs_bot';

    const trainingBtn = this.makeMenuButton('TRAINING', '', () => {
      this.callbacks.onRequestMobileFullscreen?.();
      this.callbacks.onPlaySound?.('confirm');
      this.showSelect('training');
    });
    trainingBtn.dataset['menuAction'] = 'training';

    const settingsBtn = this.makeMenuButton('SETTINGS', '', () => {
      this.callbacks.onPlaySound?.('click');
      this.showSettings('title');
    });
    settingsBtn.dataset['menuAction'] = 'settings';

    nav.append(vsBotBtn, trainingBtn, settingsBtn);

    const footer = document.createElement('div');
    footer.className = 'title-footer';
    footer.textContent = 'V0.1.0 // 60HZ FIXED TIMESTEP // PC & MOBILE READY';

    panel.append(badge, logo, slash, nav, footer);
    screen.appendChild(panel);
    return screen;
  }

  private buildSelectScreen(): {
    el: HTMLDivElement;
    titleEl: HTMLDivElement;
    formatRowEl: HTMLDivElement;
    diffRowEl: HTMLDivElement;
  } {
    const screen = document.createElement('div');
    screen.className = 'ui-screen select-screen ui-screen--hidden';
    screen.dataset['screen'] = 'select';

    const card = document.createElement('div');
    card.className = 'select-panel';

    // Header
    const header = document.createElement('div');
    header.className = 'select-header';
    const titleEl = document.createElement('div');
    titleEl.className = 'select-title';
    titleEl.textContent = 'VS BOT // FIGHTER & ARENA SELECT';

    const headerActions = document.createElement('div');
    headerActions.className = 'select-header-actions';
    const selectFsBtn = this.makeFullscreenButton('');
    const backBtn = this.makeSmallButton('BACK', () => {
      this.callbacks.onPlaySound?.('click');
      this.showTitle();
    });
    backBtn.dataset['selectAction'] = 'back';
    headerActions.append(selectFsBtn, backBtn);
    header.append(titleEl, headerActions);

    // Body grid
    const grid = document.createElement('div');
    grid.className = 'select-grid';

    // P1 Column
    const p1Section = document.createElement('div');
    p1Section.className = 'select-section';
    const p1Label = document.createElement('div');
    p1Label.className = 'select-label';
    p1Label.textContent = 'SELECT P1 FIGHTER';
    const p1List = document.createElement('div');
    p1List.className = 'fighter-card-grid';

    for (const id of MVP_FIGHTER_IDS) {
      const spec = FIGHTER_ROSTER[id];
      const moveset = FIGHTER_MOVESETS[id];
      const moveCount = moveset.specials.length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fighter-card';
      btn.dataset['selectP1'] = id;

      const bar = document.createElement('span');
      bar.className = 'fighter-card-bar';
      bar.style.background = hexToCss(spec.accentColor);

      const name = document.createElement('span');
      name.className = 'fighter-card-name';
      name.textContent = spec.name;

      const meta = document.createElement('span');
      meta.className = 'fighter-card-meta';
      meta.textContent = `${spec.roleTag} // ${moveCount} SPECIALS`;

      btn.append(bar, name, meta);
      btn.addEventListener('click', () => {
        this.callbacks.onPlaySound?.('click');
        this.selectState.p1 = id;
        this.syncSelectUi();
        this.callbacks.onSelectP1(id);
      });
      this.p1Cards.set(id, btn);
      p1List.appendChild(btn);
    }
    p1Section.append(p1Label, p1List);

    // Opponent Column
    const p2Section = document.createElement('div');
    p2Section.className = 'select-section';
    const p2Label = document.createElement('div');
    p2Label.className = 'select-label';
    p2Label.textContent = 'SELECT OPPONENT';
    const p2List = document.createElement('div');
    p2List.className = 'fighter-card-grid fighter-card-grid--four';

    for (const id of SANDBOX_P2_IDS) {
      const spec = FIGHTER_ROSTER[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fighter-card';
      btn.dataset['selectP2'] = id;

      const bar = document.createElement('span');
      bar.className = 'fighter-card-bar';
      bar.style.background = hexToCss(spec.accentColor);

      const name = document.createElement('span');
      name.className = 'fighter-card-name';
      name.textContent = id === 'dummy' ? 'DUMMY' : spec.name;

      const meta = document.createElement('span');
      meta.className = 'fighter-card-meta';
      meta.textContent = id === 'dummy' ? 'PRACTICE TARGET' : spec.roleTag;

      btn.append(bar, name, meta);
      btn.addEventListener('click', () => {
        this.callbacks.onPlaySound?.('click');
        this.selectState.p2 = id;
        this.syncSelectUi();
        this.callbacks.onSelectP2(id);
      });
      this.p2Cards.set(id, btn);
      p2List.appendChild(btn);
    }
    p2Section.append(p2Label, p2List);

    // Arena & Match Options Row
    const bottomRow = document.createElement('div');
    bottomRow.className = 'select-options-row';

    // Arena
    const arenaGroup = document.createElement('div');
    arenaGroup.className = 'select-option-group';
    const arenaLabel = document.createElement('div');
    arenaLabel.className = 'select-label';
    arenaLabel.textContent = 'ARENA';
    const arenaBtnsRow = document.createElement('div');
    arenaBtnsRow.className = 'pill-group';
    for (const ar of [
      { id: 'city' as const, label: 'CITY' },
      { id: 'plains' as const, label: 'OPEN PLAINS' },
    ]) {
      const btn = this.makePillButton(ar.label, () => {
        this.callbacks.onPlaySound?.('click');
        this.selectState.arena = ar.id;
        this.syncSelectUi();
        this.callbacks.onSelectArena(ar.id);
      });
      btn.dataset['selectArena'] = ar.id;
      this.arenaCards.set(ar.id, btn);
      arenaBtnsRow.appendChild(btn);
    }
    arenaGroup.append(arenaLabel, arenaBtnsRow);

    // Format
    const formatRowEl = document.createElement('div');
    formatRowEl.className = 'select-option-group';
    const formatLabel = document.createElement('div');
    formatLabel.className = 'select-label';
    formatLabel.textContent = 'MATCH FORMAT';
    const formatBtnsRow = document.createElement('div');
    formatBtnsRow.className = 'pill-group';
    for (const f of ['bo3', 'bo1'] as const) {
      const btn = this.makePillButton(f.toUpperCase(), () => {
        this.callbacks.onPlaySound?.('click');
        this.selectState.matchFormat = f;
        this.syncSelectUi();
        this.callbacks.onSelectFormat(f);
      });
      btn.dataset['selectFormat'] = f;
      this.formatBtns.set(f, btn);
      formatBtnsRow.appendChild(btn);
    }
    formatRowEl.append(formatLabel, formatBtnsRow);

    // Difficulty
    const diffRowEl = document.createElement('div');
    diffRowEl.className = 'select-option-group';
    const diffLabel = document.createElement('div');
    diffLabel.className = 'select-label';
    diffLabel.textContent = 'BOT DIFFICULTY';
    const diffBtnsRow = document.createElement('div');
    diffBtnsRow.className = 'pill-group';
    for (const d of ['easy', 'normal', 'hard'] as const) {
      const btn = this.makePillButton(d.toUpperCase(), () => {
        this.callbacks.onPlaySound?.('click');
        this.selectState.botDifficulty = d;
        this.syncSelectUi();
        this.callbacks.onSelectDifficulty(d);
      });
      btn.dataset['selectDiff'] = d;
      this.diffBtns.set(d, btn);
      diffBtnsRow.appendChild(btn);
    }
    diffRowEl.append(diffLabel, diffBtnsRow);

    bottomRow.append(arenaGroup, formatRowEl, diffRowEl);

    // Fight CTA
    const footer = document.createElement('div');
    footer.className = 'select-footer';
    const fightBtn = this.makeMenuButton('FIGHT', 'menu-btn--primary select-fight-btn', () => {
      this.callbacks.onRequestMobileFullscreen?.();
      this.callbacks.onPlaySound?.('confirm');
      this.callbacks.onStartFight({ ...this.selectState });
    });
    fightBtn.dataset['selectAction'] = 'fight';
    footer.appendChild(fightBtn);

    grid.append(p1Section, p2Section);
    card.append(header, grid, bottomRow, footer);
    screen.appendChild(card);

    return { el: screen, titleEl, formatRowEl, diffRowEl };
  }

  private buildPauseMenu(): HTMLDivElement {
    const screen = document.createElement('div');
    screen.className = 'ui-screen modal-backdrop ui-screen--hidden';
    screen.dataset['screen'] = 'pause';

    const panel = document.createElement('div');
    panel.className = 'modal-panel modal-panel--compact';

    const title = document.createElement('div');
    title.className = 'modal-title';
    title.textContent = 'PAUSED';

    const actions = document.createElement('div');
    actions.className = 'modal-stack';

    const resumeBtn = this.makeMenuButton('RESUME', 'menu-btn--primary', () => {
      this.callbacks.onPlaySound?.('confirm');
      this.callbacks.onResume();
    });
    resumeBtn.dataset['pauseAction'] = 'resume';

    const restartBtn = this.makeMenuButton('RESTART', '', () => {
      this.callbacks.onPlaySound?.('confirm');
      this.callbacks.onRestart();
    });
    restartBtn.dataset['pauseAction'] = 'restart';

    const controlsBtn = this.makeMenuButton('CONTROLS', '', () => {
      this.callbacks.onPlaySound?.('click');
      this.showControls('pause');
    });
    controlsBtn.dataset['pauseAction'] = 'controls';

    const settingsBtn = this.makeMenuButton('SETTINGS', '', () => {
      this.callbacks.onPlaySound?.('click');
      this.showSettings('pause');
    });
    settingsBtn.dataset['pauseAction'] = 'settings';

    const mainMenuBtn = this.makeMenuButton('MAIN MENU', 'menu-btn--danger', () => {
      this.callbacks.onPlaySound?.('click');
      this.callbacks.onMainMenu();
    });
    mainMenuBtn.dataset['pauseAction'] = 'main_menu';

    actions.append(resumeBtn, restartBtn, controlsBtn, settingsBtn, mainMenuBtn);
    panel.append(title, actions);
    screen.appendChild(panel);
    return screen;
  }

  private buildSettingsModal(): {
    el: HTMLDivElement;
    volumeSlider: HTMLInputElement;
    volumeValueEl: HTMLSpanElement;
  } {
    const screen = document.createElement('div');
    screen.className = 'ui-screen modal-backdrop ui-screen--hidden';
    screen.dataset['screen'] = 'settings';

    const panel = document.createElement('div');
    panel.className = 'modal-panel';

    const header = document.createElement('div');
    header.className = 'select-header';
    const title = document.createElement('div');
    title.className = 'modal-title';
    title.textContent = 'SETTINGS';
    const closeBtn = this.makeSmallButton('DONE', () => {
      this.callbacks.onPlaySound?.('click');
      if (this.settingsReturnTarget === 'pause') {
        this.showPause();
      } else {
        this.showTitle();
      }
    });
    closeBtn.dataset['settingsAction'] = 'done';
    header.append(title, closeBtn);

    const rows = document.createElement('div');
    rows.className = 'settings-list';

    // Master Volume
    const volRow = document.createElement('div');
    volRow.className = 'settings-row';
    const volLabel = document.createElement('div');
    volLabel.className = 'settings-label';
    volLabel.textContent = 'MASTER VOLUME';
    const volControl = document.createElement('div');
    volControl.className = 'settings-slider-wrap';
    const volumeSlider = document.createElement('input');
    volumeSlider.type = 'range';
    volumeSlider.min = '0';
    volumeSlider.max = '100';
    volumeSlider.step = '5';
    volumeSlider.className = 'settings-slider';
    volumeSlider.setAttribute('aria-label', 'Master Volume');
    const volumeValueEl = document.createElement('span');
    volumeValueEl.className = 'settings-value';
    volumeSlider.addEventListener('input', () => {
      const pct = Number(volumeSlider.value);
      this.settings = { ...this.settings, masterVolume: pct / 100 };
      volumeValueEl.textContent = `${pct}%`;
      this.commitSettings();
    });
    volControl.append(volumeSlider, volumeValueEl);
    volRow.append(volLabel, volControl);

    // Render Resolution
    const resRow = document.createElement('div');
    resRow.className = 'settings-row';
    const resLabel = document.createElement('div');
    resLabel.className = 'settings-label';
    resLabel.textContent = 'RENDER RESOLUTION';
    const resGroup = document.createElement('div');
    resGroup.className = 'pill-group';
    for (const mode of [
      { id: 'auto' as const, label: 'AUTO' },
      { id: '360p' as const, label: '360P' },
      { id: '270p' as const, label: '270P' },
    ]) {
      const btn = this.makePillButton(mode.label, () => {
        this.callbacks.onPlaySound?.('click');
        this.settings = { ...this.settings, resolutionMode: mode.id };
        this.syncSettingsUi();
        this.commitSettings();
      });
      btn.dataset['settingRes'] = mode.id;
      this.resBtns.set(mode.id, btn);
      resGroup.appendChild(btn);
    }
    resRow.append(resLabel, resGroup);

    // Touch Controls
    const touchRow = document.createElement('div');
    touchRow.className = 'settings-row';
    const touchLabel = document.createElement('div');
    touchLabel.className = 'settings-label';
    touchLabel.textContent = 'TOUCH CONTROLS';
    const touchGroup = document.createElement('div');
    touchGroup.className = 'pill-group';
    for (const mode of [
      { id: 'auto' as const, label: 'AUTO' },
      { id: 'on' as const, label: 'ON' },
      { id: 'off' as const, label: 'OFF' },
    ]) {
      const btn = this.makePillButton(mode.label, () => {
        this.callbacks.onPlaySound?.('click');
        this.settings = { ...this.settings, touchControlsMode: mode.id };
        this.syncSettingsUi();
        this.commitSettings();
      });
      btn.dataset['settingTouch'] = mode.id;
      this.touchBtns.set(mode.id, btn);
      touchGroup.appendChild(btn);
    }
    touchRow.append(touchLabel, touchGroup);

    // Debug Overlay
    const debugRow = document.createElement('div');
    debugRow.className = 'settings-row';
    const debugLabel = document.createElement('div');
    debugLabel.className = 'settings-label';
    debugLabel.textContent = 'DEBUG OVERLAY';
    const debugGroup = document.createElement('div');
    debugGroup.className = 'pill-group';
    for (const flag of [
      { val: false, label: 'OFF' },
      { val: true, label: 'ON' },
    ]) {
      const btn = this.makePillButton(flag.label, () => {
        this.callbacks.onPlaySound?.('click');
        this.settings = { ...this.settings, debugOverlay: flag.val };
        this.syncSettingsUi();
        this.commitSettings();
      });
      btn.dataset['settingDebug'] = flag.val ? 'on' : 'off';
      this.debugBtns.set(flag.val, btn);
      debugGroup.appendChild(btn);
    }
    debugRow.append(debugLabel, debugGroup);

    // SFX Pack A/B audition switcher
    const sfxRow = document.createElement('div');
    sfxRow.className = 'settings-row';
    const sfxLabel = document.createElement('div');
    sfxLabel.className = 'settings-label';
    sfxLabel.textContent = 'SFX PACK';
    const sfxGroup = document.createElement('div');
    sfxGroup.className = 'pill-group';
    for (const pack of ['a', 'b'] as const) {
      const btn = this.makePillButton(SFX_PACK_LABELS[pack], () => {
        this.settings = { ...this.settings, sfxPack: pack };
        this.syncSettingsUi();
        this.commitSettings();
        this.callbacks.onPreviewSfx?.('punch');
      });
      btn.dataset['settingSfxPack'] = pack;
      this.sfxPackBtns.set(pack, btn);
      sfxGroup.appendChild(btn);
    }
    sfxRow.append(sfxLabel, sfxGroup);

    const previewRow = document.createElement('div');
    previewRow.className = 'settings-row';
    const previewLabel = document.createElement('div');
    previewLabel.className = 'settings-label';
    previewLabel.textContent = 'PREVIEW SFX';
    const previewGroup = document.createElement('div');
    previewGroup.className = 'pill-group pill-group--wrap';
    for (const item of [
      { kind: 'punch', label: 'PUNCH' },
      { kind: 'heavy', label: 'HEAVY' },
      { kind: 'whoosh', label: 'WHOOSH' },
      { kind: 'parry', label: 'PARRY' },
      { kind: 'black_flash', label: 'BLACK FLASH' },
    ] as const) {
      const btn = this.makeSmallButton(item.label, () => {
        this.callbacks.onPreviewSfx?.(item.kind);
      });
      btn.dataset['sfxPreview'] = item.kind;
      previewGroup.appendChild(btn);
    }
    previewRow.append(previewLabel, previewGroup);

    // Controls Guide Shortcut
    const guideRow = document.createElement('div');
    guideRow.className = 'settings-row';
    const guideLabel = document.createElement('div');
    guideLabel.className = 'settings-label';
    guideLabel.textContent = 'CONTROLS GUIDE';
    const guideBtn = this.makeSmallButton('VIEW CONTROLS', () => {
      this.callbacks.onPlaySound?.('click');
      this.showControls('settings');
    });
    guideBtn.dataset['settingsAction'] = 'controls';
    guideRow.append(guideLabel, guideBtn);

    rows.append(volRow, sfxRow, previewRow, resRow, touchRow, debugRow, guideRow);
    panel.append(header, rows);
    screen.appendChild(panel);

    return { el: screen, volumeSlider, volumeValueEl };
  }

  private buildControlsModal(): HTMLDivElement {
    const screen = document.createElement('div');
    screen.className = 'ui-screen modal-backdrop ui-screen--hidden';
    screen.dataset['screen'] = 'controls';

    const panel = document.createElement('div');
    panel.className = 'modal-panel';

    const header = document.createElement('div');
    header.className = 'select-header';
    const title = document.createElement('div');
    title.className = 'modal-title';
    title.textContent = 'CONTROLS GUIDE';
    const backBtn = this.makeSmallButton('BACK', () => {
      this.callbacks.onPlaySound?.('click');
      if (this.controlsReturnTarget === 'pause') {
        this.showPause();
      } else {
        this.showSettings(this.settingsReturnTarget);
      }
    });
    backBtn.dataset['controlsAction'] = 'back';
    header.append(title, backBtn);

    const grid = document.createElement('div');
    grid.className = 'controls-guide-grid';

    const pcBindings: readonly [string, string][] = [
      ['W A S D', 'Move & Sprint'],
      ['J', 'Light Attack (M1 x4 Chain)'],
      ['HOLD SPACE + J (HIT 4)', 'Uppercut Launcher'],
      ['K', 'Heavy / Guard Break'],
      ['F or P', 'Hold Block / Tap Perfect Parry'],
      ['SPACE', 'Flash Dash / Evasive Cancel'],
      ['1 - 5', 'Elemental Specials'],
      ['R', 'Awakening / Ultimate (100%)'],
      ['Q', 'Toggle Camera Lock-On'],
      ['MOUSE DRAG / ARROWS', 'Orbit Camera'],
      ['ESC', 'Pause Menu'],
    ];

    const pcCol = document.createElement('div');
    pcCol.className = 'controls-col';
    const pcHeading = document.createElement('div');
    pcHeading.className = 'select-label';
    pcHeading.textContent = 'PC KEYBOARD';
    pcCol.appendChild(pcHeading);
    for (const [key, desc] of pcBindings) {
      const row = document.createElement('div');
      row.className = 'controls-row';
      const k = document.createElement('span');
      k.className = 'controls-key';
      k.textContent = key;
      const d = document.createElement('span');
      d.className = 'controls-desc';
      d.textContent = desc;
      row.append(k, d);
      pcCol.appendChild(row);
    }

    const mobileBindings: readonly [string, string][] = [
      ['LEFT JOYSTICK', 'Move & Outer Ring Sprint'],
      ['LOCK BUTTON', 'Toggle Camera Lock-On'],
      ['UPPER SCREEN DRAG', 'Orbit Camera'],
      ['M1 / HVY', 'Light Chain / Guard Break'],
      ['BLK', 'Hold Block / Tap Perfect Parry'],
      ['DSH', 'Flash Dash / Evasive Cancel'],
      ['S1 - S5', 'Dynamic Fighter Specials'],
      ['AWK', 'Awakening (Pulses at 100%)'],
    ];

    const mobCol = document.createElement('div');
    mobCol.className = 'controls-col';
    const mobHeading = document.createElement('div');
    mobHeading.className = 'select-label';
    mobHeading.textContent = 'MOBILE TOUCH';
    mobCol.appendChild(mobHeading);
    for (const [key, desc] of mobileBindings) {
      const row = document.createElement('div');
      row.className = 'controls-row';
      const k = document.createElement('span');
      k.className = 'controls-key';
      k.textContent = key;
      const d = document.createElement('span');
      d.className = 'controls-desc';
      d.textContent = desc;
      row.append(k, d);
      mobCol.appendChild(row);
    }

    grid.append(pcCol, mobCol);
    panel.append(header, grid);
    screen.appendChild(panel);
    return screen;
  }

  private syncSelectUi(): void {
    this.selectTitleEl.textContent =
      this.selectState.mode === 'vs_bot'
        ? 'VS BOT // FIGHTER & ARENA SELECT'
        : 'TRAINING // FIGHTER & ARENA SELECT';

    for (const [id, btn] of this.p1Cards) {
      btn.classList.toggle('fighter-card--active', id === this.selectState.p1);
    }
    for (const [id, btn] of this.p2Cards) {
      btn.classList.toggle('fighter-card--active', id === this.selectState.p2);
    }
    for (const [id, btn] of this.arenaCards) {
      btn.classList.toggle('pill-btn--active', id === this.selectState.arena);
    }
    for (const [id, btn] of this.formatBtns) {
      btn.classList.toggle('pill-btn--active', id === this.selectState.matchFormat);
    }
    for (const [id, btn] of this.diffBtns) {
      btn.classList.toggle('pill-btn--active', id === this.selectState.botDifficulty);
    }

    const isVsBot = this.selectState.mode === 'vs_bot';
    this.formatRowEl.classList.toggle('select-option-group--hidden', !isVsBot);
    this.diffRowEl.classList.toggle('select-option-group--hidden', !isVsBot);
  }

  private syncSettingsUi(): void {
    const pct = Math.round(this.settings.masterVolume * 100);
    this.volumeSlider.value = String(pct);
    this.volumeValueEl.textContent = `${pct}%`;

    for (const [mode, btn] of this.resBtns) {
      btn.classList.toggle('pill-btn--active', mode === this.settings.resolutionMode);
    }
    for (const [mode, btn] of this.touchBtns) {
      btn.classList.toggle('pill-btn--active', mode === this.settings.touchControlsMode);
    }
    for (const [pack, btn] of this.sfxPackBtns) {
      btn.classList.toggle('pill-btn--active', pack === this.settings.sfxPack);
    }
    for (const [flag, btn] of this.debugBtns) {
      btn.classList.toggle('pill-btn--active', flag === this.settings.debugOverlay);
    }
  }

  private commitSettings(): void {
    saveSettings(this.settings);
    this.callbacks.onSettingsChange({ ...this.settings });
  }

  private makeMenuButton(label: string, extraClass: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = extraClass ? `menu-btn ${extraClass}` : 'menu-btn';
    btn.textContent = label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.blur();
      onClick();
    });
    return btn;
  }

  private makeSmallButton(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ui-small-btn';
    btn.textContent = label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.blur();
      onClick();
    });
    return btn;
  }

  private makePillButton(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill-btn';
    btn.textContent = label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.blur();
      onClick();
    });
    return btn;
  }

  private makeFullscreenButton(extraClass: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = extraClass ? `ui-fs-btn ${extraClass}` : 'ui-fs-btn';
    btn.dataset['hudAction'] = 'fullscreen';
    btn.setAttribute('aria-label', 'Toggle Fullscreen');
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">' +
      '<path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" />' +
      '</svg>' +
      '<span>FS</span>';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.blur();
      this.callbacks.onPlaySound?.('click');
      this.callbacks.onToggleFullscreen?.();
    });
    return btn;
  }
}
