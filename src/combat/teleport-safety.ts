import * as THREE from 'three';

export interface TeleportSafetyParams {
  targetPosition: THREE.Vector3;
  launchDirection: THREE.Vector3;
  desiredDistance: number;
  wallClearance: number;
  arenaColliders: readonly THREE.Object3D[];
}

export interface TeleportArrivalResult {
  position: THREE.Vector3;
  rotatedToAvoidObstacle: boolean;
}

const CANDIDATE_ANGLES_RAD = [
  0,
  Math.PI / 6,
  -Math.PI / 6,
  Math.PI / 3,
  -Math.PI / 3,
  Math.PI / 2,
  -Math.PI / 2,
  (2 * Math.PI) / 3,
  (-2 * Math.PI) / 3,
  Math.PI,
];

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Raycasts against arena geometry before snapping behind a launched target's
 * opposite trajectory, rotating into open space near walls or city buildings.
 */
export class TeleportSafetyResolver {
  private readonly raycaster = new THREE.Raycaster();
  private readonly dirScratch = new THREE.Vector3();
  private readonly baseOpposite = new THREE.Vector3();

  public resolveArrival(params: TeleportSafetyParams): TeleportArrivalResult {
    this.baseOpposite.copy(params.launchDirection);
    if (this.baseOpposite.lengthSq() < 1e-6) {
      this.baseOpposite.set(0, 0, -1);
    } else {
      this.baseOpposite.normalize();
    }

    const totalCastDist = params.desiredDistance + params.wallClearance;
    const colliders = params.arenaColliders as THREE.Object3D[];

    for (let i = 0; i < CANDIDATE_ANGLES_RAD.length; i++) {
      const angle = CANDIDATE_ANGLES_RAD[i] ?? 0;
      this.dirScratch.copy(this.baseOpposite).applyAxisAngle(UP_AXIS, angle).normalize();

      this.raycaster.set(params.targetPosition, this.dirScratch);
      this.raycaster.near = 0.05;
      this.raycaster.far = totalCastDist;

      const hits = colliders.length > 0 ? this.raycaster.intersectObjects(colliders, true) : [];
      const firstHit = hits[0];
      if (!firstHit) {
        return {
          position: params.targetPosition
            .clone()
            .addScaledVector(this.dirScratch, params.desiredDistance),
          rotatedToAvoidObstacle: i > 0,
        };
      }
    }

    // Fallback: clamp along primary opposite vector with safety clearance
    return {
      position: params.targetPosition
        .clone()
        .addScaledVector(this.baseOpposite, Math.max(0.5, params.desiredDistance * 0.5)),
      rotatedToAvoidObstacle: true,
    };
  }
}
