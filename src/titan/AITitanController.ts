import * as THREE from 'three';
import { InputState, WeaponGroup, WEAPON_GROUPS, MuzzleRefs, Targetable, HeightQuery } from '@/types/index';
import { Faction } from '@/factions/Faction';
import { TitanEntity } from '@/titan/TitanEntity';
import { ProjectilePool } from '@/weapons/ProjectilePool';
import { BeamEffectPool } from '@/weapons/BeamEffect';

enum AIState {
  ADVANCE = 'advance',
  ENGAGE = 'engage',
  RETREAT = 'retreat',
}

export class AITitanController {
  private titanEntity: TitanEntity;
  private playerPositionRef: THREE.Vector3;

  // AI state machine
  private state: AIState = AIState.ADVANCE;
  private stateTimer = 0;

  // Strafe behavior
  private strafeDirection = 1; // 1 = left, -1 = right
  private strafeChangeTimer = 0;
  private readonly strafeChangeInterval = 3.0; // Change direction every 3s

  // Weapon firing
  private cooldowns: Record<WeaponGroup, number> = { 1: 0, 2: 0, 3: 0 };
  private currentWeaponGroup: WeaponGroup = 1;
  private weaponCycleTimer = 0;
  private readonly weaponCycleInterval = 2.0;

  // AI weapon systems (projectiles + beams)
  private projectilePool: ProjectilePool | null = null;
  private beamPool: BeamEffectPool | null = null;
  private getHeightAt: HeightQuery | null = null;

  // Distance thresholds
  private readonly engageMinDistance = 80;
  private readonly engageMaxDistance = 300;
  private readonly retreatHealthThreshold = 0.2;

  // Reusable vectors
  private tempDir = new THREE.Vector3();
  private tempOrigin = new THREE.Vector3();
  private tempBeamDir = new THREE.Vector3();
  private tempToTarget = new THREE.Vector3();
  private tempClosest = new THREE.Vector3();

  constructor(
    titanEntity: TitanEntity,
    playerPosition: THREE.Vector3,
  ) {
    this.titanEntity = titanEntity;
    this.playerPositionRef = playerPosition;
  }

  setWeaponSystems(
    projectilePool: ProjectilePool,
    beamPool: BeamEffectPool,
    getHeightAt: HeightQuery,
  ): void {
    this.projectilePool = projectilePool;
    this.beamPool = beamPool;
    this.getHeightAt = getHeightAt;
  }

  update(deltaTime: number, playerTargetable?: Targetable): InputState {
    this.stateTimer += deltaTime;

    // Update AI state based on distance and health
    const myPos = this.titanEntity.getPosition();
    const distance = myPos.distanceTo(this.playerPositionRef);
    const hullRatio = this.titanEntity.getHullHealthRatio();

    // State transitions
    if (hullRatio < this.retreatHealthThreshold) {
      this.state = AIState.RETREAT;
    } else if (distance > this.engageMaxDistance) {
      this.state = AIState.ADVANCE;
    } else if (distance >= this.engageMinDistance && distance <= this.engageMaxDistance) {
      this.state = AIState.ENGAGE;
    } else if (distance < this.engageMinDistance) {
      // Too close — back up a bit while still engaging
      this.state = AIState.ENGAGE;
    }

    // Update strafe timer
    this.strafeChangeTimer += deltaTime;
    if (this.strafeChangeTimer >= this.strafeChangeInterval) {
      this.strafeChangeTimer = 0;
      this.strafeDirection = Math.random() > 0.5 ? 1 : -1;
    }

    // Compute aim direction toward player
    this.tempDir.subVectors(this.playerPositionRef, myPos);
    const aimYaw = Math.atan2(this.tempDir.x, this.tempDir.z);

    // Compute aim pitch (look at player Titan center mass ~ 25m up)
    const horizontalDist = Math.sqrt(this.tempDir.x * this.tempDir.x + this.tempDir.z * this.tempDir.z);
    const heightDiff = (this.playerPositionRef.y + 25) - (myPos.y + 25);
    const aimPitch = -Math.atan2(heightDiff, horizontalDist);

    // Generate synthetic input based on state
    const input: InputState = {
      moveForward: false,
      moveBackward: false,
      moveLeft: false,
      moveRight: false,
      aimYaw,
      aimPitch,
      selectedWeaponGroup: this.currentWeaponGroup,
      fire: false,
      cycleTargetNext: false,
      cycleTargetPrev: false,
      summonTroops: false,
    };

    switch (this.state) {
      case AIState.ADVANCE:
        input.moveForward = true;
        break;

      case AIState.ENGAGE:
        // Strafe while in range
        if (this.strafeDirection > 0) {
          input.moveLeft = true;
        } else {
          input.moveRight = true;
        }
        // If too close, back up
        if (distance < this.engageMinDistance) {
          input.moveBackward = true;
          input.moveLeft = false;
          input.moveRight = false;
        }
        // Fire weapons when in range
        input.fire = true;
        break;

      case AIState.RETREAT:
        input.moveBackward = true;
        // Still fire while retreating if in range
        if (distance <= this.engageMaxDistance) {
          input.fire = true;
        }
        break;
    }

    // Decrement weapon cooldowns
    for (const group of [1, 2, 3] as WeaponGroup[]) {
      this.cooldowns[group] = Math.max(0, this.cooldowns[group] - deltaTime);
    }

    // Cycle weapon groups
    this.weaponCycleTimer += deltaTime;
    if (this.weaponCycleTimer >= this.weaponCycleInterval) {
      this.weaponCycleTimer = 0;
      // Prioritize weapons based on distance
      if (distance > 200) {
        this.currentWeaponGroup = 1; // Main cannons at range
      } else if (distance > 100) {
        this.currentWeaponGroup = 2; // Shoulder cannons mid-range
      } else {
        this.currentWeaponGroup = 3; // Side guns up close
      }
      input.selectedWeaponGroup = this.currentWeaponGroup;
    }

    // Fire weapons
    if (input.fire && this.projectilePool) {
      this.fireWeapons(deltaTime, playerTargetable);
    }

    return input;
  }

  private fireWeapons(deltaTime: number, playerTargetable?: Targetable): void {
    // Try to fire current weapon group if off cooldown
    const group = this.currentWeaponGroup;
    if (this.cooldowns[group] > 0) return;

    const config = WEAPON_GROUPS[group];
    const muzzles = this.titanEntity.model.getMuzzles();

    // Aim at player position (center mass)
    const aimPoint = this.playerPositionRef.clone();
    aimPoint.y += 25; // Aim at player Titan center mass

    if (config.isBeam) {
      this.fireBeamGroup(config, muzzles, aimPoint, playerTargetable);
    } else {
      this.fireProjectileGroup(config, muzzles, aimPoint);
    }

    this.cooldowns[group] = config.cooldown;
  }

  private fireBeamGroup(
    config: typeof WEAPON_GROUPS[WeaponGroup],
    muzzles: MuzzleRefs,
    aimPoint: THREE.Vector3,
    playerTargetable?: Targetable,
  ): void {
    if (!this.beamPool) return;

    for (const muzzleName of config.muzzles) {
      const muzzle = muzzles[muzzleName as keyof MuzzleRefs];
      if (!muzzle) continue;

      muzzle.getWorldPosition(this.tempOrigin);

      // Direction from muzzle toward aim point
      this.tempBeamDir.subVectors(aimPoint, this.tempOrigin).normalize();

      // Hitscan: check if beam hits the player Titan
      let hitPoint = aimPoint.clone();

      if (playerTargetable && playerTargetable.isAlive()) {
        const targetPos = playerTargetable.getPosition();
        const targetRadius = playerTargetable.getRadius();

        // Project target center onto beam line
        this.tempToTarget.subVectors(targetPos, this.tempOrigin);
        const projLength = this.tempToTarget.dot(this.tempBeamDir);

        if (projLength > 0) {
          // Closest point on beam to target center
          this.tempClosest
            .copy(this.tempBeamDir)
            .multiplyScalar(projLength)
            .add(this.tempOrigin);

          const perpDist = this.tempClosest.distanceTo(targetPos);

          // Hit if within target radius + beam thickness tolerance
          if (perpDist <= targetRadius + 1.5) {
            playerTargetable.takeDamage(config.damage);
            hitPoint.copy(this.tempClosest);
          }
        }
      }

      // Show beam visual from muzzle to hit point
      this.beamPool.fire(this.tempOrigin.clone(), hitPoint, config.projectileColor);
    }
  }

  private fireProjectileGroup(
    config: typeof WEAPON_GROUPS[WeaponGroup],
    muzzles: MuzzleRefs,
    aimPoint: THREE.Vector3,
  ): void {
    if (!this.projectilePool) return;

    for (const muzzleName of config.muzzles) {
      const muzzle = muzzles[muzzleName as keyof MuzzleRefs];
      if (!muzzle) continue;

      muzzle.getWorldPosition(this.tempOrigin);

      // Direction from muzzle toward the aim point (convergence)
      this.tempDir.subVectors(aimPoint, this.tempOrigin).normalize();
      const velocity = this.tempDir.clone().multiplyScalar(config.projectileSpeed);

      this.projectilePool.acquire(
        this.tempOrigin.clone(),
        velocity,
        5, // lifetime in seconds
        config.damage,
        config.projectileColor,
        config.projectileScale,
        Faction.ENEMY,
      );
    }
  }
}
