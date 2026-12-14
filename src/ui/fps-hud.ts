import type { LoopMetrics } from '../core/fixed-loop.ts';
import type { AdaptiveDprStatus } from '../render/hybrid-cel-renderer.ts';

/**
 * Clean 100% English, zero-emoji FPS and Architecture B status HUD for Milestone 0 boot verification.
 */
export class FpsHud {
  private readonly root: HTMLElement;
  private readonly fpsValueEl: HTMLSpanElement;
  private readonly frameMsValueEl: HTMLSpanElement;
  private readonly pipelineValueEl: HTMLSpanElement;

  constructor(container: HTMLElement) {
    this.root = document.createElement('aside');
    this.root.className = 'fps-hud';
    this.root.setAttribute('aria-label', 'Performance HUD');

    const title = document.createElement('div');
    title.className = 'fps-hud-title';
    title.textContent = 'EXTREMIA // M2 SANDBOX';

    const metricsRow = document.createElement('div');
    metricsRow.className = 'fps-hud-row';

    this.fpsValueEl = document.createElement('span');
    this.fpsValueEl.className = 'fps-hud-metric fps-hud-accent';
    this.fpsValueEl.textContent = '60 FPS';

    this.frameMsValueEl = document.createElement('span');
    this.frameMsValueEl.className = 'fps-hud-metric';
    this.frameMsValueEl.textContent = '16.7 MS';

    const simLabel = document.createElement('span');
    simLabel.className = 'fps-hud-metric';
    simLabel.textContent = 'SIM 60 HZ';

    metricsRow.append(this.fpsValueEl, this.frameMsValueEl, simLabel);

    this.pipelineValueEl = document.createElement('div');
    this.pipelineValueEl.className = 'fps-hud-sub';
    this.pipelineValueEl.textContent = 'ARCH B // 720P ARENA + 360P MRT';

    this.root.append(title, metricsRow, this.pipelineValueEl);
    container.appendChild(this.root);
  }

  public update(metrics: LoopMetrics, renderStatus: AdaptiveDprStatus): void {
    this.fpsValueEl.textContent = `${Math.round(metrics.fps)} FPS`;
    this.frameMsValueEl.textContent = `${metrics.frameTimeMs.toFixed(1)} MS`;
    this.pipelineValueEl.textContent =
      `ARENA ${renderStatus.arenaWidth}x${renderStatus.arenaHeight} // MRT ${renderStatus.targetLowResWidth}x${renderStatus.targetLowResHeight} // DPR ${renderStatus.currentDpr.toFixed(2)}`;
  }

  public setVisible(visible: boolean): void {
    this.root.classList.toggle('ui-hidden', !visible);
  }

  public dispose(): void {
    this.root.remove();
  }
}
