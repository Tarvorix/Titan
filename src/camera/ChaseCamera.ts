import * as THREE from 'three';
import { HeightQuery } from '@/types/index';

export class ChaseCamera {
  private camera: THREE.PerspectiveCamera;
  private currentPosition: THREE.Vector3;
  private currentLookAt: THREE.Vector3;
  private getHeightAt: HeightQuery;

  // Commander's view: high above and behind, steep downward angle
  // X=0 centered, Y=120 high above (over twice Titan height), Z=-80 behind
  private readonly shoulderOffset = new THREE.Vector3(0, 120, -80);

  // Tactical mode: high overhead looking straight down
  private tacticalMode = false;
  private readonly tacticalHeight = 400;
  private readonly tacticalLookDownOffset = 0.01; // Tiny offset to avoid gimbal lock

  // Tactical camera pan offset (WASD panning in tactical mode)
  private panOffset = new THREE.Vector3();

  // Smooth transition blending
  private transitionAlpha = 0; // 0 = combat, 1 = tactical
  private readonly transitionSpeed = 3.0; // Blend speed (higher = faster)

  constructor(camera: THREE.PerspectiveCamera, _offset: THREE.Vector3, getHeightAt: HeightQuery) {
    this.camera = camera;
    this.currentPosition = new THREE.Vector3();
    this.currentLookAt = new THREE.Vector3();
    this.getHeightAt = getHeightAt;
  }

  setTacticalMode(enabled: boolean): void {
    this.tacticalMode = enabled;
  }

  isTacticalMode(): boolean {
    return this.tacticalMode;
  }

  setPanOffset(offset: THREE.Vector3): void {
    this.panOffset.copy(offset);
  }

  update(
    targetPosition: THREE.Vector3,
    targetHeading: number,
    aimYaw: number,
    aimPitch: number,
    deltaTime: number,
  ): void {
    // Update transition alpha toward target mode
    if (this.tacticalMode) {
      this.transitionAlpha = Math.min(1, this.transitionAlpha + this.transitionSpeed * deltaTime);
    } else {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - this.transitionSpeed * deltaTime);
    }

    // --- Combat camera position ---
    const cameraYaw = aimYaw;

    const rotatedOffset = this.shoulderOffset.clone();
    rotatedOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraYaw);

    const combatPosition = new THREE.Vector3()
      .copy(targetPosition)
      .add(rotatedOffset);

    // Ensure combat camera doesn't go below terrain
    const terrainAtCombat = this.getHeightAt(combatPosition.x, combatPosition.z);
    combatPosition.y = Math.max(combatPosition.y, terrainAtCombat + 5);

    // Combat look-at: uses aimPitch to control how far ahead camera looks on ground
    const pitchNormalized = aimPitch / (Math.PI / 4);
    const aimDistance = Math.max(5, 40 + pitchNormalized * 60);

    const lookAhead = new THREE.Vector3(0, 5, aimDistance);
    lookAhead.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraYaw);

    const combatLookAt = new THREE.Vector3()
      .copy(targetPosition)
      .add(lookAhead);

    // --- Tactical camera position (with pan offset for WASD panning) ---
    const tacticalPosition = new THREE.Vector3(
      targetPosition.x + this.panOffset.x,
      targetPosition.y + this.tacticalHeight,
      targetPosition.z + this.panOffset.z,
    );

    // Tactical look-at: straight down at panned position
    const tacticalLookAt = new THREE.Vector3(
      targetPosition.x + this.panOffset.x + this.tacticalLookDownOffset,
      targetPosition.y,
      targetPosition.z + this.panOffset.z + this.tacticalLookDownOffset,
    );

    // --- Blend between combat and tactical ---
    const desiredPosition = new THREE.Vector3().lerpVectors(
      combatPosition,
      tacticalPosition,
      this.transitionAlpha,
    );

    const desiredLookAt = new THREE.Vector3().lerpVectors(
      combatLookAt,
      tacticalLookAt,
      this.transitionAlpha,
    );

    // Smooth follow with exponential interpolation
    const posSmoothFactor = 1 - Math.exp(-8 * deltaTime);
    const lookSmoothFactor = 1 - Math.exp(-12 * deltaTime);

    this.currentPosition.lerp(desiredPosition, posSmoothFactor);
    this.currentLookAt.lerp(desiredLookAt, lookSmoothFactor);

    this.camera.position.copy(this.currentPosition);
    this.camera.lookAt(this.currentLookAt);
  }
}
