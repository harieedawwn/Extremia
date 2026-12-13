import * as THREE from 'three';
import type { DamageEvent, SandboxHudState } from '../combat/sandbox-combat.ts';

interface FloatingDamageEntry {
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
  age: number;
  duration: number;
}

/**
 * Clean 100% English, zero-emoji Milestone 1 Combat Sandbox HUD:
 * - P1 (KAI) and P2 (TRAINING DUMMY) HP bars (scaleX transform only, zero layout thrash)
 * - Lock-on indicator, combo counter, active clip/frame readout, and floating damage popups
 * - Compact PC controls legend
 */
export class CombatHud {
  private readonly root: HTMLDivElement;
  private readonly p1NameEl: HTMLSpanElement;
  private readonly p2NameEl: HTMLSpanElement;
  private readonly arenaPillEl: HTMLDivElement;
  private readonly p1FillEl: HTMLDivElement;
  private readonly p2FillEl: HTMLDivElement;
  private readonly p1HpTextEl: HTMLSpanElement;
  private readonly p2HpTextEl: HTMLSpanElement;
  private readonly lockBadgeEl: HTMLDivElement;
  private readonly comboBadgeEl: HTMLDivElement;
  private readonly stateReadoutEl: HTMLDivElement;
  private readonly movesLineEl: HTMLSpanElement;
  private lastMovesKey = '';
  private readonly damageLayerEl: HTMLDivElement;

  private readonly damageEntries: FloatingDamageEntry[] = [];
  private readonly projVec = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'combat-hud';

    // Top-center fighter HP bars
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
    p1Block.append(p1Header, p1Track);

    this.arenaPillEl = document.createElement('div');
    this.arenaPillEl.className = 'vs-pill';
    this.arenaPillEl.textContent = 'CITY';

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
    p2Block.append(p2Header, p2Track);

    topBar.append(p1Block, this.arenaPillEl, p2Block);

    // Status strip (Lock-on badge + Combo counter + Clip readout)
    const statusStrip = document.createElement('div');
    statusStrip.className = 'combat-status-strip';

    this.lockBadgeEl = document.createElement('div');
    this.lockBadgeEl.className = 'status-badge status-badge--lock';
    this.lockBadgeEl.textContent = 'LOCK-ON: OFF';

    this.comboBadgeEl = document.createElement('div');
    this.comboBadgeEl.className = 'status-badge status-badge--combo status-badge--hidden';
    this.comboBadgeEl.textContent = '0 HIT';

    this.stateReadoutEl = document.createElement('div');
    this.stateReadoutEl.className = 'status-badge status-badge--clip';
    this.stateReadoutEl.textContent = 'CLIP: Idle [0f]';

    statusStrip.append(this.lockBadgeEl, this.comboBadgeEl, this.stateReadoutEl);

    // Bottom-left PC controls bar
    const controlsBar = document.createElement('div');
    controlsBar.className = 'controls-legend';
    controlsBar.textContent =
      'WASD MOVE | J M1 x4 (HOLD SPACE: UPPERCUT) | K HEAVY | F/P BLOCK | SPACE DASH / EVASIVE | Q LOCK-ON | [ ] STEP FRAME';
    this.movesLineEl = document.createElement('span');
    this.movesLineEl.className = 'controls-legend-moves';
    controlsBar.appendChild(this.movesLineEl);

    this.damageLayerEl = document.createElement('div');
    this.damageLayerEl.className = 'damage-layer';

    this.root.append(topBar, statusStrip, controlsBar, this.damageLayerEl);
    container.appendChild(this.root);
  }

  public spawnDamageNumber(ev: DamageEvent): void {
    const el = document.createElement('div');
    el.className = ev.isHeavy ? 'damage-number damage-number--heavy' : 'damage-number';
    el.textContent = `-${ev.amount}`;
    this.damageLayerEl.appendChild(el);

    this.damageEntries.push({
      el,
      worldPos: ev.worldPos.clone(),
      age: 0,
      duration: 0.72,
    });
  }

  public update(state: SandboxHudState, camera: THREE.Camera, dtSec: number): void {
    const p1Ratio = Math.max(0, Math.min(state.p1Hp / Math.max(state.maxHp, 1), 1));
    const p2Ratio = Math.max(0, Math.min(state.p2Hp / Math.max(state.maxHp, 1), 1));

    this.p1NameEl.textContent = `P1 // ${state.p1Name}`;
    this.p2NameEl.textContent = `P2 // ${state.p2Name}`;
    this.arenaPillEl.textContent = state.arenaName;

    this.p1FillEl.style.transform = `scaleX(${p1Ratio.toFixed(4)})`;
    this.p2FillEl.style.transform = `scaleX(${p2Ratio.toFixed(4)})`;
    this.p1HpTextEl.textContent = `${state.p1Hp} / ${state.maxHp}`;
    this.p2HpTextEl.textContent = `${state.p2Hp} / ${state.maxHp}`;

    this.lockBadgeEl.textContent = state.lockedOn ? 'LOCK-ON: ACTIVE' : 'LOCK-ON: OFF';
    this.lockBadgeEl.classList.toggle('status-badge--active', state.lockedOn);

    if (state.comboCount > 0) {
      this.comboBadgeEl.textContent = `${state.comboCount} HIT COMBO`;
      this.comboBadgeEl.classList.remove('status-badge--hidden');
    } else {
      this.comboBadgeEl.classList.add('status-badge--hidden');
    }

    const movesKey = state.p1Moveset ? state.p1Moveset.awakening : 'none';
    if (movesKey !== this.lastMovesKey) {
      this.lastMovesKey = movesKey;
      this.movesLineEl.textContent = state.p1Moveset
        ? [
            ...state.p1Moveset.specials.map((id, i) => `${i + 1} ${formatMoveName(id)}`),
            `R ${formatMoveName(state.p1Moveset.awakening)}`,
          ].join('  |  ')
        : '';
    }

    const modeTag = state.debugFrozen ? ' [SEEK]' : '';
    this.stateReadoutEl.textContent = `CLIP: ${state.p1ClipId} [${state.p1Frame}f]${modeTag}`;

    // Project and animate floating damage numbers using strictly transform + opacity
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
      this.projVec.y += t * 0.75;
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
}

/** 'Kai_S1_EmberDash' -> 'EMBER DASH', 'Vex_Awakening_CrimsonDomain' -> 'CRIMSON DOMAIN'. */
function formatMoveName(clipId: string): string {
  const parts = clipId.split('_');
  const name = parts.slice(2).join(' ') || clipId;
  return name.replace(/([a-z])([A-Z])/g, '$1 $2').toUpperCase();
}
