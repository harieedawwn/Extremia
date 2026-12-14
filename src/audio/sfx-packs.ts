/**
 * Cinematic combat SFX (Web Audio buffers, decoded with AudioContext.decodeAudioData).
 *
 * Anime battle mix: whip-crack transients, deep sub punches, ground-slam rumble and a
 * distorted spatial thunder crack for Black Flash. Built offline by
 * tools/audio/build-sfx-packs.cjs into public/audio/sfx/.
 */
export type SfxSoundId =
  | 'punch_light'
  | 'hit_medium'
  | 'hit_heavy'
  | 'whoosh_light'
  | 'whoosh_heavy'
  | 'block'
  | 'guard_break'
  | 'dash'
  | 'black_flash';

/** Variant count per sound (must match tools/audio/build-sfx-packs.cjs). */
export const SFX_VARIANTS: Readonly<Record<SfxSoundId, number>> = {
  punch_light: 3,
  hit_medium: 3,
  hit_heavy: 3,
  whoosh_light: 3,
  whoosh_heavy: 3,
  block: 2,
  guard_break: 1,
  dash: 2,
  black_flash: 1,
};

export const SFX_SOUND_IDS = Object.keys(SFX_VARIANTS) as SfxSoundId[];

export function sfxFileUrl(id: SfxSoundId, variant: number): string {
  const base = import.meta.env.BASE_URL ?? '/';
  return `${base}audio/sfx/${id}_${variant}.ogg`;
}

/** Decoded combat SFX buffers. */
export class SfxBank {
  private readonly buffers = new Map<SfxSoundId, AudioBuffer[]>();
  private readonly lastVariant = new Map<SfxSoundId, number>();
  private loadPromise: Promise<void> | null = null;

  public isLoaded(): boolean {
    return this.buffers.size === SFX_SOUND_IDS.length;
  }

  public load(ctx: BaseAudioContext): Promise<void> {
    if (!this.loadPromise) {
      this.loadPromise = Promise.all(
        SFX_SOUND_IDS.map(async (id) => {
          const list: AudioBuffer[] = [];
          for (let v = 1; v <= SFX_VARIANTS[id]; v++) {
            const res = await fetch(sfxFileUrl(id, v));
            if (!res.ok) throw new Error(`SFX fetch failed: ${res.status} ${res.url}`);
            list.push(await ctx.decodeAudioData(await res.arrayBuffer()));
          }
          this.buffers.set(id, list);
        }),
      ).then(() => undefined);
      this.loadPromise.catch(() => {
        // Allow a later retry (e.g. offline first launch before the service worker cached files)
        this.loadPromise = null;
      });
    }
    return this.loadPromise;
  }

  /** Returns a variant, never the same one twice in a row. */
  public pick(id: SfxSoundId): AudioBuffer | null {
    const list = this.buffers.get(id);
    if (!list || list.length === 0) return null;
    let idx = Math.floor(Math.random() * list.length);
    const last = this.lastVariant.get(id);
    if (list.length > 1 && idx === last) idx = (idx + 1) % list.length;
    this.lastVariant.set(id, idx);
    return list[idx] ?? null;
  }
}
