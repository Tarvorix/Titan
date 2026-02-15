import * as THREE from 'three';
import {
  InputState,
  WeaponGroup,
  WEAPON_GROUPS,
  MuzzleRefs,
  Targetable,
  HeightQuery,
  LEFT_LANE_X,
  RIGHT_LANE_X,
  LANE_HALF_WIDTH,
  PLAYER_BASE_Z,
  ENEMY_BASE_Z,
} from '@/types/index';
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

  // Distance thresholds with hysteresis to prevent oscillation
  private readonly engageMinDistance = 80;
  private readonly engageEnterDistance = 280;  // Enter ENGAGE when closer than this
  private readonly engageExitDistance = 320;   // Leave ENGAGE (back to ADVANCE) when farther than this
  private readonly retreatHealthThreshold = 0.2;

  // Lane-aware pathfinding
  private assignedLaneX: number; // X coordinate of assigned lane center
  private laneWaypoints: THREE.Vector3[]; // Waypoints down the assigned lane toward the player
  private currentWaypointIndex = 0;
  private readonly waypointReachDistance = 30; // How close to a waypoint before advancing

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

    // Assign lane based on initial spawn position (pick nearest lane)
    const myPos = this.titanEntity.getPosition();
    const distToLeft = Math.abs(myPos.x - LEFT_LANE_X);
    const distToRight = Math.abs(myPos.x - RIGHT_LANE_X);
    this.assignedLaneX = distToLeft <= distToRight ? LEFT_LANE_X : RIGHT_LANE_X;

    // Build waypoints from enemy base down the lane toward the player base
    this.laneWaypoints = [
      new THREE.Vector3(this.assignedLaneX, 0, ENEMY_BASE_Z - 80),
      new THREE.Vector3(this.assignedLaneX, 0, ENEMY_BASE_Z / 2),
      new THREE.Vector3(this.assignedLaneX, 0, 0), // Mid-map nexus area
      new THREE.Vector3(this.assignedLaneX, 0, PLAYER_BASE_Z / 2),
      new THREE.Vector3(this.assignedLaneX, 0, PLAYER_BASE_Z + 80),
    ];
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

    // State transitions with hysteresis to prevent oscillation
    if (hullRatio < this.retreatHealthThreshold) {
      this.state = AIState.RETREAT;
    } else if (this.state === AIState.ADVANCE && distance <= this.engageEnterDistance) {
      this.state = AIState.ENGAGE;
    } else if (this.state === AIState.ENGAGE && distance > this.engageExitDistance) {
      this.state = AIState.ADVANCE;
    } else if (this.state === AIState.RETREAT && hullRatio >= this.retreatHealthThreshold + 0.1) {
      // Recover from retreat with a small buffer
      this.state = distance <= this.engageEnterDistance ? AIState.ENGAGE : AIState.ADVANCE;
    }

    // Check lane switching during ADVANCE only (don't switch mid-combat)
    if (this.state === AIState.ADVANCE) {
      this.checkLaneSwitch(this.playerPositionRef);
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
      lockTarget: false,
      cycleUnitType: false,
      // AI does not use tactical mode
      toggleTactical: false,
      tacticalMode: false,
      tacticalClick: null,
      orderHotkey: null,
      // AI does not use player abilities
      activateHold: false,
      activateOvercharge: false,
    };

    switch (this.state) {
      case AIState.ADVANCE:
        this.advanceAlongLane(input, myPos);
        break;

      case AIState.ENGAGE: {
        // Check lane boundary before strafing — reverse if near edge
        const laneEdgeDist = LANE_HALF_WIDTH - Math.abs(myPos.x - this.assignedLaneX);
        if (laneEdgeDist < 10) {
          // Near edge — strafe toward lane center instead of continuing outward
          this.strafeDirection = myPos.x > this.assignedLaneX ? -1 : 1;
        }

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
      }

      case AIState.RETREAT:
        input.moveBackward = true;
        // Still fire while retreating if in range
        if (distance <= this.engageExitDistance) {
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

  /**
   * Navigate down the assigned lane toward the player.
   * Sets movement direction toward the current waypoint,
   * advancing to the next waypoint when close enough.
   */
  private advanceAlongLane(input: InputState, myPos: THREE.Vector3): void {
    // Advance waypoint index if we're close enough to current waypoint
    if (this.currentWaypointIndex < this.laneWaypoints.length) {
      const wp = this.laneWaypoints[this.currentWaypointIndex];
      const distToWp = Math.sqrt(
        (myPos.x - wp.x) ** 2 + (myPos.z - wp.z) ** 2,
      );
      if (distToWp < this.waypointReachDistance) {
        this.currentWaypointIndex = Math.min(
          this.currentWaypointIndex + 1,
          this.laneWaypoints.length - 1,
        );
      }
    }

    // Navigate toward current waypoint
    const target = this.laneWaypoints[this.currentWaypointIndex];
    const dx = target.x - myPos.x;
    const dz = target.z - myPos.z;
    const targetAngle = Math.atan2(dx, dz);

    // Override aimYaw to face movement direction while advancing
    input.aimYaw = targetAngle;
    input.moveForward = true;
  }

  /**
   * Check if the player has moved to the other lane and switch lanes to follow.
   * Only called during ADVANCE state to avoid lane switching mid-combat.
   */
  private checkLaneSwitch(playerPos: THREE.Vector3): void {
    const playerDistLeft = Math.abs(playerPos.x - LEFT_LANE_X);
    const playerDistRight = Math.abs(playerPos.x - RIGHT_LANE_X);
    const playerLaneX = playerDistLeft < playerDistRight ? LEFT_LANE_X : RIGHT_LANE_X;

    if (playerLaneX !== this.assignedLaneX) {
      this.assignedLaneX = playerLaneX;
      this.rebuildWaypoints();
      this.currentWaypointIndex = 0;
    }
  }

  /**
   * Rebuild lane waypoints for the currently assigned lane.
   */
  private rebuildWaypoints(): void {
    this.laneWaypoints = [
      new THREE.Vector3(this.assignedLaneX, 0, ENEMY_BASE_Z - 80),
      new THREE.Vector3(this.assignedLaneX, 0, ENEMY_BASE_Z / 2),
      new THREE.Vector3(this.assignedLaneX, 0, 0),
      new THREE.Vector3(this.assignedLaneX, 0, PLAYER_BASE_Z / 2),
      new THREE.Vector3(this.assignedLaneX, 0, PLAYER_BASE_Z + 80),
    ];
  }

  private fireWeapons(deltaTime: number, playerTargetable?: Targetable): void {
    // Try to fire current weapon group if off cooldown
    const group = this.currentWeaponGroup;
    if (this.cooldowns[group] > 0) return;

    const config = WEAPON_GROUPS[group];
    const muzzles = this.titanEntity.model.getMuzzles();

    // Aim at player position (same as collision check position)
    const aimPoint = this.playerPositionRef.clone();

    if (config.isBeam) {
      this.fireBeamGroup(config, muzzles, aimPoint, playerTargetable);
    } else {
      this.fireProjectileGroup(config, muzzles, aimPoint);
    }

    this.cooldowns[group] = config.cooldown;
  }

  /**
   * Returns whether the AI wants Aura of Dread active.
   * ENGAGE: both auras active. RETREAT: dread only.
   */
  getDreadDesired(): boolean {
    return this.state === AIState.ENGAGE || this.state === AIState.RETREAT;
  }

  /**
   * Returns whether the AI wants Aura of Courage active.
   * ENGAGE: both auras active. ADVANCE: courage only.
   */
  getCourageDesired(): boolean {
    return this.state === AIState.ENGAGE || this.state === AIState.ADVANCE;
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

          // Use 2D XZ perpendicular distance (ignores Y offset for tall targets)
          const pdx = this.tempClosest.x - targetPos.x;
          const pdz = this.tempClosest.z - targetPos.z;
          const perpDist = Math.sqrt(pdx * pdx + pdz * pdz);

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
