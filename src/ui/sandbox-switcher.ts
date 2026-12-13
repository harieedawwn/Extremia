import type { ArenaId, FighterId } from '../core/game-state.ts';
import {
  FIGHTER_ROSTER,
  MVP_FIGHTER_IDS,
  SANDBOX_P2_IDS,
  type SandboxFighterId,
} from '../fighters/roster.ts';

export interface SandboxSwitcherCallbacks {
  onSelectP1: (fighterId: FighterId) => void;
  onSelectP2: (fighterId: SandboxFighterId) => void;
  onSelectArena: (arenaId: ArenaId) => void;
}

export interface SandboxSwitcherState {
  p1: FighterId;
  p2: SandboxFighterId;
  arena: ArenaId;
}

/**
 * Clean, minimal 100% English, zero-emoji top-right switcher bar allowing live
 * swapping of P1 fighter (Kai / Sora / Vex), P2 dummy/opponent, and Arena (City / Open Plains)
 * without page reload. Animates strictly transform & opacity.
 */
export class SandboxSwitcher {
  private readonly root: HTMLElement;
  private readonly p1Buttons = new Map<FighterId, HTMLButtonElement>();
  private readonly p2Buttons = new Map<SandboxFighterId, HTMLButtonElement>();
  private readonly arenaButtons = new Map<ArenaId, HTMLButtonElement>();

  constructor(
    container: HTMLElement,
    initial: SandboxSwitcherState,
    callbacks: SandboxSwitcherCallbacks,
  ) {
    this.root = document.createElement('nav');
    this.root.className = 'sandbox-switcher';
    this.root.setAttribute('aria-label', 'Sandbox Roster and Arena Switcher');

    // Row 1: P1 Fighter
    const p1Row = this.createRow('P1');
    for (const id of MVP_FIGHTER_IDS) {
      const btn = this.createButton(FIGHTER_ROSTER[id].name, () => callbacks.onSelectP1(id));
      btn.dataset['switcherP1'] = id;
      this.p1Buttons.set(id, btn);
      p1Row.appendChild(btn);
    }

    // Row 2: P2 Dummy / Opponent
    const p2Row = this.createRow('P2');
    for (const id of SANDBOX_P2_IDS) {
      const label = id === 'dummy' ? 'DUMMY' : FIGHTER_ROSTER[id].name;
      const btn = this.createButton(label, () => callbacks.onSelectP2(id));
      btn.dataset['switcherP2'] = id;
      this.p2Buttons.set(id, btn);
      p2Row.appendChild(btn);
    }

    // Row 3: Arena
    const arenaRow = this.createRow('ARENA');
    const arenas: readonly { id: ArenaId; label: string }[] = [
      { id: 'city', label: 'CITY' },
      { id: 'plains', label: 'OPEN PLAINS' },
    ];
    for (const a of arenas) {
      const btn = this.createButton(a.label, () => callbacks.onSelectArena(a.id));
      btn.dataset['switcherArena'] = a.id;
      this.arenaButtons.set(a.id, btn);
      arenaRow.appendChild(btn);
    }

    this.root.append(p1Row, p2Row, arenaRow);
    container.appendChild(this.root);
    this.setState(initial);
  }

  public setState(state: SandboxSwitcherState): void {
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
