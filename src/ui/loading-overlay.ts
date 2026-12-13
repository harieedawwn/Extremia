/**
 * Minimal 100% English, zero-emoji startup loading overlay shown during
 * procedural VFX baking and mandatory 2-pass WebGL2 Pre-Warm (Rule 01).
 * Animates strictly opacity and transform.
 */
export class LoadingOverlay {
  private readonly root: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'loading-overlay';
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');

    const title = document.createElement('div');
    title.className = 'loading-title';
    title.textContent = 'EXTREMIA';

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'loading-status';
    this.statusEl.textContent = 'PRE-WARMING SHADERS...';

    this.root.append(title, this.statusEl);
    container.appendChild(this.root);
  }

  public setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  public hide(): void {
    this.root.classList.add('loading-overlay--hidden');
    window.setTimeout(() => {
      this.root.remove();
    }, 240);
  }

  public dispose(): void {
    this.root.remove();
  }
}
