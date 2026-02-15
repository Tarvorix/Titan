import * as THREE from 'three';
import { Squad } from '@/units/Squad';
import { ProjectileHit } from '@/weapons/ProjectilePool';
import { Faction } from '@/factions/Faction';
import { HeightQuery, SquadConfig } from '@/types/index';

export interface SpawnConfig {
  mode: 'wave' | 'summon';
  // Wave mode (enemy):
  waveInterval?: number;
  waveSize?: number;
  maxActiveSquads?: number;
  initialSpawnRings?: { min: number; max: number; count: number }[];
  // Summon mode (player):
  summonCooldown?: number;
  maxSquads?: number;
  spawnDistance?: number;
  spawnOffsetRange?: number;
}

export class SquadManager {
  private scene: THREE.Scene;
  private squads: Squad[] = [];
  private faction: Faction;
  private config: SquadConfig;
  private mapHalfSize: number;
  private getHeightAt: HeightQuery;
  private spawnConfig: SpawnConfig;

  // Stats
  private totalSpawned = 0;
  private destroyedCount = 0;

  // Stomp radius - Titan footprint crushes anything underneath
  private readonly stompRadius = 8;

  // Wave respawning (wave mode)
  private waveTimer = 0;

  // Summon cooldown (summon mode)
  private summonCooldown = 0;

  constructor(
    scene: THREE.Scene,
    faction: Faction,
    config: SquadConfig,
    mapSize: number,
    getHeightAt: HeightQuery,
    spawnConfig: SpawnConfig,
  ) {
    this.scene = scene;
    this.faction = faction;
    this.config = config;
    this.mapHalfSize = mapSize / 2;
    this.getHeightAt = getHeightAt;
    this.spawnConfig = spawnConfig;

    // Spawn initial squads for wave mode
    if (spawnConfig.mode === 'wave' && spawnConfig.initialSpawnRings) {
      for (const ring of spawnConfig.initialSpawnRings) {
        for (let i = 0; i < ring.count; i++) {
          this.spawnSquadAtRange(ring.min, ring.max);
        }
      }
    }
  }

  private spawnSquadAtRange(minDist: number, maxDist: number): void {
    const angle = Math.random() * Math.PI * 2;
    const distance = minDist + Math.random() * (maxDist - minDist);

    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;

    // Clamp to map bounds with margin
    const clampedX = Math.max(-this.mapHalfSize + 20, Math.min(this.mapHalfSize - 20, x));
    const clampedZ = Math.max(-this.mapHalfSize + 20, Math.min(this.mapHalfSize - 20, z));

    const position = new THREE.Vector3(clampedX, this.getHeightAt(clampedX, clampedZ), clampedZ);
    const squad = new Squad(this.scene, position, this.faction, this.config, this.getHeightAt);

    this.squads.push(squad);
    this.totalSpawned++;
  }

  private spawnWaveFromEdge(): void {
    const maxActive = this.spawnConfig.maxActiveSquads ?? 16;
    const waveSize = this.spawnConfig.waveSize ?? 4;
    const aliveCount = this.getActiveCount();
    if (aliveCount >= maxActive) return;

    const squadsToSpawn = Math.min(waveSize, maxActive - aliveCount);

    for (let i = 0; i < squadsToSpawn; i++) {
      // Spawn from random map edge positions
      const edge = Math.floor(Math.random() * 4);
      let x: number;
      let z: number;

      switch (edge) {
        case 0: // North edge
          x = (Math.random() - 0.5) * 2 * (this.mapHalfSize - 20);
          z = this.mapHalfSize - 20;
          break;
        case 1: // South edge
          x = (Math.random() - 0.5) * 2 * (this.mapHalfSize - 20);
          z = -(this.mapHalfSize - 20);
          break;
        case 2: // East edge
          x = this.mapHalfSize - 20;
          z = (Math.random() - 0.5) * 2 * (this.mapHalfSize - 20);
          break;
        default: // West edge
          x = -(this.mapHalfSize - 20);
          z = (Math.random() - 0.5) * 2 * (this.mapHalfSize - 20);
          break;
      }

      const position = new THREE.Vector3(x, this.getHeightAt(x, z), z);
      const squad = new Squad(this.scene, position, this.faction, this.config, this.getHeightAt);
      this.squads.push(squad);
      this.totalSpawned++;
    }
  }

  update(
    deltaTime: number,
    hostileSquads: Array<{ takeDamage(amount: number): void; isAlive(): boolean; getPosition(): THREE.Vector3 }>,
    hostileTitanPosition: THREE.Vector3 | null,
    controlPointPosition: THREE.Vector3 | null,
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
        this.spawnWaveFromEdge();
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
      const damage = squad.update(deltaTime, hostileSquads, hostileTitanPosition, controlPointPosition, camera);
      if (damage > 0 && titanHealthTakeDamage) {
        titanHealthTakeDamage(damage);
      }
    }

    // Clean up fully dead squads
    this.squads = this.squads.filter(s => !s.isFullyDead());
  }

  summonSquad(titanPosition: THREE.Vector3, titanHeading: number): boolean {
    if (this.spawnConfig.mode !== 'summon') return false;

    const maxSquads = this.spawnConfig.maxSquads ?? 6;
    const summonCooldownMax = this.spawnConfig.summonCooldown ?? 15;
    const spawnDistance = this.spawnConfig.spawnDistance ?? 30;
    const spawnOffsetRange = this.spawnConfig.spawnOffsetRange ?? 10;

    // Check if summon is available
    if (this.summonCooldown > 0) return false;
    if (this.getActiveCount() >= maxSquads) return false;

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

    const squad = new Squad(this.scene, spawnPosition, this.faction, this.config, this.getHeightAt);
    this.squads.push(squad);

    // Start cooldown
    this.summonCooldown = summonCooldownMax;

    return true;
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
    const maxSquads = this.spawnConfig.maxSquads ?? 6;
    return this.summonCooldown <= 0 && this.getActiveCount() < maxSquads;
  }

  dispose(): void {
    this.squads = [];
  }
}
