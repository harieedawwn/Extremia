import type { CombatAction, InputSnapshot } from './types.ts';

export interface MobileTouchConfig {
  joystickSizePx: number;
  actionButtonSizePx: number;
}

const DEFAULT_MOBILE_CONFIG: MobileTouchConfig = {
  joystickSizePx: 56,
  actionButtonSizePx: 68,
};

/**
 * Mobile SVG touch controller stub (Milestone 5 renders the left-thumb virtual joystick
 * + Lock-on button and right-thumb arc SVG buttons with touch-action: none and
 * GPU-only CSS transform/opacity animations).
 */
export class MobileTouchSvgController {
  public readonly config: MobileTouchConfig;
  private moveX = 0;
  private moveZ = 0;
  private holdingBlock = false;
  private readonly queuedActions: CombatAction[] = [];

  constructor(config: Partial<MobileTouchConfig> = {}) {
    this.config = { ...DEFAULT_MOBILE_CONFIG, ...config };
  }

  public setJoystickVector(x: number, z: number): void {
    this.moveX = Math.max(-1, Math.min(1, x));
    this.moveZ = Math.max(-1, Math.min(1, z));
  }

  public setBlockHeld(held: boolean): void {
    this.holdingBlock = held;
  }

  public pressAction(action: CombatAction): void {
    this.queuedActions.push(action);
  }

  public drainActions(): CombatAction[] {
    return this.queuedActions.splice(0, this.queuedActions.length);
  }

  public getSnapshot(): InputSnapshot {
    return {
      moveX: this.moveX,
      moveZ: this.moveZ,
      holdingBlock: this.holdingBlock,
      holdingJumpUp: false,
      bufferedActions: [],
    };
  }
}
