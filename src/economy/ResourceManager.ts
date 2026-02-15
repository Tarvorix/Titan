import { Faction } from '@/factions/Faction';
import {
  UnitType,
  UNIT_TYPE_CONFIGS,
  STARTING_RESOURCES,
  RESOURCE_PASSIVE_RATE,
  RESOURCE_PER_NEXUS_RATE,
} from '@/types/index';

export class ResourceManager {
  private resources: Record<Faction, number> = {
    [Faction.PLAYER]: STARTING_RESOURCES,
    [Faction.ENEMY]: STARTING_RESOURCES,
  };

  private unlockedTypes: Record<Faction, Set<UnitType>> = {
    [Faction.PLAYER]: new Set([UnitType.INFANTRY]),
    [Faction.ENEMY]: new Set([UnitType.INFANTRY]),
  };

  /** Update resource generation based on nexus ownership */
  update(deltaTime: number, playerNexusCount: number, enemyNexusCount: number): void {
    // Passive generation
    this.resources[Faction.PLAYER] += RESOURCE_PASSIVE_RATE * deltaTime;
    this.resources[Faction.ENEMY] += RESOURCE_PASSIVE_RATE * deltaTime;

    // Nexus-based generation
    this.resources[Faction.PLAYER] += playerNexusCount * RESOURCE_PER_NEXUS_RATE * deltaTime;
    this.resources[Faction.ENEMY] += enemyNexusCount * RESOURCE_PER_NEXUS_RATE * deltaTime;
  }

  getBalance(faction: Faction): number {
    return Math.floor(this.resources[faction]);
  }

  canAfford(faction: Faction, cost: number): boolean {
    return this.resources[faction] >= cost;
  }

  spend(faction: Faction, cost: number): boolean {
    if (!this.canAfford(faction, cost)) return false;
    this.resources[faction] -= cost;
    return true;
  }

  earn(faction: Faction, amount: number): void {
    this.resources[faction] += amount;
  }

  /** Attempt to unlock a unit type for the given faction */
  unlockUnitType(faction: Faction, unitType: UnitType): boolean {
    if (this.isUnlocked(faction, unitType)) return false;

    const config = UNIT_TYPE_CONFIGS[unitType];
    if (!this.canAfford(faction, config.unlockCost)) return false;

    this.resources[faction] -= config.unlockCost;
    this.unlockedTypes[faction].add(unitType);
    return true;
  }

  isUnlocked(faction: Faction, unitType: UnitType): boolean {
    return this.unlockedTypes[faction].has(unitType);
  }

  getUnlockedTypes(faction: Faction): UnitType[] {
    return Array.from(this.unlockedTypes[faction]);
  }

  /** Check if faction can afford to spawn this unit type (must be unlocked + afford spawn cost) */
  canSpawn(faction: Faction, unitType: UnitType): boolean {
    if (!this.isUnlocked(faction, unitType)) return false;
    const config = UNIT_TYPE_CONFIGS[unitType];
    return this.canAfford(faction, config.spawnCost);
  }

  /** Spend spawn cost for a unit type. Returns true if successful. */
  spendSpawnCost(faction: Faction, unitType: UnitType): boolean {
    if (!this.canSpawn(faction, unitType)) return false;
    const config = UNIT_TYPE_CONFIGS[unitType];
    return this.spend(faction, config.spawnCost);
  }
}
