import type { CombatMode, TrainingDummyMode, TrainingSettings } from '../combat/index.ts';
import type { ArenaId, BotDifficulty, FighterId, MatchFormat } from '../core/game-state.ts';
import {
  FIGHTER_ROSTER,
  MVP_FIGHTER_IDS,
  SANDBOX_P2_IDS,
  type SandboxFighterId,
} from '../fighters/roster.ts';

export interface SandboxSwitcherCallbacks {
  onSelectMode: (mode: CombatMode) => void;
  onSelectDifficulty: (diff: BotDifficulty) => void;
  onSelectFormat: (format: MatchFormat) => void;
  onRematch: () => void;
  onUpdateTraining: (partial: Partial<TrainingSettings>) => void;
  onSelectP1: (fighterId: FighterId) => void;
  onSelectP2: (fighterId: SandboxFighterId) => void;
  onSelectArena: (arenaId: ArenaId) => void;
}

export interface SandboxSwitcherState {
  mode: CombatMode;
  botDifficulty: BotDifficulty;
  matchFormat: MatchFormat;
  training: TrainingSettings;
  p1: FighterId;
  p2: SandboxFighterId;
  arena: ArenaId;
}

/**
 * Clean, minimal 100% English, zero-emoji top-right switcher bar:
 * - Mode (TRAINING / VS BOT)
 * - VS Bot controls (EASY / NORMAL / HARD, BO3 / BO1, RESET)
 * - Training toggles (Dummy STAND / BLOCK / COUNTER, REGEN, NO CD)
 * - Live fighter (Kai / Sora / Vex) & Arena (City / Open Plains) switchers
 */
export class SandboxSwitcher {
  private readonly root: HTMLElement;
  private readonly modeButtons = new Map<CombatMode, HTMLButtonElement>();
  private readonly diffRow: HTMLDivElement;
  private readonly diffButtons = new Map<BotDifficulty, HTMLButtonElement>();
  private readonly formatRow: HTMLDivElement;
  private readonly formatButtons = new Map<MatchFormat, HTMLButtonElement>();
  private readonly dummyRow: HTMLDivElement;
  private readonly dummyButtons = new Map<TrainingDummyMode, HTMLButtonElement>();
  private readonly trainToggleRow: HTMLDivElement;
  private readonly regenBtn: HTMLButtonElement;
  private readonly noCdBtn: HTMLButtonElement;
  private readonly p1Buttons = new Map<FighterId, HTMLButtonElement>();
  private readonly p2Buttons = new Map<SandboxFighterId, HTMLButtonElement>();
  private readonly arenaButtons = new Map<ArenaId, HTMLButtonElement>();

  private currentTraining: TrainingSettings;

  constructor(
    container: HTMLElement,
    initial: SandboxSwitcherState,
    callbacks: SandboxSwitcherCallbacks,
  ) {
    this.currentTraining = { ...initial.training };
    this.root = document.createElement('nav');
    this.root.className = 'sandbox-switcher';
    this.root.setAttribute('aria-label', 'Match Mode, Roster, and Arena Switcher');

    // Mode Row
    const modeRow = this.createRow('MODE');
    for (const m of [
      { id: 'training' as const, label: 'TRAINING' },
      { id: 'vs_bot' as const, label: 'VS BOT' },
    ]) {
      const btn = this.createButton(m.label, () => callbacks.onSelectMode(m.id));
      btn.dataset['switcherMode'] = m.id;
      this.modeButtons.set(m.id, btn);
      modeRow.appendChild(btn);
    }

    // VS Bot Difficulty Row
    this.diffRow = this.createRow('BOT');
    for (const d of ['easy', 'normal', 'hard'] as const) {
      const btn = this.createButton(d.toUpperCase(), () => callbacks.onSelectDifficulty(d));
      btn.dataset['switcherDiff'] = d;
      this.diffButtons.set(d, btn);
      this.diffRow.appendChild(btn);
    }

    // VS Bot Format + Rematch Row
    this.formatRow = this.createRow('MATCH');
    for (const f of ['bo3', 'bo1'] as const) {
      const btn = this.createButton(f.toUpperCase(), () => callbacks.onSelectFormat(f));
      btn.dataset['switcherFormat'] = f;
      this.formatButtons.set(f, btn);
      this.formatRow.appendChild(btn);
    }
    const resetBtn = this.createButton('RESET', () => callbacks.onRematch());
    resetBtn.dataset['switcherReset'] = 'true';
    this.formatRow.appendChild(resetBtn);

    // Training Dummy Behavior Row
    this.dummyRow = this.createRow('DUMMY');
    for (const dm of ['stand', 'block', 'counter'] as const) {
      const btn = this.createButton(dm.toUpperCase(), () =>
        callbacks.onUpdateTraining({ dummyMode: dm }),
      );
      btn.dataset['switcherDummy'] = dm;
      this.dummyButtons.set(dm, btn);
      this.dummyRow.appendChild(btn);
    }

    // Training Toggles Row
    this.trainToggleRow = this.createRow('TRAIN');
    this.regenBtn = this.createButton('AUTO-REGEN', () =>
      callbacks.onUpdateTraining({ autoRegen: !this.currentTraining.autoRegen }),
    );
    this.regenBtn.dataset['switcherRegen'] = 'true';
    this.noCdBtn = this.createButton('NO CD / ULT', () =>
      callbacks.onUpdateTraining({ noCooldown: !this.currentTraining.noCooldown }),
    );
    this.noCdBtn.dataset['switcherNocd'] = 'true';
    this.trainToggleRow.append(this.regenBtn, this.noCdBtn);

    // P1 Fighter Row
    const p1Row = this.createRow('P1');
    for (const id of MVP_FIGHTER_IDS) {
      const btn = this.createButton(FIGHTER_ROSTER[id].name, () => callbacks.onSelectP1(id));
      btn.dataset['switcherP1'] = id;
      this.p1Buttons.set(id, btn);
      p1Row.appendChild(btn);
    }

    // P2 Fighter / Dummy Row
    const p2Row = this.createRow('P2');
    for (const id of SANDBOX_P2_IDS) {
      const label = id === 'dummy' ? 'DUMMY' : FIGHTER_ROSTER[id].name;
      const btn = this.createButton(label, () => callbacks.onSelectP2(id));
      btn.dataset['switcherP2'] = id;
      this.p2Buttons.set(id, btn);
      p2Row.appendChild(btn);
    }

    // Arena Row
    const arenaRow = this.createRow('ARENA');
    for (const a of [
      { id: 'city' as const, label: 'CITY' },
      { id: 'plains' as const, label: 'OPEN PLAINS' },
    ]) {
      const btn = this.createButton(a.label, () => callbacks.onSelectArena(a.id));
      btn.dataset['switcherArena'] = a.id;
      this.arenaButtons.set(a.id, btn);
      arenaRow.appendChild(btn);
    }

    this.root.append(
      modeRow,
      this.diffRow,
      this.formatRow,
      this.dummyRow,
      this.trainToggleRow,
      p1Row,
      p2Row,
      arenaRow,
    );
    container.appendChild(this.root);
    this.setState(initial);
  }

  public setState(state: SandboxSwitcherState): void {
    this.currentTraining = { ...state.training };

    for (const [id, btn] of this.modeButtons) {
      const active = id === state.mode;
      btn.classList.toggle('switcher-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    const isVsBot = state.mode === 'vs_bot';
    this.diffRow.classList.toggle('switcher-row--hidden', !isVsBot);
    this.formatRow.classList.toggle('switcher-row--hidden', !isVsBot);
    this.dummyRow.classList.toggle('switcher-row--hidden', isVsBot);
    this.trainToggleRow.classList.toggle('switcher-row--hidden', isVsBot);

    for (const [id, btn] of this.diffButtons) {
      const active = id === state.botDifficulty;
      btn.classList.toggle('switcher-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    for (const [id, btn] of this.formatButtons) {
      const active = id === state.matchFormat;
      btn.classList.toggle('switcher-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    for (const [id, btn] of this.dummyButtons) {
      const active = id === state.training.dummyMode;
      btn.classList.toggle('switcher-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    this.regenBtn.classList.toggle('switcher-btn--active', state.training.autoRegen);
    this.regenBtn.setAttribute('aria-pressed', String(state.training.autoRegen));
    this.noCdBtn.classList.toggle('switcher-btn--active', state.training.noCooldown);
    this.noCdBtn.setAttribute('aria-pressed', String(state.training.noCooldown));

    for (const [id, btn] of this.p1Buttons) {
      const active = id === state.p1;
      btn.classList.toggle('switcher-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    for (const [id, btn] of this.p2Buttons) {
      const active = id === state.p2;
      btn.classList.toggle('switcher-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    for (const [id, btn] of this.arenaButtons) {
      const active = id === state.arena;
      btn.classList.toggle('switcher-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  public setBusy(busy: boolean): void {
    this.root.classList.toggle('sandbox-switcher--busy', busy);
  }

  public setVisible(visible: boolean): void {
    this.root.classList.toggle('ui-hidden', !visible);
  }

  public dispose(): void {
    this.root.remove();
  }

  private createRow(label: string): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'switcher-row';

    const tag = document.createElement('span');
    tag.className = 'switcher-label';
    tag.textContent = label;
    row.appendChild(tag);

    return row;
  }

  private createButton(text: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'switcher-btn';
    btn.textContent = text;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.blur();
      onClick();
    });
    return btn;
  }
}
