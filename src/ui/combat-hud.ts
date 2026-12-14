import * as THREE from 'three';
import type { DamageEvent, SandboxHudState } from '../combat/sandbox-combat.ts';
import type { TrainingDummyMode } from '../combat/bot-ai.ts';
import type { SfxPackId } from '../audio/sfx-packs.ts';

interface FloatingDamageEntry {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  age: number;
  duration: number;
}

export interface CombatHudCallbacks {
  onRematch: () => void;
  onSwitchMode: () => void;
  onPause?: () => void;
  onToggleFullscreen?: () => void;
  /** Training Mode quick toggles. */
  onSetDummyMode?: (mode: TrainingDummyMode) => void;
  onSetSfxPack?: (pack: SfxPackId) => void;
}

/**
 * Clean 100% English, zero-emoji Combat HUD:
 * - P1 & P2 HP, Guard, and Awakening bars (scaleX transform only, zero layout thrash)
 * - Top-center SVG Pause & Fullscreen buttons + Round win pips (BO3 / BO1) & Round/KO/Match Over center banner
 * - Lock-on indicator, Evasive cooldown, combo counter, optional debug clip readout, floating damage popups
 */
export class CombatHud {
  private readonly root: HTMLDivElement;
  private readonly p1NameEl: HTMLSpanElement;
  private readonly p2NameEl: HTMLSpanElement;
  private readonly arenaPillEl: HTMLDivElement;
  private readonly fsBtnEl: HTMLButtonElement;
  private readonly p1FillEl: HTMLDivElement;
  private readonly p2FillEl: HTMLDivElement;
  private readonly p1GuardFillEl: HTMLDivElement;
  private readonly p2GuardFillEl: HTMLDivElement;
  private readonly p1AwkFillEl: HTMLDivElement;
  private readonly p2AwkFillEl: HTMLDivElement;
  private readonly p1HpTextEl: HTMLSpanElement;
  private readonly p2HpTextEl: HTMLSpanElement;
  private readonly p1PipsEl: HTMLDivElement;
  private readonly p2PipsEl: HTMLDivElement;
  private readonly lockBadgeEl: HTMLDivElement;
  private readonly evasiveBadgeEl: HTMLDivElement;
  private readonly comboBadgeEl: HTMLDivElement;
  private readonly stateReadoutEl: HTMLDivElement;
  private readonly controlsBarEl: HTMLDivElement;
  private readonly movesLineEl: HTMLSpanElement;
  private readonly bannerEl: HTMLDivElement;
  private readonly bannerTitleEl: HTMLDivElement;
  private readonly bannerActionsEl: HTMLDivElement;
  private readonly switchModeBtn: HTMLButtonElement;
  private readonly damageLayerEl: HTMLDivElement;
  private readonly trainingStripEl: HTMLDivElement;
  private readonly dummyBtns = new Map<TrainingDummyMode, HTMLButtonElement>();
  private readonly sfxBtns = new Map<SfxPackId, HTMLButtonElement>();
  private sfxPack: SfxPackId = 'a';
  private lastTrainingKey = '';

  private lastMovesKey = '';
  private lastPipsKey = '';
  private readonly damageEntries: FloatingDamageEntry[] = [];
  private readonly projVec = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks?: CombatHudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'combat-hud';

    // Top-center fighter HP / Guard / Awakening bars
    const topBar = document.createElement('div');
    topBar.className = 'combat-top-bar';

    const p1Block = document.createElement('div');
    p1Block.className = 'hp-block hp-block--p1';
    const p1Header = document.createElement('div');
    p1Header.className = 'hp-header';
    this.p1NameEl = document.createElement('span');
    this.p1NameEl.className = 'hp-name';
    this.p1NameEl.textContent = 'P1 // KAI';
    this.p1HpTextEl = document.createElement('span');
    this.p1HpTextEl.className = 'hp-value';
    this.p1HpTextEl.textContent = '100 / 100';
    p1Header.append(this.p1NameEl, this.p1HpTextEl);

    const p1Track = document.createElement('div');
    p1Track.className = 'hp-track';
    this.p1FillEl = document.createElement('div');
    this.p1FillEl.className = 'hp-fill hp-fill--p1';
    p1Track.appendChild(this.p1FillEl);

    const p1SubMeters = document.createElement('div');
    p1SubMeters.className = 'sub-meters';
    const p1GuardTrack = document.createElement('div');
    p1GuardTrack.className = 'sub-track';
    this.p1GuardFillEl = document.createElement('div');
    this.p1GuardFillEl.className = 'sub-fill sub-fill--guard';
    p1GuardTrack.appendChild(this.p1GuardFillEl);

    const p1AwkTrack = document.createElement('div');
    p1AwkTrack.className = 'sub-track';
    this.p1AwkFillEl = document.createElement('div');
    this.p1AwkFillEl.className = 'sub-fill sub-fill--awk';
    p1AwkTrack.appendChild(this.p1AwkFillEl);
    p1SubMeters.append(p1GuardTrack, p1AwkTrack);

    this.p1PipsEl = document.createElement('div');
    this.p1PipsEl.className = 'round-pips';
    p1Block.append(p1Header, p1Track, p1SubMeters, this.p1PipsEl);

    // Center column: Arena/Round pill + crisp SVG Pause & Fullscreen buttons
    const centerCol = document.createElement('div');
    centerCol.className = 'combat-center-col';

    this.arenaPillEl = document.createElement('div');
    this.arenaPillEl.className = 'vs-pill';
    this.arenaPillEl.textContent = 'CITY';

    const centerBtns = document.createElement('div');
    centerBtns.className = 'hud-center-btns';

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'hud-pause-btn';
    pauseBtn.setAttribute('aria-label', 'Pause Match');
    pauseBtn.dataset['hudAction'] = 'pause';
    pauseBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">' +
      '<rect x="5" y="4" width="5" height="16" fill="currentColor" />' +
      '<rect x="14" y="4" width="5" height="16" fill="currentColor" />' +
      '</svg>';
    pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      pauseBtn.blur();
      callbacks?.onPause?.();
    });

    this.fsBtnEl = document.createElement('button');
    this.fsBtnEl.type = 'button';
    this.fsBtnEl.className = 'hud-pause-btn hud-fs-btn';
    this.fsBtnEl.setAttribute('aria-label', 'Toggle Fullscreen');
    this.fsBtnEl.dataset['hudAction'] = 'fullscreen';
    this.fsBtnEl.innerHTML =
      '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">' +
      '<path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" />' +
      '</svg>' +
      '<span class="hud-fs-text">FS</span>';
    this.fsBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.fsBtnEl.blur();
      callbacks?.onToggleFullscreen?.();
    });

    centerBtns.append(pauseBtn, this.fsBtnEl);
    centerCol.append(this.arenaPillEl, centerBtns);

    // Training Mode quick toggles: Dummy stance + SFX pack audition
    this.trainingStripEl = document.createElement('div');
    this.trainingStripEl.className = 'training-strip';
    const makeGroup = (label: string): HTMLDivElement => {
      const g = document.createElement('div');
      g.className = 'training-group';
      const l = document.createElement('span');
      l.className = 'training-label';
      l.textContent = label;
      g.appendChild(l);
      return g;
    };
    const makeToggle = (text: string, onClick: () => void): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'training-pill';
      b.textContent = text;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        b.blur();
        onClick();
      });
      return b;
    };
    const dummyGroup = makeGroup('DUMMY');
    for (const mode of ['stand', 'block', 'counter'] as const) {
      const b = makeToggle(mode.toUpperCase(), () => callbacks?.onSetDummyMode?.(mode));
      b.dataset['dummyMode'] = mode;
      this.dummyBtns.set(mode, b);
      dummyGroup.appendChild(b);
    }
    const sfxGroup = makeGroup('SFX');
    for (const pack of ['a', 'b'] as const) {
      const b = makeToggle(pack.toUpperCase(), () => {
        this.setSfxPack(pack);
        callbacks?.onSetSfxPack?.(pack);
      });
      b.dataset['sfxPack'] = pack;
      this.sfxBtns.set(pack, b);
      sfxGroup.appendChild(b);
    }
    this.trainingStripEl.append(dummyGroup, sfxGroup);

    const p2Block = document.createElement('div');
    p2Block.className = 'hp-block hp-block--p2';
    const p2Header = document.createElement('div');
    p2Header.className = 'hp-header';
    this.p2NameEl = document.createElement('span');
    this.p2NameEl.className = 'hp-name';
    this.p2NameEl.textContent = 'P2 // TRAINING DUMMY';
    this.p2HpTextEl = document.createElement('span');
    this.p2HpTextEl.className = 'hp-value';
    this.p2HpTextEl.textContent = '100 / 100';
    p2Header.append(this.p2NameEl, this.p2HpTextEl);

    const p2Track = document.createElement('div');
    p2Track.className = 'hp-track';
    this.p2FillEl = document.createElement('div');
    this.p2FillEl.className = 'hp-fill hp-fill--p2';
    p2Track.appendChild(this.p2FillEl);

    const p2SubMeters = document.createElement('div');
    p2SubMeters.className = 'sub-meters';
    const p2GuardTrack = document.createElement('div');
    p2GuardTrack.className = 'sub-track';
    this.p2GuardFillEl = document.createElement('div');
    this.p2GuardFillEl.className = 'sub-fill sub-fill--guard';
    p2GuardTrack.appendChild(this.p2GuardFillEl);

    const p2AwkTrack = document.createElement('div');
    p2AwkTrack.className = 'sub-track';
    this.p2AwkFillEl = document.createElement('div');
    this.p2AwkFillEl.className = 'sub-fill sub-fill--awk';
    p2AwkTrack.appendChild(this.p2AwkFillEl);
    p2SubMeters.append(p2GuardTrack, p2AwkTrack);

    this.p2PipsEl = document.createElement('div');
    this.p2PipsEl.className = 'round-pips round-pips--right';
    p2Block.append(p2Header, p2Track, p2SubMeters, this.p2PipsEl);

    topBar.append(p1Block, centerCol, p2Block);

    // Status strip (Lock-on + Evasive CD + Combo + optional debug Clip readout)
    const statusStrip = document.createElement('div');
    statusStrip.className = 'combat-status-strip';

    this.lockBadgeEl = document.createElement('div');
    this.lockBadgeEl.className = 'status-badge status-badge--lock';
    this.lockBadgeEl.textContent = 'LOCK-ON: OFF';

    this.evasiveBadgeEl = document.createElement('div');
    this.evasiveBadgeEl.className = 'status-badge status-badge--evasive';
    this.evasiveBadgeEl.textContent = 'EVASIVE: READY';

    this.comboBadgeEl = document.createElement('div');
    this.comboBadgeEl.className = 'status-badge status-badge--combo status-badge--hidden';
    this.comboBadgeEl.textContent = '0 HIT';

    this.stateReadoutEl = document.createElement('div');
    this.stateReadoutEl.className = 'status-badge status-badge--clip ui-hidden';
    this.stateReadoutEl.textContent = 'CLIP: Idle [0f]';

    statusStrip.append(
      this.lockBadgeEl,
      this.evasiveBadgeEl,
      this.comboBadgeEl,
      this.stateReadoutEl,
    );

    // Center Round / KO / Match Over Banner
    this.bannerEl = document.createElement('div');
    this.bannerEl.className = 'round-banner round-banner--hidden';
    this.bannerTitleEl = document.createElement('div');
    this.bannerTitleEl.className = 'round-banner-title';
    this.bannerActionsEl = document.createElement('div');
    this.bannerActionsEl.className = 'round-banner-actions round-banner-actions--hidden';

    const rematchBtn = document.createElement('button');
    rematchBtn.type = 'button';
    rematchBtn.className = 'banner-btn banner-btn--primary';
    rematchBtn.textContent = 'REMATCH';
    rematchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      rematchBtn.blur();
      callbacks?.onRematch();
    });

    this.switchModeBtn = document.createElement('button');
    this.switchModeBtn.type = 'button';
    this.switchModeBtn.className = 'banner-btn';
    this.switchModeBtn.textContent = 'MAIN MENU';
    this.switchModeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.switchModeBtn.blur();
      callbacks?.onSwitchMode();
    });

    this.bannerActionsEl.append(rematchBtn, this.switchModeBtn);
    this.bannerEl.append(this.bannerTitleEl, this.bannerActionsEl);

    // Bottom-left PC controls bar
    this.controlsBarEl = document.createElement('div');
    this.controlsBarEl.className = 'controls-legend';
    this.controlsBarEl.textContent =
      'WASD MOVE | J M1 x4 (HOLD SPACE: UPPERCUT) | K HEAVY | F/P PARRY-BLOCK | SPACE DASH/EVASIVE | Q LOCK-ON | R AWAKENING | ESC PAUSE';
    this.movesLineEl = document.createElement('span');
    this.movesLineEl.className = 'controls-legend-moves';
    this.controlsBarEl.appendChild(this.movesLineEl);

    this.damageLayerEl = document.createElement('div');
    this.damageLayerEl.className = 'damage-layer';

    this.root.append(
      topBar,
      statusStrip,
      this.trainingStripEl,
      this.bannerEl,
      this.controlsBarEl,
      this.damageLayerEl,
    );
    container.appendChild(this.root);
  }

  public setVisible(visible: boolean): void {
    this.root.classList.toggle('ui-hidden', !visible);
  }

  public setTouchMode(touchActive: boolean): void {
    this.controlsBarEl.classList.toggle('ui-hidden', touchActive);
  }

  public setDebugVisible(visible: boolean): void {
    this.stateReadoutEl.classList.toggle('ui-hidden', !visible);
  }

  public setFullscreenActive(active: boolean): void {
    this.fsBtnEl.classList.toggle('hud-pause-btn--active', active);
  }

  public spawnDamageNumber(ev: DamageEvent): void {
    const el = document.createElement('div');
    el.className = ev.isHeavy ? 'damage-number damage-number--heavy' : 'damage-number';
    el.textContent = ev.label ?? `-${ev.amount}`;
    this.damageLayerEl.appendChild(el);

    this.damageEntries.push({
      el,
      worldPos: ev.worldPos.clone(),
      age: 0,
      duration: 0.78,
    });
  }

  /** Highlights the active SFX pack on the Training quick-switch pill. */
  public setSfxPack(pack: SfxPackId): void {
    this.sfxPack = pack;
    this.lastTrainingKey = '';
  }

  private syncTrainingStrip(state: SandboxHudState): void {
    const isTraining = state.mode === 'training';
    const key = `${isTraining}|${state.training.dummyMode}|${this.sfxPack}`;
    if (key === this.lastTrainingKey) return;
    this.lastTrainingKey = key;
    this.trainingStripEl.classList.toggle('training-strip--hidden', !isTraining);
    for (const [mode, b] of this.dummyBtns) {
      b.classList.toggle('training-pill--active', mode === state.training.dummyMode);
    }
    for (const [pack, b] of this.sfxBtns) {
      b.classList.toggle('training-pill--active', pack === this.sfxPack);
    }
  }

  public update(state: SandboxHudState, camera: THREE.Camera, dtSec: number): void {
    this.syncTrainingStrip(state);
    const p1Ratio = Math.max(0, Math.min(state.p1Hp / Math.max(state.maxHp, 1), 1));
    const p2Ratio = Math.max(0, Math.min(state.p2Hp / Math.max(state.maxHp, 1), 1));
    const p1GuardRatio = Math.max(0, Math.min(state.p1Guard / Math.max(state.maxGuard, 1), 1));
    const p2GuardRatio = Math.max(0, Math.min(state.p2Guard / Math.max(state.maxGuard, 1), 1));
    const p1AwkRatio = Math.max(0, Math.min(state.p1Awakening / 100, 1));
    const p2AwkRatio = Math.max(0, Math.min(state.p2Awakening / 100, 1));

    this.p1NameEl.textContent = `P1 // ${state.p1Name}`;
    this.p2NameEl.textContent =
      state.mode === 'vs_bot'
        ? `BOT (${state.botDifficulty.toUpperCase()}) // ${state.p2Name}`
        : `P2 // ${state.p2Name}`;
    this.arenaPillEl.textContent =
      state.mode === 'vs_bot' ? `R${state.roundNumber} ${state.matchFormat.toUpperCase()}` : state.arenaName;

    this.p1FillEl.style.transform = `scaleX(${p1Ratio.toFixed(4)})`;
    this.p2FillEl.style.transform = `scaleX(${p2Ratio.toFixed(4)})`;
    this.p1GuardFillEl.style.transform = `scaleX(${p1GuardRatio.toFixed(4)})`;
    this.p2GuardFillEl.style.transform = `scaleX(${p2GuardRatio.toFixed(4)})`;
    this.p1AwkFillEl.style.transform = `scaleX(${p1AwkRatio.toFixed(4)})`;
    this.p2AwkFillEl.style.transform = `scaleX(${p2AwkRatio.toFixed(4)})`;
    this.p1AwkFillEl.classList.toggle('sub-fill--awk-ready', state.p1Awakening >= 100 || state.p1Awakened);
    this.p2AwkFillEl.classList.toggle('sub-fill--awk-ready', state.p2Awakening >= 100 || state.p2Awakened);

    this.p1HpTextEl.textContent = `${state.p1Hp} / ${state.maxHp}`;
    this.p2HpTextEl.textContent = `${state.p2Hp} / ${state.maxHp}`;

    // Round win pips (only shown in VS Bot mode)
    const pipsKey = `${state.mode}:${state.roundsToWin}:${state.p1RoundsWon}:${state.p2RoundsWon}`;
    if (pipsKey !== this.lastPipsKey) {
      this.lastPipsKey = pipsKey;
      this.renderPips(this.p1PipsEl, state.mode === 'vs_bot' ? state.roundsToWin : 0, state.p1RoundsWon);
      this.renderPips(this.p2PipsEl, state.mode === 'vs_bot' ? state.roundsToWin : 0, state.p2RoundsWon);
    }

    this.lockBadgeEl.textContent = state.lockedOn ? 'LOCK-ON: ACTIVE' : 'LOCK-ON: OFF';
    this.lockBadgeEl.classList.toggle('status-badge--active', state.lockedOn);

    if (state.p1EvasiveCd > 0.05) {
      this.evasiveBadgeEl.textContent = `EVASIVE: ${Math.ceil(state.p1EvasiveCd)}S`;
      this.evasiveBadgeEl.classList.remove('status-badge--active');
    } else {
      this.evasiveBadgeEl.textContent = 'EVASIVE: READY';
      this.evasiveBadgeEl.classList.add('status-badge--active');
    }

    if (state.comboCount > 0) {
      this.comboBadgeEl.textContent = `${state.comboCount} HIT COMBO`;
      this.comboBadgeEl.classList.remove('status-badge--hidden');
    } else {
      this.comboBadgeEl.classList.add('status-badge--hidden');
    }

    // Moveset + live cooldowns readout
    const cdSig = state.p1SpecialCds.map((c) => Math.ceil(c)).join(',');
    const awkTag = state.p1Awakened ? 'ACTIVE' : state.p1Awakening >= 100 ? 'READY' : `${state.p1Awakening}%`;
    const movesKey = `${state.p1Moveset ? state.p1Moveset.awakening : 'none'}|${cdSig}|${awkTag}`;
    if (movesKey !== this.lastMovesKey) {
      this.lastMovesKey = movesKey;
      this.movesLineEl.textContent = state.p1Moveset
        ? [
            ...state.p1Moveset.specials.map((id, i) => {
              const cd = Math.ceil(state.p1SpecialCds[i] ?? 0);
              const name = formatMoveName(id);
              return cd > 0 ? `${i + 1} ${name} (${cd}s)` : `${i + 1} ${name}`;
            }),
            `R ${formatMoveName(state.p1Moveset.awakening)} [${awkTag}]`,
          ].join('  |  ')
        : '';
    }

    const modeTag = state.debugFrozen ? ' [SEEK]' : '';
    this.stateReadoutEl.textContent = `CLIP: ${state.p1ClipId} [${state.p1Frame}f]${modeTag}`;

    // Round / KO / Match Over Banner
    const showBanner = state.mode === 'vs_bot' && state.roundBannerText.length > 0;
    this.bannerEl.classList.toggle('round-banner--hidden', !showBanner);
    if (showBanner) {
      this.bannerTitleEl.textContent = state.roundBannerText;
      const isMatchOver = state.roundPhase === 'MATCH_OVER';
      this.bannerActionsEl.classList.toggle('round-banner-actions--hidden', !isMatchOver);
    }

    // Floating damage numbers (strictly transform + opacity)
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = this.damageEntries.length - 1; i >= 0; i--) {
      const entry = this.damageEntries[i];
      if (!entry) continue;

      entry.age += dtSec;
      const t = entry.age / entry.duration;
      if (t >= 1) {
        entry.el.remove();
        this.damageEntries.splice(i, 1);
        continue;
      }

      this.projVec.copy(entry.worldPos);
      this.projVec.y += t * 0.78;
      this.projVec.project(camera);

      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      const scale = 1.15 - t * 0.25;
      const opacity = t < 0.2 ? 1 : Math.max(0, 1 - (t - 0.2) / 0.8);

      entry.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      entry.el.style.opacity = opacity.toFixed(3);
    }
  }

  public dispose(): void {
    for (const entry of this.damageEntries) {
      entry.el.remove();
    }
    this.damageEntries.length = 0;
    this.root.remove();
  }

  private renderPips(container: HTMLDivElement, total: number, won: number): void {
    container.textContent = '';
    for (let i = 0; i < total; i++) {
      const pip = document.createElement('span');
      pip.className = i < won ? 'round-pip round-pip--won' : 'round-pip';
      container.appendChild(pip);
    }
  }
}

function formatMoveName(clipId: string): string {
  const parts = clipId.split('_');
  const name = parts.slice(2).join(' ') || clipId;
  return name.replace(/([a-z])([A-Z])/g, '$1 $2').toUpperCase();
}
