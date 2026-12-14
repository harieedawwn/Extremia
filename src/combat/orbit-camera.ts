import * as THREE from 'three';
import type { CombatJuiceState } from '../vfx/combat-juice-controller.ts';

export interface OrbitCameraConfig {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
  baseFovDeg?: number;
  distance?: number;
  minPitchRad?: number;
  maxPitchRad?: number;
}

export interface OrbitCameraUpdateParams {
  dt: number;
  playerPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  lockedOn: boolean;
  colliders: THREE.Object3D[];
  juice: CombatJuiceState;
  orbitKeyDeltaX?: number;
  orbitKeyDeltaY?: number;
}

function wrapAngleRad(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * 3rd-Person Orbit Camera with:
 * - Smooth 360 deg pointer-drag & arrow-key orbit
 * - Q Lock-on framing over P1's shoulder toward P2
 * - Arena pillar/wall raycast anti-clipping
 * - CombatJuiceController integration (recoil spring, FOV punch, trauma^2 shake)
 */
export class OrbitCameraController {
  public readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly baseFovDeg: number;
  private distance: number;
  private readonly minPitchRad: number;
  private readonly maxPitchRad: number;

  /** Camera forward yaw in world XZ (0 = looking along +Z). */
  private forwardYaw = 0.26;
  private pitch = 0.24;

  private isDragging = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private attached = false;
  private titleOrbitAngle = 0.38;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pivotPos = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly desiredCamPos = new THREE.Vector3();
  private readonly finalCamPos = new THREE.Vector3();
  private readonly forwardVec = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly rayDir = new THREE.Vector3();
  private readonly shakeEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly shakeQuat = new THREE.Quaternion();

  constructor(config: OrbitCameraConfig) {
    this.camera = config.camera;
    this.domElement = config.domElement;
    this.baseFovDeg = config.baseFovDeg ?? 50;
    this.distance = config.distance ?? 5.4;
    this.minPitchRad = config.minPitchRad ?? -0.18;
    this.maxPitchRad = config.maxPitchRad ?? 0.95;
  }

  public attach(): void {
    if (this.attached) return;
    this.attached = true;
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  public detach(): void {
    if (!this.attached) return;
    this.attached = false;
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.isDragging = false;
    this.activePointerId = null;
  }

  public getForwardYaw(): number {
    return this.forwardYaw;
  }

  /**
   * Computes camera-basis ground forward and right vectors (world XZ, unit length).
   */
  public getGroundBasis(outForward: THREE.Vector3, outRight: THREE.Vector3): void {
    outForward.set(Math.sin(this.forwardYaw), 0, Math.cos(this.forwardYaw)).normalize();
    // forward x up(+Y) = right
    outRight.set(-outForward.z, 0, outForward.x).normalize();
  }

  public setOrbit(forwardYawRad: number, pitchRad: number, distance?: number): void {
    this.forwardYaw = wrapAngleRad(forwardYawRad);
    this.pitch = THREE.MathUtils.clamp(pitchRad, this.minPitchRad, this.maxPitchRad);
    if (distance !== undefined) {
      this.distance = THREE.MathUtils.clamp(distance, 2.2, 11.0);
    }
  }

  /**
   * Gently orbits around the midpoint of the two idle fighters for the live 3D Title & Select screens.
   */
  public updateTitleOrbit(
    dt: number,
    p1Pos: THREE.Vector3,
    p2Pos: THREE.Vector3,
  ): void {
    this.titleOrbitAngle = wrapAngleRad(this.titleOrbitAngle + dt * 0.16);
    const midX = (p1Pos.x + p2Pos.x) * 0.5;
    const midZ = (p1Pos.z + p2Pos.z) * 0.5;
    const radius = 6.2;
    const camX = midX + Math.sin(this.titleOrbitAngle) * radius;
    const camZ = midZ + Math.cos(this.titleOrbitAngle) * radius;
    const camY = 2.15 + Math.sin(this.titleOrbitAngle * 0.7) * 0.18;

    this.camera.position.set(camX, camY, camZ);
    this.lookTarget.set(midX, 1.28, midZ);
    this.camera.lookAt(this.lookTarget);

    if (Math.abs(this.camera.fov - this.baseFovDeg) > 0.05) {
      this.camera.fov = this.baseFovDeg;
      this.camera.updateProjectionMatrix();
    }
  }

  public update(params: OrbitCameraUpdateParams): void {
    const {
      dt,
      playerPos,
      targetPos,
      lockedOn,
      colliders,
      juice,
      orbitKeyDeltaX = 0,
      orbitKeyDeltaY = 0,
    } = params;

    if (!lockedOn) {
      if (orbitKeyDeltaX !== 0) {
        this.forwardYaw = wrapAngleRad(this.forwardYaw - orbitKeyDeltaX * dt * 2.2);
      }
      if (orbitKeyDeltaY !== 0) {
        this.pitch = THREE.MathUtils.clamp(
          this.pitch + orbitKeyDeltaY * dt * 1.4,
          this.minPitchRad,
          this.maxPitchRad,
        );
      }
    } else {
      // Smoothly frame P1 over shoulder toward P2 when Locked-On
      const dx = targetPos.x - playerPos.x;
      const dz = targetPos.z - playerPos.z;
      if (dx * dx + dz * dz > 1e-4) {
        const desiredYaw = Math.atan2(dx, dz) + 0.14;
        const deltaYaw = wrapAngleRad(desiredYaw - this.forwardYaw);
        this.forwardYaw = wrapAngleRad(
          this.forwardYaw + deltaYaw * Math.min(1, dt * 8.5),
        );
      }
      this.pitch = THREE.MathUtils.lerp(this.pitch, 0.22, Math.min(1, dt * 6));
    }

    this.getGroundBasis(this.forwardVec, this.rightVec);

    // Chest-height orbit pivot on P1
    this.pivotPos.set(playerPos.x, playerPos.y + 1.42, playerPos.z);

    const horizDist = Math.cos(this.pitch) * this.distance;
    const vertDist = Math.sin(this.pitch) * this.distance;
    const shoulderOffset = lockedOn ? 0.62 : 0.28;

    this.desiredCamPos
      .copy(this.pivotPos)
      .addScaledVector(this.forwardVec, -horizDist)
      .addScaledVector(this.rightVec, shoulderOffset);
    this.desiredCamPos.y = Math.max(0.45, this.pivotPos.y + vertDist);

    // Wall / pillar raycast anti-clipping from P1 chest pivot to desired camera position
    this.rayDir.subVectors(this.desiredCamPos, this.pivotPos);
    const fullDist = this.rayDir.length();
    this.finalCamPos.copy(this.desiredCamPos);

    if (fullDist > 0.05 && colliders.length > 0) {
      this.rayDir.divideScalar(fullDist);
      this.raycaster.set(this.pivotPos, this.rayDir);
      this.raycaster.near = 0.05;
      this.raycaster.far = fullDist;
      const hits = this.raycaster.intersectObjects(colliders, false);
      const firstHit = hits[0];
      if (firstHit && firstHit.distance < fullDist) {
        const safeDist = Math.max(0.85, firstHit.distance - 0.36);
        this.finalCamPos.copy(this.pivotPos).addScaledVector(this.rayDir, safeDist);
      }
    }

    // Apply directional recoil spring offset from CombatJuiceController
    this.finalCamPos.add(juice.recoilOffset);
    this.finalCamPos.y = Math.max(0.4, this.finalCamPos.y);

    // Look target blends toward opponent during Lock-on
    if (lockedOn) {
      this.lookTarget.set(
        THREE.MathUtils.lerp(playerPos.x, targetPos.x, 0.42),
        1.32,
        THREE.MathUtils.lerp(playerPos.z, targetPos.z, 0.42),
      );
    } else {
      this.lookTarget
        .copy(this.pivotPos)
        .addScaledVector(this.forwardVec, 2.2)
        .addScaledVector(this.rightVec, 0.15);
      this.lookTarget.y = 1.28;
    }

    this.camera.position.copy(this.finalCamPos);
    this.camera.lookAt(this.lookTarget);

    // Apply trauma^2 rotational camera shake
    if (
      Math.abs(juice.shakePitchRad) > 1e-5 ||
      Math.abs(juice.shakeYawRad) > 1e-5 ||
      Math.abs(juice.shakeRollRad) > 1e-5
    ) {
      this.shakeEuler.set(juice.shakePitchRad, juice.shakeYawRad, juice.shakeRollRad, 'YXZ');
      this.shakeQuat.setFromEuler(this.shakeEuler);
      this.camera.quaternion.multiply(this.shakeQuat);
    }

    // Apply FOV punch (-5..-10 deg on hit, +8..+12 deg on dash)
    const targetFov = THREE.MathUtils.clamp(this.baseFovDeg + juice.fovOffsetDeg, 36, 72);
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (e.target !== this.domElement) return;
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    if (this.activePointerId !== null) return;
    this.isDragging = true;
    this.activePointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    this.forwardYaw = wrapAngleRad(this.forwardYaw - dx * 0.0065);
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + dy * 0.005,
      this.minPitchRad,
      this.maxPitchRad,
    );
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    this.distance = THREE.MathUtils.clamp(this.distance + e.deltaY * 0.003, 2.8, 9.5);
  };
}
