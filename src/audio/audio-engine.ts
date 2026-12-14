import { SfxPackBank, type SfxPackId, type SfxSoundId } from './sfx-packs.ts';

export interface SfxLayerOptions {
  /** Pitch jitter range (default +/-7.5% within Rule 04's +/-5-10% window). */
  pitchJitter?: number;
  gain?: number;
}

export type AudioElement = 'fire' | 'frost' | 'void' | 'neutral';

export type SfxPreviewKind = 'punch' | 'heavy' | 'whoosh' | 'parry' | 'black_flash';

/**
 * Pure Web Audio API Combat Audio Engine:
 * - Cinematic sample packs (A: FOLEY, B: ANIME) decoded with AudioContext.decodeAudioData()
 *   into AudioBuffers and played via AudioBufferSourceNode with +/-4% pitch variation.
 *   Zero `html5: true` / HTMLAudioElement usage. Procedural layers remain as a fallback
 *   until the buffers finish decoding.
 * - Unlocks AudioContext.resume() on first pointerdown/keydown.
 * - Routes all SFX through a master DynamicsCompressorNode to prevent clipping.
 * - Uses a single pre-baked white noise buffer + soft wave-shaper curve for 0-asset layered SFX.
 */
export class CombatAudioEngine {
  private context: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private distortionCurve: Float32Array<ArrayBuffer> | null = null;
  private unlocked = false;
  private masterVolume = 0.85;
  private activePack: SfxPackId = 'a';
  private readonly banks: Record<SfxPackId, SfxPackBank> = {
    a: new SfxPackBank('a'),
    b: new SfxPackBank('b'),
  };
  private readonly lastPlayAt = new Map<SfxSoundId, number>();

  /** Selects the active cinematic SFX pack and starts decoding it if needed. */
  public setSfxPack(pack: SfxPackId): void {
    this.activePack = pack;
    if (this.context) {
      void this.banks[pack].load(this.context).catch(() => undefined);
    }
  }

  public getSfxPack(): SfxPackId {
    return this.activePack;
  }

  /**
   * Creates the (suspended) AudioContext early and decodes both packs behind the loading
   * screen, active pack first, so the first hit never waits on a decode.
   */
  public preloadSfx(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve();
    const first = this.activePack;
    const second: SfxPackId = first === 'a' ? 'b' : 'a';
    return this.banks[first]
      .load(ctx)
      .then(() => this.banks[second].load(ctx))
      .catch((err: unknown) => {
        console.warn('[audio] SFX pack preload failed, using procedural fallback.', err);
      });
  }

  /** Plays a short preview of one sound class from the active pack (Settings audition). */
  public previewSfx(kind: SfxPreviewKind): void {
    if (kind === 'punch') this.playLightHit();
    else if (kind === 'heavy') this.playHeavyHit();
    else if (kind === 'whoosh') this.playWhoosh(true);
    else if (kind === 'parry') this.playParryPing();
    else this.playBlackFlash();
  }

  /** Plays one decoded pack sample; returns false when buffers are not ready yet. */
  private playSample(id: SfxSoundId, gain = 1): boolean {
    if (!this.isReady()) return false;
    const ctx = this.context!;
    const bank = this.banks[this.activePack];
    const buffer = bank.pick(id);
    if (!buffer) {
      void bank.load(ctx).catch(() => undefined);
      return false;
    }
    const now = ctx.currentTime;
    const last = this.lastPlayAt.get(id) ?? -1;
    if (now - last < 0.035) return true; // collapse exact duplicates inside one frame burst
    this.lastPlayAt.set(id, now);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.04;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.sfxBus!);
    src.start(now);
    return true;
  }

  public attachUnlockListener(): void {
    window.addEventListener('pointerdown', this.handleFirstUserGesture, { passive: true });
    window.addEventListener('keydown', this.handleFirstUserGesture);
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.context) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.context.currentTime, 0.015);
    }
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public playUiClick(): void {
    if (!this.isReady()) return;
    this.playCombatTone(640, 0.038, 'triangle', 0.11);
  }

  public playUiConfirm(): void {
    if (!this.isReady()) return;
    this.playCombatTone(520, 0.05, 'triangle', 0.14);
    this.playCombatTone(780, 0.075, 'sine', 0.12);
  }

  /** Computes playback rate multiplier with +/-5% to +/-10% pitch jitter. */
  public computeJitteredRate(options: SfxLayerOptions = {}): number {
    const jitter = Math.min(Math.max(options.pitchJitter ?? 0.075, 0.05), 0.1);
    return 1 + (Math.random() * 2 - 1) * jitter;
  }

  /** Legacy helper kept for compatibility; routes through DynamicsCompressorNode. */
  public playCombatTone(
    freqHz: number,
    durationSec = 0.08,
    waveform: OscillatorType = 'triangle',
    gainPeak = 0.22,
  ): void {
    if (!this.isReady()) return;
    const ctx = this.context!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const jitteredFreq = freqHz * this.computeJitteredRate();

    osc.type = waveform;
    osc.frequency.setValueAtTime(jitteredFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(35, jitteredFreq * 0.42), now + durationSec);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(this.sfxBus!);
    osc.start(now);
    osc.stop(now + durationSec + 0.015);
  }

  /** Layered light punch/kick impact: crisp transient slap + tight mid-low punch thump. */
  public playLightHit(): void {
    if (!this.isReady()) return;
    if (this.playSample('punch_light')) return;
    const rate = this.computeJitteredRate();
    this.playOscDrop(190 * rate, 62, 0.085, 'triangle', 0.26);
    this.playFilteredNoise(0.055, 'bandpass', 1750 * rate, 1.8, 0.18);
  }

  /** Layered heavy impact: punchy low sub-thump + mid crack + crisp noise burst. */
  public playHeavyHit(): void {
    if (!this.isReady()) return;
    if (this.playSample('hit_heavy')) return;
    const rate = this.computeJitteredRate();
    this.playOscDrop(135 * rate, 36, 0.16, 'sine', 0.36);
    this.playOscDrop(280 * rate, 88, 0.1, 'sawtooth', 0.16);
    this.playFilteredNoise(0.11, 'bandpass', 1200 * rate, 1.2, 0.28);
  }

  /** Medium impact (kicks, crosses, launchers): falls back to the light layer set. */
  public playMediumHit(): void {
    if (!this.isReady()) return;
    if (this.playSample('hit_medium')) return;
    this.playLightHit();
  }

  /** Guarded/blocked hit: dull forearm thud. */
  public playBlockHit(): void {
    if (!this.isReady()) return;
    if (this.playSample('block')) return;
    const rate = this.computeJitteredRate();
    this.playOscDrop(240 * rate, 110, 0.07, 'square', 0.13);
    this.playFilteredNoise(0.045, 'lowpass', 720 * rate, 1.0, 0.14);
  }

  /** Swing / air whoosh (light or heavy). */
  public playWhoosh(heavy = false): void {
    if (!this.isReady()) return;
    if (this.playSample(heavy ? 'whoosh_heavy' : 'whoosh_light')) return;
    const ctx = this.context!;
    const now = ctx.currentTime;
    const rate = this.computeJitteredRate();
    const dur = heavy ? 0.14 : 0.085;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = heavy ? 2.2 : 1.6;
    filter.frequency.setValueAtTime((heavy ? 700 : 1200) * rate, now);
    filter.frequency.exponentialRampToValueAtTime((heavy ? 240 : 480) * rate, now + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(heavy ? 0.22 : 0.13, now + dur * 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxBus!);
    src.start(now);
    src.stop(now + dur + 0.01);
  }

  /** High-speed FlashStep dash / teleport air cut. */
  public playDashWhoosh(): void {
    if (!this.isReady()) return;
    if (this.playSample('dash')) return;
    const rate = this.computeJitteredRate();
    this.playWhoosh(false);
    this.playOscDrop(540 * rate, 180, 0.11, 'triangle', 0.12);
  }

  /** Subtle sprint footstep thud. */
  public playFootstep(): void {
    if (!this.isReady()) return;
    const rate = this.computeJitteredRate();
    this.playOscDrop(115 * rate, 48, 0.04, 'sine', 0.07);
  }

  /** 4-frame Perfect Parry: bright metallic harmonic ring + sharp high transient. */
  public playParryPing(): void {
    if (!this.isReady()) return;
    if (this.playSample('parry')) return;
    const rate = this.computeJitteredRate({ pitchJitter: 0.05 });
    // Inharmonic metallic partials
    this.playBellPartial(1480 * rate, 0.26, 0.22);
    this.playBellPartial(2310 * rate, 0.22, 0.16);
    this.playBellPartial(3490 * rate, 0.15, 0.1);
    this.playFilteredNoise(0.035, 'highpass', 3200, 1.0, 0.16);
  }

  /** Guard Break shatter: crystalline crack + descending sub collapse. */
  public playGuardBreak(): void {
    if (!this.isReady()) return;
    if (this.playSample('guard_break')) return;
    const rate = this.computeJitteredRate();
    this.playOscDrop(160 * rate, 38, 0.28, 'sawtooth', 0.28);
    this.playFilteredNoise(0.22, 'highpass', 1800 * rate, 1.4, 0.3);
    this.playBellPartial(1950 * rate, 0.14, 0.12);
    this.playBellPartial(2780 * rate, 0.11, 0.09);
  }

  /** Evasive Cancel radial burst. */
  public playEvasiveBurst(): void {
    if (!this.isReady()) return;
    if (this.playSample('dash', 1.15)) return;
    const rate = this.computeJitteredRate();
    this.playOscDrop(680 * rate, 190, 0.16, 'triangle', 0.2);
    this.playFilteredNoise(0.14, 'bandpass', 2200 * rate, 1.4, 0.2);
  }

  /** Kai Fire crackle + warm roaring flare. */
  public playFireCrackle(): void {
    if (!this.isReady()) return;
    const rate = this.computeJitteredRate();
    this.playFilteredNoise(0.2, 'bandpass', 880 * rate, 0.9, 0.24);
    this.playFilteredNoise(0.12, 'highpass', 2800 * rate, 2.0, 0.14);
    this.playOscDrop(180 * rate, 75, 0.18, 'sawtooth', 0.12);
  }

  /** Sora Frost shimmering crystalline chime. */
  public playFrostChime(): void {
    if (!this.isReady()) return;
    const rate = this.computeJitteredRate({ pitchJitter: 0.06 });
    this.playBellPartial(1760 * rate, 0.22, 0.15);
    this.playBellPartial(2637 * rate, 0.2, 0.12);
    this.playBellPartial(3520 * rate, 0.16, 0.09);
    this.playFilteredNoise(0.09, 'highpass', 4200, 1.2, 0.08);
  }

  /** Vex Void ominous bass hum. */
  public playVoidHum(): void {
    if (!this.isReady()) return;
    const rate = this.computeJitteredRate({ pitchJitter: 0.05 });
    this.playOscDrop(92 * rate, 46, 0.26, 'sawtooth', 0.2);
    this.playOscDrop(96 * rate, 49, 0.26, 'sine', 0.22);
    this.playFilteredNoise(0.16, 'lowpass', 420, 2.5, 0.16);
  }

  /**
   * Signature Vex Black Flash: punchy bass-crack wave-shaper distortion impact
   * + high crimson lightning snap + brief BGM duck.
   */
  public playBlackFlash(): void {
    if (!this.isReady()) return;
    if (this.playSample('black_flash')) {
      this.duckBgm(0.8, 0.2);
      return;
    }
    const ctx = this.context!;
    const now = ctx.currentTime;
    const rate = this.computeJitteredRate({ pitchJitter: 0.05 });

    // 1. Distorted sub-bass bass-crack drop through WaveShaperNode
    const osc = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.distortionCurve!;
    shaper.oversample = '2x';

    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145 * rate, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.34);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.45, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(shaper);
    shaper.connect(env);
    env.connect(this.sfxBus!);
    osc.start(now);
    osc.stop(now + 0.38);

    // 2. Jagged crimson lightning crack
    this.playFilteredNoise(0.18, 'bandpass', 2400 * rate, 1.5, 0.35);
    this.playBellPartial(980 * rate, 0.14, 0.16);
    this.duckBgm(0.55, 0.2);
  }

  /** Elemental Awakening activation roar + BGM duck. */
  public playAwakeningRoar(element: AudioElement = 'neutral'): void {
    if (!this.isReady()) return;
    const rate = this.computeJitteredRate({ pitchJitter: 0.05 });
    this.playOscDrop(110 * rate, 38, 0.45, 'sawtooth', 0.28);
    if (element === 'fire') {
      this.playFireCrackle();
    } else if (element === 'frost') {
      this.playFrostChime();
    } else if (element === 'void') {
      this.playVoidHum();
    }
    this.duckBgm(0.65, 0.2);
  }

  /** Subtle clean synth cue for Round Start / KO / Match Win. */
  public playRoundCue(kind: 'start' | 'ko' | 'win'): void {
    if (!this.isReady()) return;
    if (kind === 'start') {
      this.playBellPartial(523.25, 0.18, 0.14);
      this.playBellPartial(783.99, 0.22, 0.14);
    } else if (kind === 'ko') {
      this.playOscDrop(140, 32, 0.38, 'sine', 0.34);
      this.playFilteredNoise(0.24, 'lowpass', 600, 1.0, 0.24);
    } else {
      this.playBellPartial(587.33, 0.22, 0.14);
      this.playBellPartial(880, 0.28, 0.14);
      this.playBellPartial(1174.66, 0.35, 0.12);
    }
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
      this.noiseBuffer = null;
      this.distortionCurve = null;
      this.unlocked = false;
    }
  }

  private isReady(): boolean {
    return Boolean(this.context && this.sfxBus && this.noiseBuffer && this.unlocked);
  }

  private playOscDrop(
    startHz: number,
    endHz: number,
    durationSec: number,
    waveform: OscillatorType,
    gainPeak: number,
  ): void {
    const ctx = this.context!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = waveform;
    osc.frequency.setValueAtTime(Math.max(20, startHz), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), now + durationSec);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(this.sfxBus!);
    osc.start(now);
    osc.stop(now + durationSec + 0.015);
  }

  private playBellPartial(freqHz: number, durationSec: number, gainPeak: number): void {
    const ctx = this.context!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqHz, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(this.sfxBus!);
    osc.start(now);
    osc.stop(now + durationSec + 0.015);
  }

  private playFilteredNoise(
    durationSec: number,
    filterType: BiquadFilterType,
    freqHz: number,
    q: number,
    gainPeak: number,
  ): void {
    const ctx = this.context!;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer!;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqHz, now);
    filter.Q.value = q;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainPeak, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxBus!);
    src.start(now);
    src.stop(now + durationSec + 0.015);
  }

  private ensureContext(): AudioContext | null {
    if (!this.context) {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx) {
        return null;
      }
      this.context = new AudioCtx({ latencyHint: 'interactive' });
      this.compressor = this.context.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.15;

      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.sfxBus = this.context.createGain();
      this.bgmBus = this.context.createGain();

      this.sfxBus.connect(this.compressor);
      this.bgmBus.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.context.destination);

      // Pre-bake 0.5s white noise buffer (0 GC during combat)
      const sampleCount = Math.floor(this.context.sampleRate * 0.5);
      this.noiseBuffer = this.context.createBuffer(1, sampleCount, this.context.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Pre-bake soft-clipping distortion curve for Black Flash bass-crack
      const curveLen = 256;
      const curve = new Float32Array(curveLen);
      const k = 24;
      for (let i = 0; i < curveLen; i++) {
        const x = (i * 2) / curveLen - 1;
        curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
      }
      this.distortionCurve = curve;
      void this.banks[this.activePack].load(this.context).catch(() => undefined);
    }
    return this.context;
  }

  private readonly handleFirstUserGesture = (): void => {
    if (!this.ensureContext() || !this.context) return;
    if (this.context.state === 'suspended') {
      void this.context.resume().then(() => {
        this.unlocked = true;
      });
    } else {
      this.unlocked = true;
    }
  };
}
