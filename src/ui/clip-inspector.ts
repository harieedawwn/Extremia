import type { ClipCategory } from '../animation/index.ts';

export interface ClipInspectorEntry {
  id: string;
  category: ClipCategory;
  totalFrames: number;
}

export interface ClipInspectorCallbacks {
  /** Freeze P1 on an exact 60 FPS frame of a clip. */
  onSeek: (clipId: string, frame: number) => void;
  /** Play the clip live once (events, hitboxes, root motion). */
  onPlay: (clipId: string) => void;
  /** Resume normal live control. */
  onLive: () => void;
}

const CATEGORY_LABELS: readonly { category: ClipCategory; label: string }[] = [
  { category: 'locomotion', label: 'MOVEMENT' },
  { category: 'evasive', label: 'DASH / EVASIVE' },
  { category: 'm1', label: 'M1 CHAIN' },
  { category: 'heavy', label: 'HEAVY' },
  { category: 'block', label: 'BLOCK / PARRY' },
  { category: 'hitstun', label: 'REACTIONS' },
  { category: 'special', label: 'SPECIALS' },
  { category: 'ultimate', label: 'AWAKENING' },
];

/**
 * Compact bottom-right Clip Inspector (100% English, zero emojis):
 * pick any registered clip, scrub it frame-by-frame, step with [ and ], play it live,
 * or return to live control. Keyboard input inside the panel never reaches the game.
 */
export class ClipInspector {
  private readonly root: HTMLElement;
  private readonly select: HTMLSelectElement;
  private readonly slider: HTMLInputElement;
  private readonly readout: HTMLSpanElement;
  private readonly entries = new Map<string, ClipInspectorEntry>();
  private readonly callbacks: ClipInspectorCallbacks;
  private frame = 0;

  constructor(
    container: HTMLElement,
    clips: readonly ClipInspectorEntry[],
    callbacks: ClipInspectorCallbacks,
  ) {
    this.callbacks = callbacks;
    for (const clip of clips) this.entries.set(clip.id, clip);

    this.root = document.createElement('section');
    this.root.className = 'clip-inspector';
    this.root.setAttribute('aria-label', 'Clip Inspector');

    const title = document.createElement('div');
    title.className = 'clip-inspector-title';
    title.textContent = 'CLIP INSPECTOR';

    this.select = document.createElement('select');
    this.select.className = 'clip-inspector-select';
    this.select.setAttribute('aria-label', 'Animation clip');
    for (const group of CATEGORY_LABELS) {
      const inGroup = clips.filter((c) => c.category === group.category);
      if (inGroup.length === 0) continue;
      const optgroup = document.createElement('optgroup');
      optgroup.label = group.label;
      for (const clip of inGroup) {
        const opt = document.createElement('option');
        opt.value = clip.id;
        opt.textContent = `${clip.id} (${clip.totalFrames}f)`;
        optgroup.appendChild(opt);
      }
      this.select.appendChild(optgroup);
    }

    this.slider = document.createElement('input');
    this.slider.type = 'range';
    this.slider.className = 'clip-inspector-slider';
    this.slider.min = '0';
    this.slider.step = '1';
    this.slider.setAttribute('aria-label', 'Frame');

    this.readout = document.createElement('span');
    this.readout.className = 'clip-inspector-readout';

    const buttons = document.createElement('div');
    buttons.className = 'clip-inspector-row';
    buttons.append(
      this.createButton('PREV', 'Previous frame ( [ )', () => this.step(-1)),
      this.createButton('NEXT', 'Next frame ( ] )', () => this.step(1)),
      this.createButton('PLAY', 'Play clip live', () => this.callbacks.onPlay(this.select.value)),
      this.createButton('LIVE', 'Return to live control', () => this.callbacks.onLive()),
    );

    const sliderRow = document.createElement('div');
    sliderRow.className = 'clip-inspector-row';
    sliderRow.append(this.slider, this.readout);

    this.root.append(title, this.select, sliderRow, buttons);
    container.appendChild(this.root);

    this.select.addEventListener('change', () => {
      this.frame = 0;
      this.syncSlider();
      this.seek();
      this.select.blur();
    });
    this.slider.addEventListener('input', () => {
      this.frame = Number(this.slider.value);
      this.syncSlider();
      this.seek();
    });
    // Keep panel key presses (arrows, digits, letters) away from the game input buffer.
    this.root.addEventListener('keydown', (e) => e.stopPropagation());
    this.root.addEventListener('keyup', (e) => e.stopPropagation());
    window.addEventListener('keydown', this.handleGlobalKey);

    this.syncSlider();
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleGlobalKey);
    this.root.remove();
  }

  public setVisible(visible: boolean): void {
    this.root.classList.toggle('ui-hidden', !visible);
  }

  private readonly handleGlobalKey = (event: KeyboardEvent): void => {
    if (this.root.classList.contains('ui-hidden')) return;
    if (event.code === 'BracketLeft') this.step(-1);
    else if (event.code === 'BracketRight') this.step(1);
  };

  private step(delta: number): void {
    const entry = this.entries.get(this.select.value);
    if (!entry) return;
    const max = Math.max(entry.totalFrames - 1, 0);
    this.frame = Math.min(Math.max(this.frame + delta, 0), max);
    this.syncSlider();
    this.seek();
  }

  private seek(): void {
    this.callbacks.onSeek(this.select.value, this.frame);
  }

  private syncSlider(): void {
    const entry = this.entries.get(this.select.value);
    const total = entry?.totalFrames ?? 1;
    this.slider.max = String(Math.max(total - 1, 0));
    this.slider.value = String(this.frame);
    this.readout.textContent = `F ${String(this.frame).padStart(2, '0')} / ${total - 1}`;
  }

  private createButton(text: string, label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'switcher-btn';
    btn.textContent = text;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.blur();
      onClick();
    });
    return btn;
  }
}
