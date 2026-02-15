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

  constructor(camera: THREE.PerspectiveCamera, _offset: THREE.Vector3, getHeightAt: HeightQuery) {
    this.camera = camera;
    this.currentPosition = new THREE.Vector3();
    this.currentLookAt = new THREE.Vector3();
    this.getHeightAt = getHeightAt;
  }

  update(
    targetPosition: THREE.Vector3,
    targetHeading: number,
    aimYaw: number,
    aimPitch: number,
    deltaTime: number,
  ): void {
    // Camera orbits based on aim direction, not body heading
    const cameraYaw = aimYaw;

    // Rotate shoulder offset by the aim yaw
    const rotatedOffset = this.shoulderOffset.clone();
    rotatedOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraYaw);

    const desiredPosition = new THREE.Vector3()
      .copy(targetPosition)
      .add(rotatedOffset);

    // Ensure camera doesn't go below terrain
    const terrainAtCamera = this.getHeightAt(desiredPosition.x, desiredPosition.z);
    desiredPosition.y = Math.max(desiredPosition.y, terrainAtCamera + 5);

    // aimPitch controls how far ahead the camera looks on the ground
    // Mouse up (positive pitch) = aim farther, mouse down = aim closer
    // pitchNormalized: -1 (aim close) to +1 (aim far)
    const pitchNormalized = aimPitch / (Math.PI / 4);
    const aimDistance = Math.max(5, 40 + pitchNormalized * 60);

    // Dynamic look-at: Y=5 (near ground), Z=aimDistance (variable depth)
    const lookAhead = new THREE.Vector3(0, 5, aimDistance);
    lookAhead.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraYaw);

    const desiredLookAt = new THREE.Vector3()
      .copy(targetPosition)
      .add(lookAhead);

    // Smooth follow with exponential interpolation
    const posSmoothFactor = 1 - Math.exp(-8 * deltaTime);
    const lookSmoothFactor = 1 - Math.exp(-12 * deltaTime);

    this.currentPosition.lerp(desiredPosition, posSmoothFactor);
    this.currentLookAt.lerp(desiredLookAt, lookSmoothFactor);

    this.camera.position.copy(this.currentPosition);
    this.camera.lookAt(this.currentLookAt);
  }
}
