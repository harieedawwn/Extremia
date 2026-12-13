import type { ActiveHitbox, HitResolution, HurtboxVolume } from './types.ts';

/**
 * Deterministic sphere-vs-sphere hitbox/hurtbox overlap resolver with immediate
 * owner hitbox flush on interrupt or animation cancel.
 */
export class HitboxSystem {
  private readonly activeHitboxes = new Map<string, ActiveHitbox>();

  public registerHitbox(hitbox: ActiveHitbox): void {
    this.activeHitboxes.set(hitbox.id, hitbox);
  }

  public updateHitboxCenter(id: string, center: { x: number; y: number; z: number }): void {
    const hitbox = this.activeHitboxes.get(id);
    if (hitbox) {
      hitbox.volume.center.set(center.x, center.y, center.z);
    }
  }

  public removeHitbox(id: string): void {
    this.activeHitboxes.delete(id);
  }

  /** Immediately flushes all open hitboxes belonging to a fighter on cancel/hitstun. */
  public flushOwnerHitboxes(ownerId: string): void {
    for (const [id, hitbox] of this.activeHitboxes) {
      if (hitbox.ownerId === ownerId) {
        this.activeHitboxes.delete(id);
      }
    }
  }

  public evaluate(hurtboxes: readonly HurtboxVolume[]): HitResolution[] {
    const hits: HitResolution[] = [];

    for (const hitbox of this.activeHitboxes.values()) {
      for (const hurtbox of hurtboxes) {
        if (hurtbox.invulnerable || hurtbox.ownerId === hitbox.ownerId) {
          continue;
        }
        if (hitbox.hitTargets.has(hurtbox.ownerId)) {
          continue;
        }

        const combinedRadius = hitbox.volume.radius + hurtbox.volume.radius;
        const distSq = hitbox.volume.center.distanceToSquared(hurtbox.volume.center);
        if (distSq <= combinedRadius * combinedRadius) {
          hitbox.hitTargets.add(hurtbox.ownerId);
          hits.push({
            hitboxId: hitbox.id,
            attackerId: hitbox.ownerId,
            defenderId: hurtbox.ownerId,
            damage: hitbox.damage,
            guardDamage: hitbox.guardDamage,
            hitstopMs: hitbox.hitstopMs,
            guardBreaks: hitbox.guardBreaks,
          });
        }
      }
    }

    return hits;
  }

  public getActiveCount(): number {
    return this.activeHitboxes.size;
  }
}
