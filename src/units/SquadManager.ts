import * as THREE from 'three';
import { Squad } from '@/units/Squad';
import { ProjectileHit } from '@/weapons/ProjectilePool';
import { Faction } from '@/factions/Faction';
import {
  HeightQuery,
  UnitType,
  UNIT_TYPE_CONFIGS,
  LaneDefinition,
} from '@/types/index';
import { ResourceManager } from '@/economy/ResourceManager';

export interface SpawnConfig {
  mode: 'wave' | 'summon';
  // Wave mode (enemy):
  waveInterval?: number;
  waveSize?: number;
  maxActiveSquads?: number;
  // Summon mode (player):
  summonCooldown?: number;
  maxSquads?: number;
  spawnDistance?: number;
  spawnOffsetRange?: number;
  // Lane-based spawning (both modes):
  lanes?: LaneDefinition[];
  basePosition?: THREE.Vector3;
  initialSquadsPerLane?: number;
}

export class SquadManager {
  private scene: THREE.Scene;
  private squads: Squad[] = [];
  private faction: Faction;
  private mapHalfSize: number;
  private getHeightAt: HeightQuery;
  private spawnConfig: SpawnConfig;
  private resourceManager: ResourceManager | null;

  // Lane references
  private lanes: LaneDefinition[];
  private basePosition: THREE.Vector3 | null;

  // Stats
  private totalSpawned = 0;
  private destroyedCount = 0;

  // Stomp radius - Titan footprint crushes anything underneath
  private readonly stompRadius = 8;

  // Wave respawning (wave mode)
  private waveTimer = 0;
  private waveLaneIndex = 0; // alternates between lanes for wave spawning

  // Summon cooldown (summon mode)
  private summonCooldown = 0;

  constructor(
    scene: THREE.Scene,
    faction: Faction,
    mapSize: number,
    getHeightAt: HeightQuery,
    spawnConfig: SpawnConfig,
    resourceManager: ResourceManager | null = null,
  ) {
    this.scene = scene;
    this.faction = faction;
    this.mapHalfSize = mapSize / 2;
    this.getHeightAt = getHeightAt;
    this.spawnConfig = spawnConfig;
    this.resourceManager = resourceManager;
    this.lanes = spawnConfig.lanes ?? [];
    this.basePosition = spawnConfig.basePosition ?? null;

    // Spawn initial squads
    const initialPerLane = spawnConfig.initialSquadsPerLane ?? 0;
    if (initialPerLane > 0 && this.lanes.length > 0 && this.basePosition) {
      for (const lane of this.lanes) {
        for (let i = 0; i < initialPerLane; i++) {
          this.spawnSquadInLane(UnitType.INFANTRY, lane.id, false);
        }
      }
    }
  }

  /**
   * Spawn a squad in a specific lane. For wave mode, spawns near the base.
   * If useResources is true, checks and deducts resource cost.
   * Returns true if the squad was spawned.
   */
  spawnSquadInLane(
    unitType: UnitType,
    laneId: string,
    useResources: boolean = true,
  ): boolean {
    // Economy check
    if (useResources && this.resourceManager) {
      if (!this.resourceManager.canSpawn(this.faction, unitType)) return false;
    }

    // Find lane
    const lane = this.lanes.find(l => l.id === laneId);
    if (!lane) return false;

    // Max squads check for summon mode
    if (this.spawnConfig.mode === 'summon') {
      const maxSquads = this.spawnConfig.maxSquads ?? 999;
      if (this.getActiveCount() >= maxSquads) return false;
    } else {
      const maxActive = this.spawnConfig.maxActiveSquads ?? 16;
      if (this.getActiveCount() >= maxActive) return false;
    }

    // Get config for this unit type
    const typeConfig = UNIT_TYPE_CONFIGS[unitType];
    const config = typeConfig.squadConfig;

    // Calculate spawn position near the base, offset to the lane
    let spawnX: number;
    let spawnZ: number;

    if (this.basePosition) {
      // Spawn near base, offset toward the lane center
      const laneX = lane.centerX;
      const baseZ = this.basePosition.z;
      // Offset slightly forward from the base
      const forwardOffset = this.faction === Faction.PLAYER ? 40 : -40;
      spawnX = laneX + (Math.random() - 0.5) * 20;
      spawnZ = baseZ + forwardOffset + (Math.random() - 0.5) * 20;
    } else {
      // Fallback: spawn at lane center near map edge
      spawnX = lane.centerX + (Math.random() - 0.5) * 20;
      spawnZ = this.faction === Faction.ENEMY
        ? this.mapHalfSize - 40
        : -(this.mapHalfSize - 40);
    }

    // Clamp to map bounds
    spawnX = Math.max(-this.mapHalfSize + 20, Math.min(this.mapHalfSize - 20, spawnX));
    spawnZ = Math.max(-this.mapHalfSize + 20, Math.min(this.mapHalfSize - 20, spawnZ));

    const position = new THREE.Vector3(spawnX, this.getHeightAt(spawnX, spawnZ), spawnZ);
    const squad = new Squad(
      this.scene,
      position,
      this.faction,
      config,
      this.getHeightAt,
      unitType,
      laneId,
    );

    this.squads.push(squad);
    this.totalSpawned++;

    // Deduct resources
    if (useResources && this.resourceManager) {
      this.resourceManager.spendSpawnCost(this.faction, unitType);
    }

    return true;
  }

  /**
   * Wave mode: spawn infantry wave from base, alternating lanes.
   */
  private spawnWaveFromBase(): void {
    const maxActive = this.spawnConfig.maxActiveSquads ?? 16;
    const waveSize = this.spawnConfig.waveSize ?? 4;
    const aliveCount = this.getActiveCount();
    if (aliveCount >= maxActive) return;

    const squadsToSpawn = Math.min(waveSize, maxActive - aliveCount);

    if (this.lanes.length === 0) return;

    for (let i = 0; i < squadsToSpawn; i++) {
      const lane = this.lanes[this.waveLaneIndex % this.lanes.length];
      this.waveLaneIndex++;
      // Wave spawns are always infantry and don't cost resources
      this.spawnSquadInLane(UnitType.INFANTRY, lane.id, false);
    }
  }

  /**
   * Summon a squad behind the player Titan (legacy F-key summon).
   * Now costs resources if resourceManager is set.
   */
  summonSquad(
    titanPosition: THREE.Vector3,
    titanHeading: number,
    unitType: UnitType = UnitType.INFANTRY,
  ): boolean {
    if (this.spawnConfig.mode !== 'summon') return false;

    const maxSquads = this.spawnConfig.maxSquads ?? 999;
    const summonCooldownMax = this.spawnConfig.summonCooldown ?? 15;
    const spawnDistance = this.spawnConfig.spawnDistance ?? 30;
    const spawnOffsetRange = this.spawnConfig.spawnOffsetRange ?? 10;

    // Check if summon is available
    if (this.summonCooldown > 0) return false;
    if (this.getActiveCount() >= maxSquads) return false;

    // Economy check
    if (this.resourceManager) {
      if (!this.resourceManager.canSpawn(this.faction, unitType)) return false;
    }

    // Get config for this unit type
    const typeConfig = UNIT_TYPE_CONFIGS[unitType];
    const config = typeConfig.squadConfig;

    // Calculate spawn position: behind the Titan (opposite heading direction)
    const behindAngle = titanHeading + Math.PI;
    const lateralOffset = (Math.random() - 0.5) * 2 * spawnOffsetRange;

    const spawnX = titanPosition.x
      + Math.sin(behindAngle) * spawnDistance
      + Math.cos(behindAngle) * lateralOffset;
    const spawnZ = titanPosition.z
      + Math.cos(behindAngle) * spawnDistance
      - Math.sin(behindAngle) * lateralOffset;

    const spawnPosition = new THREE.Vector3(spawnX, this.getHeightAt(spawnX, spawnZ), spawnZ);

    // Determine nearest lane for auto-assignment
    let nearestLane: string | null = null;
    if (this.lanes.length > 0) {
      let nearestDist = Infinity;
      for (const lane of this.lanes) {
        const dist = Math.abs(spawnX - lane.centerX);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestLane = lane.id;
        }
      }
    }

    const squad = new Squad(
      this.scene,
      spawnPosition,
      this.faction,
      config,
      this.getHeightAt,
      unitType,
      nearestLane,
    );
    this.squads.push(squad);
    this.totalSpawned++;

    // Deduct resources
    if (this.resourceManager) {
      this.resourceManager.spendSpawnCost(this.faction, unitType);
    }

    // Start cooldown
    this.summonCooldown = summonCooldownMax;

    return true;
  }

  update(
    deltaTime: number,
    hostileSquads: Array<{ takeDamage(amount: number): void; isAlive(): boolean; getPosition(): THREE.Vector3 }>,
    hostileTitanPosition: THREE.Vector3 | null,
    objectivePositions: THREE.Vector3[],
    camera: THREE.PerspectiveCamera,
    titanHealthTakeDamage?: (amount: number) => void,
    hits?: ProjectileHit[],
    stompPosition?: THREE.Vector3,
  ): void {
    // Wave respawning timer (wave mode only)
    if (this.spawnConfig.mode === 'wave') {
      const waveInterval = this.spawnConfig.waveInterval ?? 30;
      this.waveTimer += deltaTime;
      if (this.waveTimer >= waveInterval) {
        this.waveTimer = 0;
        this.spawnWaveFromBase();
      }
    }

    // Summon mode cooldown tick
    if (this.spawnConfig.mode === 'summon' && this.summonCooldown > 0) {
      this.summonCooldown = Math.max(0, this.summonCooldown - deltaTime);
    }

    // Apply damage from projectile hits
    if (hits) {
      for (const hit of hits) {
        const wasAlive = hit.target.isAlive();
        hit.target.takeDamage(hit.damage);
        if (wasAlive && !hit.target.isAlive()) {
          this.destroyedCount++;
        }
      }
    }

    // Stomp check - crush squads under the Titan's feet
    if (stompPosition) {
      for (const squad of this.squads) {
        if (!squad.isAlive()) continue;
        const dist = squad.getPosition().distanceTo(stompPosition);
        if (dist < this.stompRadius) {
          squad.takeDamage(squad.getMaxHealth());
          this.destroyedCount++;
        }
      }
    }

    // Update all squads
    for (const squad of this.squads) {
      const damage = squad.update(deltaTime, hostileSquads, hostileTitanPosition, objectivePositions, camera);
      if (damage > 0 && titanHealthTakeDamage) {
        titanHealthTakeDamage(damage);
      }
    }

    // Clean up fully dead squads
    this.squads = this.squads.filter(s => !s.isFullyDead());
  }

  getSquads(): Squad[] {
    return this.squads;
  }

  getAliveSquads(): Squad[] {
    return this.squads.filter(s => s.isAlive());
  }

  getAliveSquadsSortedByDistance(referencePosition: THREE.Vector3): Squad[] {
    return this.getAliveSquads()
      .map(s => ({ squad: s, distance: s.getPosition().distanceTo(referencePosition) }))
      .sort((a, b) => a.distance - b.distance)
      .map(entry => entry.squad);
  }

  getAliveSquadPositions(): THREE.Vector3[] {
    return this.getAliveSquads().map(s => s.getPosition());
  }

  getSquadMeshes(): THREE.Mesh[] {
    return this.getAliveSquads().map(s => s.getMesh());
  }

  getSquadsByLane(laneId: string): Squad[] {
    return this.getAliveSquads().filter(s => s.getAssignedLane() === laneId);
  }

  getActiveCount(): number {
    return this.squads.filter(s => s.isAlive()).length;
  }

  getTotalCount(): number {
    return this.totalSpawned;
  }

  getDestroyedCount(): number {
    return this.destroyedCount;
  }

  getMaxSquads(): number {
    return this.spawnConfig.maxSquads ?? (this.spawnConfig.maxActiveSquads ?? 16);
  }

  getSummonCooldownRatio(): number {
    const summonCooldownMax = this.spawnConfig.summonCooldown ?? 15;
    if (summonCooldownMax <= 0) return 1.0;
    return 1.0 - (this.summonCooldown / summonCooldownMax);
  }

  isSummonReady(): boolean {
    if (this.spawnConfig.mode !== 'summon') return false;
    const maxSquads = this.spawnConfig.maxSquads ?? 999;
    const cooldownReady = this.summonCooldown <= 0;
    const belowMax = this.getActiveCount() < maxSquads;

    // Also check resources for infantry (default summon type)
    if (this.resourceManager) {
      return cooldownReady && belowMax && this.resourceManager.canSpawn(this.faction, UnitType.INFANTRY);
    }
    return cooldownReady && belowMax;
  }

  dispose(): void {
    this.squads = [];
  }
}
