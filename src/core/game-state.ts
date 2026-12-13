export type GamePhase =
  | 'BOOT'
  | 'MAIN_MENU'
  | 'CHARACTER_SELECT'
  | 'LOADING'
  | 'IN_MATCH'
  | 'TRAINING'
  | 'PAUSED'
  | 'ROUND_OVER'
  | 'MATCH_OVER';

export type FighterId = 'kai' | 'sora' | 'vex';
export type ArenaId = 'city' | 'plains';
export type BotDifficulty = 'easy' | 'normal' | 'hard';
export type MatchFormat = 'bo3' | 'bo1';

export interface TrainingToggles {
  autoBlock: boolean;
  autoCounter: boolean;
  infiniteCooldown: boolean;
  instantAwakening: boolean;
  hitboxVisualizer: boolean;
  frameDataHud: boolean;
}

export interface MatchConfig {
  mode: 'vs_bot' | 'training';
  playerFighter: FighterId;
  opponentFighter: FighterId;
  arena: ArenaId;
  botDifficulty: BotDifficulty;
  format: MatchFormat;
  training: TrainingToggles;
}

export interface GameStateSnapshot {
  phase: GamePhase;
  matchConfig: MatchConfig;
}

export type GameStateListener = (state: Readonly<GameStateSnapshot>) => void;

const DEFAULT_MATCH_CONFIG: MatchConfig = {
  mode: 'vs_bot',
  playerFighter: 'kai',
  opponentFighter: 'vex',
  arena: 'city',
  botDifficulty: 'normal',
  format: 'bo3',
  training: {
    autoBlock: false,
    autoCounter: false,
    infiniteCooldown: false,
    instantAwakening: false,
    hitboxVisualizer: false,
    frameDataHud: false,
  },
};

export class GameStateManager {
  private state: GameStateSnapshot;
  private readonly listeners = new Set<GameStateListener>();

  constructor(initialPhase: GamePhase = 'BOOT') {
    this.state = {
      phase: initialPhase,
      matchConfig: {
        ...DEFAULT_MATCH_CONFIG,
        training: { ...DEFAULT_MATCH_CONFIG.training },
      },
    };
  }

  public getState(): Readonly<GameStateSnapshot> {
    return this.state;
  }

  public setPhase(phase: GamePhase): void {
    if (this.state.phase === phase) {
      return;
    }
    this.state = {
      ...this.state,
      phase,
    };
    this.emit();
  }

  public updateMatchConfig(partial: Partial<Omit<MatchConfig, 'training'>>): void {
    this.state = {
      ...this.state,
      matchConfig: {
        ...this.state.matchConfig,
        ...partial,
      },
    };
    this.emit();
  }

  public updateTrainingToggles(partial: Partial<TrainingToggles>): void {
    this.state = {
      ...this.state,
      matchConfig: {
        ...this.state.matchConfig,
        training: {
          ...this.state.matchConfig.training,
          ...partial,
        },
      },
    };
    this.emit();
  }

  public subscribe(listener: GameStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }
}
