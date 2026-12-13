import { Timer } from 'three';

export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;
export const MAX_FRAME_DT = 0.1;
export const MAX_SUBSTEPS = 5;

export interface LoopMetrics {
  fps: number;
  frameTimeMs: number;
  simStepsLastFrame: number;
  accumulatorAlpha: number;
  fixedHz: number;
}

export interface FixedLoopCallbacks {
  onFixedUpdate: (fixedDt: number) => void;
  onRender: (alpha: number, frameDt: number, metrics: LoopMetrics) => void;
}

/**
 * Fixed 60 Hz simulation loop using THREE.Timer (never deprecated THREE.Clock),
 * with alpha pose interpolation for 120/144 Hz displays.
 */
export class FixedLoop {
  private readonly timer = new Timer();
  private readonly callbacks: FixedLoopCallbacks;
  private rafId: number | null = null;
  private running = false;
  private accumulator = 0;

  private framesInWindow = 0;
  private elapsedInWindow = 0;
  private smoothedFps = FIXED_HZ;
  private smoothedFrameMs = 1000 / FIXED_HZ;

  constructor(callbacks: FixedLoopCallbacks) {
    this.callbacks = callbacks;
  }

  public start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.accumulator = 0;
    this.framesInWindow = 0;
    this.elapsedInWindow = 0;
    this.timer.reset();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public dispose(): void {
    this.stop();
    this.timer.dispose();
  }

  private readonly tick = (timestamp: number): void => {
    if (!this.running) {
      return;
    }

    this.timer.update(timestamp);
    const rawDt = this.timer.getDelta();
    const frameDt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);

    this.accumulator += frameDt;
    let simSteps = 0;
    while (this.accumulator >= FIXED_DT && simSteps < MAX_SUBSTEPS) {
      this.callbacks.onFixedUpdate(FIXED_DT);
      this.accumulator -= FIXED_DT;
      simSteps++;
    }

    if (simSteps === MAX_SUBSTEPS && this.accumulator >= FIXED_DT) {
      this.accumulator = 0;
    }

    this.framesInWindow++;
    this.elapsedInWindow += frameDt;
    if (this.elapsedInWindow >= 0.25) {
      this.smoothedFps = this.framesInWindow / this.elapsedInWindow;
      this.smoothedFrameMs = (this.elapsedInWindow / this.framesInWindow) * 1000;
      this.framesInWindow = 0;
      this.elapsedInWindow = 0;
    }

    const alpha = this.accumulator / FIXED_DT;
    this.callbacks.onRender(alpha, frameDt, {
      fps: this.smoothedFps,
      frameTimeMs: this.smoothedFrameMs,
      simStepsLastFrame: simSteps,
      accumulatorAlpha: alpha,
      fixedHz: FIXED_HZ,
    });

    this.rafId = requestAnimationFrame(this.tick);
  };
}
