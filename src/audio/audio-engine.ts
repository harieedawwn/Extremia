export interface SfxLayerOptions {
  /** Pitch jitter range (default +/-7.5% within Rule 04's +/-5-10% window). */
  pitchJitter?: number;
  gain?: number;
}

/**
 * Pure Web Audio API combat audio engine stub:
 * - Unlocks AudioContext.resume() on first pointerdown.
 * - Routes all SFX through a master DynamicsCompressorNode to prevent multi-hit clipping.
 * - Never uses HTML5 Audio elements for combat SFX.
 */
export class CombatAudioEngine {
  private context: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private unlocked = false;

  public attachUnlockListener(): void {
    window.addEventListener('pointerdown', this.handleFirstUserGesture, { once: true });
    window.addEventListener('keydown', this.handleFirstUserGesture, { once: true });
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  /** Computes playback rate multiplier with +/-5% to +/-10% pitch jitter. */
  public computeJitteredRate(options: SfxLayerOptions = {}): number {
    const jitter = Math.min(Math.max(options.pitchJitter ?? 0.075, 0.05), 0.1);
    return 1 + (Math.random() * 2 - 1) * jitter;
  }

  /** Synthesizes a punchy zero-asset Web Audio combat SFX routed through DynamicsCompressorNode. */
  public playCombatTone(
    freqHz: number,
    durationSec = 0.08,
    waveform: OscillatorType = 'triangle',
    gainPeak = 0.22,
  ): void {
    if (!this.context || !this.sfxBus || !this.unlocked) {
      return;
    }
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const env = this.context.createGain();
    const jitteredFreq = freqHz * this.computeJitteredRate();

    osc.type = waveform;
    osc.frequency.setValueAtTime(jitteredFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(35, jitteredFreq * 0.42), now + durationSec);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  /** Briefly ducks BGM during Awakening or Black Flash impacts. */
  public duckBgm(durationSec = 0.45, targetGain = 0.25): void {
    if (!this.context || !this.bgmBus) {
      return;
    }
    const now = this.context.currentTime;
    this.bgmBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setTargetAtTime(targetGain, now, 0.02);
    this.bgmBus.gain.setTargetAtTime(1.0, now + durationSec, 0.12);
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.handleFirstUserGesture);
    window.removeEventListener('keydown', this.handleFirstUserGesture);
    if (this.context) {
      void this.context.close();
      this.context = null;
      this.compressor = null;
      this.sfxBus = null;
      this.bgmBus = null;
      this.unlocked = false;
    }
  }

  private readonly handleFirstUserGesture = (): void => {
    if (!this.context) {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx) {
        return;
      }
      this.context = new AudioCtx();
      this.compressor = this.context.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.15;

      this.sfxBus = this.context.createGain();
      this.bgmBus = this.context.createGain();

      this.sfxBus.connect(this.compressor);
      this.bgmBus.connect(this.compressor);
      this.compressor.connect(this.context.destination);
    }

    if (this.context.state === 'suspended') {
      void this.context.resume().then(() => {
        this.unlocked = true;
      });
    } else {
      this.unlocked = true;
    }
  };
}
