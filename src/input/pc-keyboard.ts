import { INPUT_BUFFER_FRAMES } from '../combat/types.ts';
import type { BufferedAction, CombatAction, InputSnapshot } from './types.ts';

const KEY_TO_ACTION: Readonly<Record<string, CombatAction>> = {
  Space: 'dash_evasive',
  KeyQ: 'lock_on',
  KeyJ: 'm1',
  KeyK: 'heavy',
  KeyF: 'block',
  KeyP: 'block',
  Digit1: 'special_1',
  Digit2: 'special_2',
  Digit3: 'special_3',
  Digit4: 'special_4',
  Digit5: 'special_5',
  KeyR: 'awakening',
};

/**
 * PC keyboard controller implementing Rule 04 bindings:
 * WASD Move, Space Dash/Evasive, Q Lock-on, J M1, K Heavy, F/P Block, 1-5 Specials, R Awakening.
 */
export class PcKeyboardController {
  private readonly pressedKeys = new Set<string>();
  private readonly buffer: BufferedAction[] = [];
  private attached = false;

  public attach(): void {
    if (this.attached) {
      return;
    }
    this.attached = true;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public detach(): void {
    if (!this.attached) {
      return;
    }
    this.attached = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.pressedKeys.clear();
    this.buffer.length = 0;
  }

  public tickBuffer(): void {
    for (let i = this.buffer.length - 1; i >= 0; i--) {
      const entry = this.buffer[i];
      if (!entry) {
        continue;
      }
      entry.remainingFrames--;
      if (entry.remainingFrames <= 0) {
        this.buffer.splice(i, 1);
      }
    }
  }

  public consumeAction(action: CombatAction): boolean {
    const idx = this.buffer.findIndex((entry) => entry.action === action);
    if (idx === -1) {
      return false;
    }
    this.buffer.splice(idx, 1);
    return true;
  }

  public getSnapshot(): InputSnapshot {
    const moveX = (this.pressedKeys.has('KeyD') ? 1 : 0) - (this.pressedKeys.has('KeyA') ? 1 : 0);
    const moveZ = (this.pressedKeys.has('KeyS') ? 1 : 0) - (this.pressedKeys.has('KeyW') ? 1 : 0);

    return {
      moveX,
      moveZ,
      holdingBlock: this.pressedKeys.has('KeyF') || this.pressedKeys.has('KeyP'),
      holdingJumpUp: this.pressedKeys.has('Space'),
      bufferedActions: this.buffer,
    };
  }

  public getCameraOrbitDelta(): { x: number; y: number } {
    const x =
      (this.pressedKeys.has('ArrowRight') ? 1 : 0) -
      (this.pressedKeys.has('ArrowLeft') ? 1 : 0);
    const y =
      (this.pressedKeys.has('ArrowUp') ? 1 : 0) -
      (this.pressedKeys.has('ArrowDown') ? 1 : 0);
    return { x, y };
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (
      event.code === 'Space' ||
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight'
    ) {
      event.preventDefault();
    }
    if (event.repeat) {
      return;
    }
    this.pressedKeys.add(event.code);
    const action = KEY_TO_ACTION[event.code];
    if (action) {
      this.buffer.push({ action, remainingFrames: INPUT_BUFFER_FRAMES });
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedKeys.delete(event.code);
  };

  private readonly handleBlur = (): void => {
    this.pressedKeys.clear();
  };
}
