import * as THREE from 'three';

export type ImpactFramePhase = 'NONE' | 'INVERT_FRAME_0' | 'MONOCHROME_FRAME_1_2';

export interface CombatJuiceState {
  fovOffsetDeg: number;
  shakePitchRad: number;
  shakeYawRad: number;
  shakeRollRad: number;
  recoilOffset: THREE.Vector3;
  speedLineIntensity: number;
  impactFramePhase: ImpactFramePhase;
}

/**
 * CombatJuiceController stub:
 * Manages directional recoil spring, FOV punch (-5..-10 deg hit, +8..+12 deg dash),
 * trauma^2 rotational shake, speed-lines, and Zero-FBO Impact Frame phases.
 */
export class CombatJuiceController {
  private trauma = 0;
  private fovOffsetDeg = 0;
  private speedLineIntensity = 0;
  private impactFramesRemaining = 0;
  private impactFramesTotal = 0;
  private impactFrameTimerSec = 0;

  private readonly recoilPos = new THREE.Vector3();
  private readonly recoilVel = new THREE.Vector3();
  private shakeClock = 0;

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  public triggerHitFovPunch(degrees = -7): void {
    this.fovOffsetDeg = THREE.MathUtils.clamp(degrees, -10, -5);
  }

  public triggerDashFovPunch(degrees = 10): void {
    this.fovOffsetDeg = THREE.MathUtils.clamp(degrees, 8, 12);
    this.speedLineIntensity = 1;
  }

  public applyDirectionalRecoil(direction: THREE.Vector3, impulse: number): void {
    this.recoilVel.addScaledVector(direction, impulse);
  }

  public triggerImpactFrames(frameCount = 3): void {
    this.impactFramesTotal = Math.min(Math.max(frameCount, 2), 3);
    this.impactFramesRemaining = this.impactFramesTotal;
    this.impactFrameTimerSec = 0;
  }

  public step(dtSec: number): CombatJuiceState {
    this.shakeClock += dtSec * 42;
    this.trauma = Math.max(0, this.trauma - dtSec * 2.4);
    this.fovOffsetDeg = THREE.MathUtils.lerp(this.fovOffsetDeg, 0, Math.min(1, dtSec * 12));
    this.speedLineIntensity = Math.max(0, this.speedLineIntensity - dtSec * 3.5);

    // Critically damped recoil spring
    const stiffness = 120;
    const damping = 18;
    this.recoilVel.addScaledVector(this.recoilPos, -stiffness * dtSec);
    this.recoilVel.multiplyScalar(Math.max(0, 1 - damping * dtSec));
    this.recoilPos.addScaledVector(this.recoilVel, dtSec);

    let impactFramePhase: ImpactFramePhase = 'NONE';
    if (this.impactFramesRemaining > 0) {
      impactFramePhase =
        this.impactFramesRemaining === this.impactFramesTotal
          ? 'INVERT_FRAME_0'
          : 'MONOCHROME_FRAME_1_2';

      // Canonical 60Hz frame hold (~20ms per impact frame => 2-3 frames = 40-60ms inside peak hitstop)
      const frameHoldSec = 1 / 50;
      this.impactFrameTimerSec += Math.max(dtSec, 1 / 60);
      while (this.impactFrameTimerSec >= frameHoldSec && this.impactFramesRemaining > 0) {
        this.impactFrameTimerSec -= frameHoldSec;
        this.impactFramesRemaining--;
      }
    }

    const shakeMag = this.trauma * this.trauma * 0.045;
    return {
      fovOffsetDeg: this.fovOffsetDeg,
      shakePitchRad: Math.sin(this.shakeClock * 1.3) * shakeMag,
      shakeYawRad: Math.cos(this.shakeClock * 1.7) * shakeMag,
      shakeRollRad: Math.sin(this.shakeClock * 2.1) * shakeMag * 1.25,
      recoilOffset: this.recoilPos,
      speedLineIntensity: this.speedLineIntensity,
      impactFramePhase,
    };
  }
}
