import * as THREE from 'three';
import {
  InputState,
  HeightQuery,
  LEFT_LANE_X,
  RIGHT_LANE_X,
  LANE_HALF_WIDTH,
  BASE_HALF_WIDTH,
  BASE_HALF_DEPTH,
  PLAYER_BASE_Z,
  ENEMY_BASE_Z,
} from '@/types/index';
import { TitanModel } from '@/titan/TitanModel';
import { degToRad } from '@/utils/MathUtils';

export class TitanController {
  private titanModel: TitanModel;
  private moveSpeed: number;
  private mapHalfSize: number;
  private heading = 0;
  private position: THREE.Vector3;
  private moving = false;
  private currentSpeed = 0;
  private groundOffset: number;
  private relativeMoveAngle = 0;
  private getHeightAt: HeightQuery;

  // MechWarrior-style fixed turn rates (degrees per second)
  // Legs turn toward movement direction at this rate when walking
  private readonly legTurnRate = degToRad(60);
  // Legs realign toward aim direction at this rate when stopped
  private readonly idleTurnRate = degToRad(45);

  constructor(titanModel: TitanModel, moveSpeed: number, _turnSpeed: number, mapSize: number, getHeightAt: HeightQuery) {
    this.titanModel = titanModel;
    this.moveSpeed = moveSpeed;
    this.mapHalfSize = mapSize / 2;
    this.position = titanModel.getPosition().clone();
    this.groundOffset = titanModel.getPosition().y;
    this.getHeightAt = getHeightAt;
  }

  private normalizeAngle(angle: number): number {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }

  private clampedTurn(angleDiff: number, maxTurn: number): number {
    return Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
  }

  /**
   * Check if a position is inside a valid area (lane corridor or base rectangle).
   * Hard constraint — Titans physically cannot move outside these areas.
   */
  private isInValidArea(x: number, z: number): boolean {
    // Inside a lane corridor?
    const distToLeftLane = Math.abs(x - LEFT_LANE_X);
    const distToRightLane = Math.abs(x - RIGHT_LANE_X);
    const distToNearestLane = Math.min(distToLeftLane, distToRightLane);
    if (distToNearestLane <= LANE_HALF_WIDTH) {
      return true;
    }

    // Inside player base rectangle?
    if (Math.abs(x) <= BASE_HALF_WIDTH && Math.abs(z - PLAYER_BASE_Z) <= BASE_HALF_DEPTH) {
      return true;
    }

    // Inside enemy base rectangle?
    if (Math.abs(x) <= BASE_HALF_WIDTH && Math.abs(z - ENEMY_BASE_Z) <= BASE_HALF_DEPTH) {
      return true;
    }

    return false;
  }

  /**
   * Get the nearest valid clamp target position for a point outside valid areas.
   * Returns the target point but does NOT snap — used by soft push.
   */
  private getClampTarget(x: number, z: number): { x: number; z: number } {
    if (this.isInValidArea(x, z)) {
      return { x, z };
    }

    // Find nearest valid x: snap to closest lane edge
    const leftLaneDist = Math.abs(x - LEFT_LANE_X);
    const rightLaneDist = Math.abs(x - RIGHT_LANE_X);

    let clampedX: number;
    if (leftLaneDist <= rightLaneDist) {
      // Snap to left lane
      clampedX = LEFT_LANE_X + Math.sign(x - LEFT_LANE_X) * Math.min(leftLaneDist, LANE_HALF_WIDTH);
    } else {
      // Snap to right lane
      clampedX = RIGHT_LANE_X + Math.sign(x - RIGHT_LANE_X) * Math.min(rightLaneDist, LANE_HALF_WIDTH);
    }

    // Check if clamped x puts us in a base
    if (Math.abs(clampedX) <= BASE_HALF_WIDTH) {
      if (Math.abs(z - PLAYER_BASE_Z) <= BASE_HALF_DEPTH) return { x: clampedX, z };
      if (Math.abs(z - ENEMY_BASE_Z) <= BASE_HALF_DEPTH) return { x: clampedX, z };
    }

    return { x: clampedX, z };
  }

  /**
   * Soft push toward the nearest valid area instead of snapping instantly.
   * Uses exponential spring force to gradually nudge position back in-bounds.
   */
  private softClampToValidArea(deltaTime: number): void {
    if (this.isInValidArea(this.position.x, this.position.z)) return;

    const clamped = this.getClampTarget(this.position.x, this.position.z);
    const pushStrength = 10.0; // How quickly to push back (higher = faster)
    const factor = 1 - Math.exp(-pushStrength * deltaTime);
    this.position.x += (clamped.x - this.position.x) * factor;
    this.position.z += (clamped.z - this.position.z) * factor;
  }

  update(inputState: InputState, deltaTime: number): void {
    // Compute movement direction from input
    const moveDir = new THREE.Vector3();

    if (inputState.moveForward) moveDir.z += 1;
    if (inputState.moveBackward) moveDir.z -= 1;
    if (inputState.moveLeft) moveDir.x += 1;
    if (inputState.moveRight) moveDir.x -= 1;

    this.moving = moveDir.lengthSq() > 0;

    if (this.moving) {
      moveDir.normalize();

      // Rotate movement direction by the aim yaw (move relative to where we're looking)
      const moveAngle = Math.atan2(moveDir.x, moveDir.z) + inputState.aimYaw;

      // Apply movement in the camera-relative direction
      this.currentSpeed = this.moveSpeed;
      const speed = this.currentSpeed * deltaTime;
      this.position.x += Math.sin(moveAngle) * speed;
      this.position.z += Math.cos(moveAngle) * speed;

      // Clamp to map bounds
      this.position.x = Math.max(-this.mapHalfSize, Math.min(this.mapHalfSize, this.position.x));
      this.position.z = Math.max(-this.mapHalfSize, Math.min(this.mapHalfSize, this.position.z));

      // Soft push back into valid areas (lanes + bases) — avoids jitter
      this.softClampToValidArea(deltaTime);

      // Angle between movement direction and current body heading
      const moveRelative = this.normalizeAngle(moveAngle - this.heading);

      // MechWarrior-style: legs turn toward movement direction only in forward hemisphere (±90°)
      // Beyond 90°, the Titan walks backward without spinning around
      if (Math.abs(moveRelative) <= Math.PI * 0.5) {
        const maxTurn = this.legTurnRate * deltaTime;
        this.heading += this.clampedTurn(moveRelative, maxTurn);
      }

      // Relative move angle for animator (recomputed after heading adjustment)
      this.relativeMoveAngle = this.normalizeAngle(moveAngle - this.heading);
    } else {
      this.currentSpeed = 0;
      this.relativeMoveAngle = 0;

      // When idle, legs slowly realign toward aim direction
      // This is MechWarrior behavior: mech faces where you're aiming when stopped
      const aimRelative = this.normalizeAngle(inputState.aimYaw - this.heading);
      const maxTurn = this.idleTurnRate * deltaTime;
      this.heading += this.clampedTurn(aimRelative, maxTurn);
    }

    // Apply position and rotation to model (terrain-relative)
    const terrainHeight = this.getHeightAt(this.position.x, this.position.z);
    this.position.y = terrainHeight + this.groundOffset;
    this.titanModel.setPosition(this.position.x, this.position.y, this.position.z);
    this.titanModel.setRotationY(this.heading);
  }

  setSpawnPosition(x: number, z: number, heading: number): void {
    this.position.x = x;
    this.position.z = z;
    this.heading = heading;

    // Apply terrain height
    const terrainHeight = this.getHeightAt(x, z);
    this.position.y = terrainHeight + this.groundOffset;

    // Sync model
    this.titanModel.setPosition(this.position.x, this.position.y, this.position.z);
    this.titanModel.setRotationY(this.heading);
  }

  getPosition(): THREE.Vector3 {
    return this.position;
  }

  getHeading(): number {
    return this.heading;
  }

  isMoving(): boolean {
    return this.moving;
  }

  getCurrentSpeed(): number {
    return this.currentSpeed;
  }

  getRelativeMoveAngle(): number {
    return this.relativeMoveAngle;
  }
}
