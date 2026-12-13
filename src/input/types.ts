export type CombatAction =
  | 'dash_evasive'
  | 'lock_on'
  | 'm1'
  | 'heavy'
  | 'block'
  | 'special_1'
  | 'special_2'
  | 'special_3'
  | 'special_4'
  | 'special_5'
  | 'awakening';

export interface BufferedAction {
  action: CombatAction;
  remainingFrames: number;
}

export interface InputSnapshot {
  moveX: number;
  moveZ: number;
  holdingBlock: boolean;
  holdingJumpUp: boolean;
  bufferedActions: readonly BufferedAction[];
}
