/**
 * Cinematic combat SFX packs (Web Audio buffers, decoded with AudioContext.decodeAudioData).
 *
 * PACK A "FOLEY": recorded CC0 impacts (Kenney Impact Sounds) layered with a sub chest thump.
 * PACK B "ANIME": synthesized heavy anime battle mix (whip-crack transients, deep sub, thunder).
 * Files are built offline by tools/audio/build-sfx-packs.cjs into public/audio/pack_<id>/.
 */
export type SfxPackId = 'a' | 'b';

export type SfxSoundId =
  | 'punch_light'
  | 'hit_medium'
  | 'hit_heavy'
  | 'whoosh_light'
  | 'whoosh_heavy'
  | 'block'
  | 'parry'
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
  parry: 2,
  guard_break: 1,
  dash: 2,
  black_flash: 1,
};

export const SFX_PACK_LABELS: Readonly<Record<SfxPackId, string>> = {
  a: 'A (FOLEY)',
  b: 'B (ANIME)',
};

export const SFX_SOUND_IDS = Object.keys(SFX_VARIANTS) as SfxSoundId[];

export function sfxFileUrl(pack: SfxPackId, id: SfxSoundId, variant: number): string {
  const base = import.meta.env.BASE_URL ?? '/';
  return `${base}audio/pack_${pack}/${id}_${variant}.ogg`;
}

export function parseSfxPack(raw: unknown, fallback: SfxPackId = 'a'): SfxPackId {
  return raw === 'a' || raw === 'b' ? raw : fallback;
}

/** Decoded buffers for one pack. */
export class SfxPackBank {
  public readonly pack: SfxPackId;
  private readonly buffers = new Map<SfxSoundId, AudioBuffer[]>();
  private readonly lastVariant = new Map<SfxSoundId, number>();
  private loadPromise: Promise<void> | null = null;

  constructor(pack: SfxPackId) {
    this.pack = pack;
  }

  public isLoaded(): boolean {
    return this.buffers.size === SFX_SOUND_IDS.length;
  }

  public load(ctx: BaseAudioContext): Promise<void> {
    if (!this.loadPromise) {
      this.loadPromise = Promise.all(
        SFX_SOUND_IDS.map(async (id) => {
          const list: AudioBuffer[] = [];
          for (let v = 1; v <= SFX_VARIANTS[id]; v++) {
            const res = await fetch(sfxFileUrl(this.pack, id, v));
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
