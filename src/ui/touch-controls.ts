import { SPECIAL_COOLDOWN_DURATIONS, type SandboxHudState } from '../combat/index.ts';
import type { CombatAction } from '../input/index.ts';
import type { TouchControlsMode } from './menu-screens.ts';

export interface TouchControlsCallbacks {
  onMoveVector: (x: number, z: number) => void;
  onAction: (action: CombatAction) => void;
  onBlockHold: (held: boolean) => void;
}

interface SpecialButtonRef {
  button: HTMLButtonElement;
  ringCircle: SVGCircleElement;
  cdLabel: HTMLSpanElement;
  action: CombatAction;
  index: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const COOLDOWN_RING_R = 26;
const COOLDOWN_RING_CIRC = 2 * Math.PI * COOLDOWN_RING_R;

export function detectCoarseTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

function createSvgIcon(pathsMarkup: string, viewBox = '0 0 24 24', size = 24): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('touch-svg-icon');
  svg.innerHTML = pathsMarkup;
  return svg;
}

/**
 * Mobile SVG Touch Controls (Milestone 5):
 * - Auto-enabled on coarse-pointer / touch devices, overrideable via Settings (Auto / On / Off)
 * - Left side: Virtual joystick (56px thumbstick, smooth deadzone, sprint outer ring) + Lock-On (Q) SVG toggle
 * - Right side: Ergonomic thumb-arc SVG action buttons (M1, HVY, BLK, DSH, dynamic S1-S4/S5, AWK)
 * - Radial SVG cooldown sweep + opacity dimming on specials & pulsing AWK when 100% full
 * - Dismissible "ROTATE TO LANDSCAPE" guard in narrow portrait orientation
 * - Strictly 100% English, zero emojis, touch-action: none, animates ONLY transform & opacity.
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly callbacks: TouchControlsCallbacks;

  private readonly joyBaseEl: HTMLDivElement;
  private readonly joyKnobEl: HTMLDivElement;
  private readonly joySprintRingEl: HTMLDivElement;
  private readonly lockBtn: HTMLButtonElement;
  private readonly blkBtn: HTMLButtonElement;
  private readonly awkBtn: HTMLButtonElement;
  private readonly specialRowEl: HTMLDivElement;
  private readonly specialRefs: SpecialButtonRef[] = [];

  private readonly rotateOverlayEl: HTMLDivElement;
  private rotateDismissed = false;

  private mode: TouchControlsMode = 'auto';
  private combatVisible = false;
  private active = false;

  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private readonly joyMaxRadius = 42;
  private readonly joyDeadzone = 0.16;

  private blockPointerId: number | null = null;
  private lastSpecialCount = -1;

  constructor(container: HTMLElement, callbacks: TouchControlsCallbacks) {
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'touch-controls ui-hidden';
    this.root.setAttribute('aria-label', 'Touch Controls');

    // LEFT CLUSTER: Virtual Joystick + Lock-On SVG Toggle
    const leftCluster = document.createElement('div');
    leftCluster.className = 'touch-left-cluster';

    this.joyBaseEl = document.createElement('div');
    this.joyBaseEl.className = 'touch-joystick-base';
    this.joyBaseEl.dataset['touchControl'] = 'joystick';

    this.joySprintRingEl = document.createElement('div');
    this.joySprintRingEl.className = 'touch-joystick-sprint-ring';

    this.joyKnobEl = document.createElement('div');
    this.joyKnobEl.className = 'touch-joystick-knob';
    this.joyKnobEl.appendChild(
      createSvgIcon(
        '<circle cx="12" cy="12" r="4" fill="currentColor" />' +
          '<path d="M12 3l2.5 3.5h-5L12 3zm0 18l-2.5-3.5h5L12 21zM3 12l3.5-2.5v5L3 12zm18 0l-3.5 2.5v-5L21 12z" fill="currentColor" opacity="0.7" />',
        '0 0 24 24',
        26,
      ),
    );
    this.joyBaseEl.append(this.joySprintRingEl, this.joyKnobEl);

    this.joyBaseEl.addEventListener('pointerdown', this.handleJoyDown);
    this.joyBaseEl.addEventListener('pointermove', this.handleJoyMove);
    this.joyBaseEl.addEventListener('pointerup', this.handleJoyUp);
    this.joyBaseEl.addEventListener('pointercancel', this.handleJoyUp);

    this.lockBtn = this.createActionButton({
      label: 'LOCK',
      className: 'touch-btn touch-btn--lock',
      dataKey: 'lock_on',
      svg:
        '<circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="2.2" />' +
        '<path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" />' +
        '<circle cx="12" cy="12" r="1.8" fill="currentColor" />',
      onPress: () => this.callbacks.onAction('lock_on'),
    });

    leftCluster.append(this.joyBaseEl, this.lockBtn);

    // RIGHT CLUSTER: Dynamic Specials + Awakening + Ergonomic Thumb Arc (M1, HVY, BLK, DSH)
    const rightCluster = document.createElement('div');
    rightCluster.className = 'touch-right-cluster';

    const topUtilityRow = document.createElement('div');
    topUtilityRow.className = 'touch-top-row';

    this.specialRowEl = document.createElement('div');
    this.specialRowEl.className = 'touch-special-row';

    // Pre-build 5 special buttons (slot 5 hidden when fighter has 4 specials)
    const specialActions: readonly CombatAction[] = [
      'special_1',
      'special_2',
      'special_3',
      'special_4',
      'special_5',
    ];
    for (let i = 0; i < 5; i++) {
      const action = specialActions[i]!;
      const ref = this.createSpecialButton(i, action);
      this.specialRefs.push(ref);
      this.specialRowEl.appendChild(ref.button);
    }

    this.awkBtn = this.createActionButton({
      label: 'AWK',
      className: 'touch-btn touch-btn--awk',
      dataKey: 'awakening',
      svg:
        '<path d="M12 2l2.6 6.2L21 9.5l-4.8 4.2 1.4 6.3L12 16.7 6.4 20l1.4-6.3L3 9.5l6.4-1.3L12 2z" fill="currentColor" />',
      onPress: () => this.callbacks.onAction('awakening'),
    });

    topUtilityRow.append(this.specialRowEl, this.awkBtn);

    // Thumb-Arc Primary Cluster (60-80px buttons)
    const arcCluster = document.createElement('div');
    arcCluster.className = 'touch-thumb-arc';

    const m1Btn = this.createActionButton({
      label: 'M1',
      className: 'touch-btn touch-btn--m1',
      dataKey: 'm1',
      svg:
        '<path d="M4 18L15 7l2 2L6 20H4v-2zm12.5-12.5l2-2 2 2-2 2-2-2z" fill="currentColor" />' +
        '<path d="M9 5l10 10" stroke="currentColor" stroke-width="2" opacity="0.55" />',
      onPress: () => this.callbacks.onAction('m1'),
    });

    const hvyBtn = this.createActionButton({
      label: 'HVY',
      className: 'touch-btn touch-btn--hvy',
      dataKey: 'heavy',
      svg:
        '<path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" fill="currentColor" />',
      onPress: () => this.callbacks.onAction('heavy'),
    });

    this.blkBtn = this.createActionButton({
      label: 'BLK',
      className: 'touch-btn touch-btn--blk',
      dataKey: 'block',
      svg:
        '<path d="M12 2L4 5v6c0 5.2 3.4 9.9 8 11 4.6-1.1 8-5.8 8-11V5l-8-3z" fill="none" stroke="currentColor" stroke-width="2.2" />' +
        '<path d="M12 5.5L7 7.5v3.5c0 3.4 2.1 6.6 5 7.6 2.9-1 5-4.2 5-7.6V7.5l-5-2z" fill="currentColor" opacity="0.35" />',
      onPress: () => {},
    });
    // Custom hold-block + tap-parry pointer handling
    this.blkBtn.addEventListener('pointerdown', this.handleBlockDown);
    this.blkBtn.addEventListener('pointerup', this.handleBlockUp);
    this.blkBtn.addEventListener('pointercancel', this.handleBlockUp);

    const dshBtn = this.createActionButton({
      label: 'DSH',
      className: 'touch-btn touch-btn--dsh',
      dataKey: 'dash_evasive',
      svg:
        '<path d="M5 6l7 6-7 6M12 6l7 6-7 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" />',
      onPress: () => this.callbacks.onAction('dash_evasive'),
    });

    arcCluster.append(m1Btn, hvyBtn, this.blkBtn, dshBtn);
    rightCluster.append(topUtilityRow, arcCluster);

    this.root.append(leftCluster, rightCluster);
    container.appendChild(this.root);

    // Dismissible Landscape Guard Overlay (narrow portrait screens)
    this.rotateOverlayEl = this.buildRotateOverlay();
    container.appendChild(this.rotateOverlayEl);

    window.addEventListener('resize', this.updateOrientationGuard);
    this.recomputeActive();
    this.updateOrientationGuard();
  }

  public setMode(mode: TouchControlsMode): void {
    this.mode = mode;
    this.recomputeActive();
  }

  public isActive(): boolean {
    return this.active;
  }

  public setCombatVisible(visible: boolean): void {
    this.combatVisible = visible;
    this.syncVisibility();
    if (!visible) {
      this.resetInputs();
    }
  }

  public update(state: SandboxHudState): void {
    if (!this.active || !this.combatVisible) return;

    const isMatchOver = state.mode === 'vs_bot' && state.roundPhase === 'MATCH_OVER';
    this.root.classList.toggle('ui-hidden', isMatchOver);
    if (isMatchOver) {
      this.resetInputs();
      return;
    }

    // Lock-on active highlight
    this.lockBtn.classList.toggle('touch-btn--active', state.lockedOn);

    // Dynamic specials count (4 for Kai/Sora, 5 for Vex)
    const specialCount = state.p1Moveset ? state.p1Moveset.specials.length : 4;
    if (specialCount !== this.lastSpecialCount) {
      this.lastSpecialCount = specialCount;
      for (const ref of this.specialRefs) {
        ref.button.classList.toggle('ui-hidden', ref.index >= specialCount);
      }
    }

    // Special cooldown radial sweep + dimming
    for (let i = 0; i < specialCount; i++) {
      const ref = this.specialRefs[i];
      if (!ref) continue;
      const cd = state.p1SpecialCds[i] ?? 0;
      const maxCd = SPECIAL_COOLDOWN_DURATIONS[i] ?? 5.0;
      const ratio = Math.max(0, Math.min(1, cd / Math.max(maxCd, 0.1)));
      const onCd = cd > 0.05;
      ref.button.classList.toggle('touch-btn--cooldown', onCd);
      ref.ringCircle.style.strokeDashoffset = (COOLDOWN_RING_CIRC * (1 - ratio)).toFixed(2);
      ref.cdLabel.textContent = onCd ? String(Math.ceil(cd)) : `S${i + 1}`;
    }

    // Awakening ready pulse
    const awkReady = state.p1Awakening >= 100 && !state.p1Awakened;
    this.awkBtn.classList.toggle('touch-btn--awk-ready', awkReady);
    this.awkBtn.classList.toggle('touch-btn--active', state.p1Awakened);
    this.awkBtn.classList.toggle('touch-btn--cooldown', state.p1Awakening < 100 && !state.p1Awakened);
  }

  public resetInputs(): void {
    this.joyPointerId = null;
    this.blockPointerId = null;
    this.joyKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
    this.joySprintRingEl.classList.remove('touch-joystick-sprint-ring--active');
    this.blkBtn.classList.remove('touch-btn--pressed');
    this.callbacks.onMoveVector(0, 0);
    this.callbacks.onBlockHold(false);
  }

  public dispose(): void {
    window.removeEventListener('resize', this.updateOrientationGuard);
    this.resetInputs();
    this.root.remove();
    this.rotateOverlayEl.remove();
  }

  private recomputeActive(): void {
    if (this.mode === 'on') {
      this.active = true;
    } else if (this.mode === 'off') {
      this.active = false;
    } else {
      this.active = detectCoarseTouchDevice();
    }
    this.syncVisibility();
  }

  private syncVisibility(): void {
    const show = this.active && this.combatVisible;
    this.root.classList.toggle('ui-hidden', !show);
  }

  private readonly handleJoyDown = (e: PointerEvent): void => {
    e.stopPropagation();
    if (this.joyPointerId !== null) return;
    this.joyPointerId = e.pointerId;
    try {
      this.joyBaseEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure in synthetic test events
    }
    const rect = this.joyBaseEl.getBoundingClientRect();
    this.joyOriginX = rect.left + rect.width * 0.5;
    this.joyOriginY = rect.top + rect.height * 0.5;
    this.updateJoystickFromClient(e.clientX, e.clientY);
  };

  private readonly handleJoyMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.joyPointerId) return;
    e.stopPropagation();
    this.updateJoystickFromClient(e.clientX, e.clientY);
  };

  private readonly handleJoyUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.joyPointerId) return;
    e.stopPropagation();
    this.joyPointerId = null;
    this.joyKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
    this.joySprintRingEl.classList.remove('touch-joystick-sprint-ring--active');
    this.callbacks.onMoveVector(0, 0);
  };

  private updateJoystickFromClient(clientX: number, clientY: number): void {
    const rawDx = clientX - this.joyOriginX;
    const rawDy = clientY - this.joyOriginY;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(dist, this.joyMaxRadius);
    const nx = dist > 1e-4 ? (rawDx / dist) * (clampedDist / this.joyMaxRadius) : 0;
    const ny = dist > 1e-4 ? (rawDy / dist) * (clampedDist / this.joyMaxRadius) : 0;

    const knobX = nx * this.joyMaxRadius;
    const knobY = ny * this.joyMaxRadius;
    this.joyKnobEl.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;

    const normMag = Math.hypot(nx, ny);
    this.joySprintRingEl.classList.toggle('touch-joystick-sprint-ring--active', normMag >= 0.72);

    if (normMag < this.joyDeadzone) {
      this.callbacks.onMoveVector(0, 0);
      return;
    }

    const scaled = (normMag - this.joyDeadzone) / (1 - this.joyDeadzone);
    const vx = (nx / normMag) * scaled;
    const vz = (ny / normMag) * scaled;
    this.callbacks.onMoveVector(vx, vz);
  }

  private readonly handleBlockDown = (e: PointerEvent): void => {
    e.stopPropagation();
    if (this.blockPointerId !== null) return;
    this.blockPointerId = e.pointerId;
    try {
      this.blkBtn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic event capture errors
    }
    this.blkBtn.classList.add('touch-btn--pressed');
    this.callbacks.onAction('block');
    this.callbacks.onBlockHold(true);
  };

  private readonly handleBlockUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.blockPointerId) return;
    e.stopPropagation();
    this.blockPointerId = null;
    this.blkBtn.classList.remove('touch-btn--pressed');
    this.callbacks.onBlockHold(false);
  };

  private createActionButton(opts: {
    label: string;
    className: string;
    dataKey: string;
    svg: string;
    onPress: () => void;
  }): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = opts.className;
    btn.dataset['touchAction'] = opts.dataKey;
    btn.setAttribute('aria-label', opts.label);

    const icon = createSvgIcon(opts.svg, '0 0 24 24', 22);
    const label = document.createElement('span');
    label.className = 'touch-btn-label';
    label.textContent = opts.label;
    btn.append(icon, label);

    if (opts.dataKey !== 'block') {
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        btn.classList.add('touch-btn--pressed');
        opts.onPress();
      });
      const release = (): void => {
        btn.classList.remove('touch-btn--pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    }

    return btn;
  }

  private createSpecialButton(index: number, action: CombatAction): SpecialButtonRef {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'touch-btn touch-btn--special';
    btn.dataset['touchAction'] = action;
    btn.setAttribute('aria-label', `Special ${index + 1}`);

    const ringSvg = document.createElementNS(SVG_NS, 'svg');
    ringSvg.setAttribute('viewBox', '0 0 60 60');
    ringSvg.setAttribute('aria-hidden', 'true');
    ringSvg.classList.add('touch-cd-ring');

    const bgCircle = document.createElementNS(SVG_NS, 'circle');
    bgCircle.setAttribute('cx', '30');
    bgCircle.setAttribute('cy', '30');
    bgCircle.setAttribute('r', String(COOLDOWN_RING_R));
    bgCircle.classList.add('touch-cd-track');

    const ringCircle = document.createElementNS(SVG_NS, 'circle');
    ringCircle.setAttribute('cx', '30');
    ringCircle.setAttribute('cy', '30');
    ringCircle.setAttribute('r', String(COOLDOWN_RING_R));
    ringCircle.setAttribute('stroke-dasharray', COOLDOWN_RING_CIRC.toFixed(2));
    ringCircle.setAttribute('stroke-dashoffset', COOLDOWN_RING_CIRC.toFixed(2));
    ringCircle.classList.add('touch-cd-sweep');

    ringSvg.append(bgCircle, ringCircle);

    const cdLabel = document.createElement('span');
    cdLabel.className = 'touch-btn-label touch-btn-label--special';
    cdLabel.textContent = `S${index + 1}`;

    btn.append(ringSvg, cdLabel);

    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      btn.classList.add('touch-btn--pressed');
      this.callbacks.onAction(action);
    });
    const release = (): void => {
      btn.classList.remove('touch-btn--pressed');
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);

    return { button: btn, ringCircle, cdLabel, action, index };
  }

  private buildRotateOverlay(): HTMLDivElement {
    const overlay = document.createElement('div');
    overlay.className = 'rotate-overlay ui-hidden';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Rotate to Landscape');

    const box = document.createElement('div');
    box.className = 'rotate-box';

    const icon = createSvgIcon(
      '<rect x="5" y="2" width="14" height="20" rx="2" fill="none" stroke="currentColor" stroke-width="2" />' +
        '<path d="M12 18h.01" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />' +
        '<path d="M21 12a9 9 0 0 1-9 9" fill="none" stroke="#f0704a" stroke-width="2" />',
      '0 0 24 24',
      42,
    );

    const title = document.createElement('div');
    title.className = 'rotate-title';
    title.textContent = 'ROTATE TO LANDSCAPE';

    const sub = document.createElement('div');
    sub.className = 'rotate-sub';
    sub.textContent = 'Extremia plays best in horizontal landscape view.';

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'ui-small-btn';
    dismissBtn.textContent = 'DISMISS';
    dismissBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.rotateDismissed = true;
      overlay.classList.add('ui-hidden');
    });

    box.append(icon, title, sub, dismissBtn);
    overlay.appendChild(box);
    return overlay;
  }

  private readonly updateOrientationGuard = (): void => {
    const isNarrowPortrait = window.innerHeight > window.innerWidth && window.innerWidth < 720;
    if (!isNarrowPortrait) {
      this.rotateDismissed = false;
    }
    const shouldShow = isNarrowPortrait && !this.rotateDismissed;
    this.rotateOverlayEl.classList.toggle('ui-hidden', !shouldShow);
  };
}
